import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { authApi } from '../api/auth'
import {
  confirmLogoutFlag,
  hasLogoutFlag,
  isLogoutConfirmed,
  LOGOUT_PENDING_KEY,
  setLogoutFlag,
} from './logoutFlag'
import { isMarkOf, LOGIN_MARK_KEY, writeLoginMark } from './loginMark'
import type { CurrentUser, SessionResponse } from './types'

export type SessionState =
  | { status: 'loading'; user: null; reconnecting?: boolean }
  | { status: 'anonymous'; user: null; reconnecting?: undefined }
  /** Đã bỏ phiên ở trình duyệt, chờ máy chủ xác nhận. failed: lần gửi gần nhất chưa tới được. */
  | { status: 'signing-out'; user: null; failed: boolean; reconnecting?: undefined }
  /** reconnecting: chưa làm mới được vì máy chủ bận hoặc mất mạng, phiên vẫn còn. */
  | { status: 'authenticated'; user: CurrentUser; reconnecting?: boolean }

/** Làm mới trước khi access token hết hạn bao lâu. */
const REFRESH_LEAD_MS = 60_000
const MIN_REFRESH_DELAY_MS = 5_000
const MAX_RETRY_DELAY_MS = 15_000
/** Đăng nhập chờ lệnh làm mới của phiên cũ tối đa bao lâu rồi báo lỗi để người dùng bấm lại. */
const LOGIN_WAIT_MS = 10_000
const REFRESH_LOCK = 'worktrack-session-refresh'

/** 1s, 2s, 4s… tối đa 15s, lệch ngẫu nhiên tới 30% để nhiều máy không cùng gọi lại một lúc. */
function retryDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY_MS) * (1 + Math.random() * 0.3)
}

/** Máy chủ đã trả lời rõ là phiên không dùng được nữa. Bận, lỗi máy chủ, mất mạng thì không tính. */
function isSessionOver(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 401 || err.status === 403)
}

/**
 * Chạy fn khi không tab nào khác đang làm mới (L2). Refresh token xoay vòng và nằm trong cookie chung:
 * chờ tới lượt thì cookie đã là token mới, nên không gửi lại token vừa bị tab kia dùng.
 * Trình duyệt không có Web Locks thì chạy thẳng như trước.
 */
function withTabLock<T>(fn: () => Promise<T>): Promise<T> {
  if (!('locks' in navigator)) return fn()
  return navigator.locks.request(REFRESH_LOCK, fn)
}

/**
 * Chạy lệnh đăng nhập khi không còn lệnh làm mới nào đang chạy: trả lời làm mới về muộn sẽ ghi cookie
 * của tài khoản cũ đè lên cookie vừa đăng nhập. Hết giờ chờ thì ném lỗi và không gửi đăng nhập.
 * Không có Web Locks thì chỉ chờ được lệnh của chính tab này (own).
 */
async function afterRefresh<T>(own: Promise<unknown> | null, fn: () => Promise<T>): Promise<T> {
  const wait = new AbortController()
  const timer = setTimeout(() => {
    wait.abort(new ApiError(0, 'SESSION_BUSY', messages.auth.loginBusy))
  }, LOGIN_WAIT_MS)
  // Đã tới lượt thì hạn chờ hết tác dụng, từ đây chỉ còn hạn của chính lệnh đăng nhập.
  const run = () => {
    clearTimeout(timer)
    return fn()
  }
  if ('locks' in navigator)
    return navigator.locks.request(REFRESH_LOCK, { signal: wait.signal }, run)
  const expired = new Promise<never>((_resolve, reject) => {
    wait.signal.addEventListener('abort', () => {
      reject(wait.signal.reason as ApiError)
    })
  })
  await Promise.race([own, expired])
  return run()
}

/**
 * Phiên đăng nhập: access token chỉ nằm trong biến của closure (không localStorage),
 * refresh token nằm trong cookie HttpOnly do backend đặt.
 * Dùng với useSyncExternalStore qua subscribe/getSnapshot.
 */
export function createSession() {
  let state: SessionState = { status: 'loading', user: null }
  let token: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  // Refresh token xoay vòng: hai request làm mới song song sẽ bị backend coi là dùng lại
  // token cũ và thu hồi cả phiên → mọi lời gọi refresh dùng chung một promise.
  let inflight: Promise<string | null> | null = null
  let started: Promise<void> | null = null
  let signingIn = false
  let leaving: Promise<void> | null = null
  // Cờ đăng xuất đã nằm trong localStorage: chỉ khi đó mới tin dấu đã xong của tab khác.
  let flagStored = false
  // Tăng khi đăng xuất: kết quả làm mới của phiên cũ về muộn thì bỏ qua.
  let epoch = 0
  // Tăng khi người dùng hiện tại rời tab: lời gọi API bắt đầu trước đó là của người cũ.
  let owner = 0
  let attempt = 0
  let retryAt = 0
  const listeners = new Set<() => void>()

  function set(next: SessionState) {
    if (state.user && state.user.id !== next.user?.id) owner += 1
    state = next
    listeners.forEach((l) => {
      l()
    })
  }

  function clear() {
    clearTimeout(timer)
    timer = undefined
    token = null
    attempt = 0
    set({ status: 'anonymous', user: null })
  }

  function apply(res: SessionResponse) {
    token = res.accessToken
    attempt = 0
    clearTimeout(timer)
    const delay = Math.max(
      new Date(res.expiresAt).getTime() - Date.now() - REFRESH_LEAD_MS,
      MIN_REFRESH_DELAY_MS,
    )
    timer = setTimeout(() => {
      void refresh()
    }, delay)
    set({ status: 'authenticated', user: res.user })
  }

  /** Bỏ phiên đang có ở tab này để nhường chỗ cho người vừa đăng nhập. Cookie đã là của họ. */
  function dropForSwitch() {
    epoch += 1
    inflight = null
    clearTimeout(timer)
    token = null
    attempt = 0
    set({ status: 'loading', user: null })
  }

  /** Chưa làm mới được: giữ nguyên phiên, hẹn thử lại. */
  function scheduleRetry(err: unknown) {
    if (state.status === 'anonymous' || state.status === 'signing-out') return
    const asked = err instanceof ApiError ? (err.retryAfterMs ?? 0) : 0
    const wait = Math.max(asked, retryDelay(attempt))
    attempt += 1
    retryAt = Date.now() + wait
    clearTimeout(timer)
    timer = setTimeout(() => {
      void send()
    }, wait)
    if (!state.reconnecting) set({ ...state, reconnecting: true })
  }

  /** Gửi lệnh làm mới; đang có lệnh chạy thì dùng chung kết quả. */
  function send(): Promise<string | null> {
    if (inflight) return inflight
    // Đang đăng nhập: không gửi thêm lệnh làm mới của phiên cũ.
    if (signingIn) return Promise.resolve(null)
    const mine = epoch
    const run = withTabLock(async () => {
      if (mine !== epoch) return null
      // Tab khác vừa bấm đăng xuất mà sự kiện storage chưa tới: không làm mới phiên đang bị hủy.
      if (hasLogoutFlag()) {
        flagStored = true
        void beginLogout()
        return null
      }
      const res = await authApi.refresh()
      if (mine !== epoch) return null
      if (state.user && state.user.id !== res.user.id) {
        // Cookie đã là của người khác mà tab này không được báo. Nhường một nhịp để giao diện gỡ hết
        // màn hình của người cũ; nơi gọi là của người cũ nên không được nhận token mới.
        dropForSwitch()
        const next = epoch
        await new Promise((resolve) => setTimeout(resolve, 0))
        if (next === epoch) apply(res)
        return null
      }
      apply(res)
      return res.accessToken
    })
      .catch((err: unknown) => {
        if (mine !== epoch) return null
        if (isSessionOver(err)) clear()
        else scheduleRetry(err)
        return null
      })
      .finally(() => {
        if (inflight === run) inflight = null
      })
    inflight = run
    return run
  }

  /** Máy chủ đã hủy phiên (ở tab này hoặc tab khác). */
  function finishLogout() {
    epoch += 1
    leaving = null
    clear()
  }

  /** Gửi lệnh đăng xuất; chưa tới được máy chủ thì hẹn thử lại. */
  function sendLogout(): Promise<void> {
    if (leaving) return leaving
    clearTimeout(timer)
    const mine = epoch
    const run = withTabLock(async () => {
      if (mine !== epoch) return
      // Tab khác đã làm xong trong lúc chờ khóa: gửi nữa có thể hủy nhầm phiên vừa đăng nhập.
      if (!flagStored || !isLogoutConfirmed()) {
        // Máy chủ luôn trả 204, kể cả khi phiên đã hết. 401/403 là của proxy nên cũng phải thử lại.
        await authApi.logout()
        if (mine !== epoch) return
        confirmLogoutFlag()
      }
      finishLogout()
    })
      .catch((err: unknown) => {
        if (mine !== epoch) return
        const asked = err instanceof ApiError ? (err.retryAfterMs ?? 0) : 0
        timer = setTimeout(
          () => {
            void sendLogout()
          },
          Math.max(asked, retryDelay(attempt)),
        )
        attempt += 1
        set({ status: 'signing-out', user: null, failed: true })
      })
      .finally(() => {
        if (leaving === run) leaving = null
      })
    leaving = run
    return run
  }

  /** Bỏ phiên ở trình duyệt ngay, rồi mới chờ máy chủ. */
  function beginLogout(): Promise<void> {
    if (state.status !== 'signing-out') {
      epoch += 1
      inflight = null
      clearTimeout(timer)
      token = null
      attempt = 0
      set({ status: 'signing-out', user: null, failed: false })
    }
    return sendLogout()
  }

  /** Tab khác vừa đăng nhập xong. */
  function onLoginElsewhere(mark: string) {
    // Đang ở form đăng nhập thì không cắt ngang người đang gõ.
    if (signingIn || state.status === 'anonymous' || state.status === 'signing-out') return
    if (state.status === 'loading' && state.reconnecting) return
    // Cùng một người thì giữ nguyên màn hình.
    if (state.user && isMarkOf(mark, state.user.id)) return
    dropForSwitch()
    void send()
  }

  function onStorage(e: StorageEvent) {
    if (e.key === LOGIN_MARK_KEY && e.newValue) onLoginElsewhere(e.newValue)
    if (e.key !== LOGOUT_PENDING_KEY) return
    if (e.newValue === '1') {
      flagStored = true
      void beginLogout()
    } else if (e.newValue === '0' && state.status === 'signing-out') finishLogout()
  }

  function refresh(): Promise<string | null> {
    if (state.status === 'signing-out') return Promise.resolve(null)
    // Đang chờ tới lượt thử lại: không để API và WebSocket cùng gọi dồn vào máy chủ đang bận.
    if (state.reconnecting && !inflight && Date.now() < retryAt) return Promise.resolve(null)
    return send()
  }

  // Arrow function: an toàn khi tách ra (useSyncExternalStore(session.subscribe, …)).
  return {
    getSnapshot: (): SessionState => state,
    getToken: (): string | null => token,
    /** Đổi khi người dùng hiện tại rời tab (đăng xuất, hết phiên, người khác đăng nhập). */
    getOwner: (): number => owner,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    refresh,
    /** Thử nối lại ngay, không đợi hết thời gian chờ (nút Thử lại, hoặc trình duyệt báo có mạng). */
    retry: async (): Promise<void> => {
      if (state.status === 'signing-out') await sendLogout()
      else if (state.reconnecting) await send()
    },
    isReconnecting: (): boolean => state.reconnecting === true,
    /**
     * Khôi phục phiên từ cookie khi mở app. Gọi nhiều lần vẫn chỉ chạy một lần.
     * Lần trước đăng xuất chưa xong thì hoàn tất đăng xuất, không khôi phục phiên.
     */
    start: (): Promise<void> => {
      window.addEventListener('storage', onStorage)
      if (!started && hasLogoutFlag()) {
        flagStored = true
        started = beginLogout()
      }
      started ??= refresh().then(() => undefined)
      return started
    },
    login: async (email: string, password: string): Promise<CurrentUser> => {
      // Bỏ kết quả làm mới của phiên cũ ngay từ lúc bấm, để trang không nhảy vào tài khoản cũ khi đang chờ.
      // Đăng nhập lỗi cũng không tự nối lại phiên cũ: người đang gõ có thể là người khác.
      epoch += 1
      clearTimeout(timer)
      signingIn = true
      const res = await afterRefresh(inflight, () => authApi.login(email, password)).finally(() => {
        signingIn = false
      })
      started ??= Promise.resolve()
      // Trong lúc chờ, tab khác bấm đăng xuất: để đăng xuất chạy nốt, không vào phiên.
      if (state.status === 'signing-out') return res.user
      epoch += 1
      inflight = null
      apply(res)
      writeLoginMark(res.user.id)
      return res.user
    },
    /** Chỉ xong khi máy chủ xác nhận: cookie phiên là HttpOnly, trình duyệt không tự xóa được. */
    logout: (): Promise<void> => {
      // Đặt cờ trước khi gửi: tải lại trang giữa chừng vẫn hoàn tất đăng xuất.
      flagStored = setLogoutFlag()
      return beginLogout()
    },
    dispose: () => {
      epoch += 1
      clearTimeout(timer)
      window.removeEventListener('storage', onStorage)
      listeners.clear()
    },
  }
}

export type Session = ReturnType<typeof createSession>

/** Phiên dùng chung của ứng dụng. */
export const session = createSession()
