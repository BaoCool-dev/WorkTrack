import { ApiError } from '@/shared/api/http'
import { authApi } from '../api/auth'
import type { CurrentUser, SessionResponse } from './types'

export type SessionState =
  | { status: 'loading'; user: null; reconnecting?: boolean }
  | { status: 'anonymous'; user: null; reconnecting?: undefined }
  /** reconnecting: chưa làm mới được vì máy chủ bận hoặc mất mạng, phiên vẫn còn. */
  | { status: 'authenticated'; user: CurrentUser; reconnecting?: boolean }

/** Làm mới trước khi access token hết hạn bao lâu. */
const REFRESH_LEAD_MS = 60_000
const MIN_REFRESH_DELAY_MS = 5_000
const MAX_RETRY_DELAY_MS = 15_000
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
  // Tăng khi đăng xuất: kết quả làm mới của phiên cũ về muộn thì bỏ qua.
  let epoch = 0
  let attempt = 0
  let retryAt = 0
  const listeners = new Set<() => void>()

  function set(next: SessionState) {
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

  /** Chưa làm mới được: giữ nguyên phiên, hẹn thử lại. */
  function scheduleRetry(err: unknown) {
    if (state.status === 'anonymous') return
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
    const mine = epoch
    const run = withTabLock(async () => {
      if (mine !== epoch) return null
      const res = await authApi.refresh()
      if (mine !== epoch) return null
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

  function refresh(): Promise<string | null> {
    // Đang chờ tới lượt thử lại: không để API và WebSocket cùng gọi dồn vào máy chủ đang bận.
    if (state.reconnecting && !inflight && Date.now() < retryAt) return Promise.resolve(null)
    return send()
  }

  // Arrow function: an toàn khi tách ra (useSyncExternalStore(session.subscribe, …)).
  return {
    getSnapshot: (): SessionState => state,
    getToken: (): string | null => token,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    refresh,
    /** Thử nối lại ngay, không đợi hết thời gian chờ (nút Thử lại, hoặc trình duyệt báo có mạng). */
    retry: async (): Promise<void> => {
      if (state.reconnecting) await send()
    },
    isReconnecting: (): boolean => state.reconnecting === true,
    /** Khôi phục phiên từ cookie khi mở app. Gọi nhiều lần vẫn chỉ chạy một lần. */
    start: (): Promise<void> => {
      started ??= refresh().then(() => undefined)
      return started
    },
    login: async (email: string, password: string): Promise<CurrentUser> => {
      const res = await authApi.login(email, password)
      started ??= Promise.resolve()
      // Lệnh làm mới của phiên cũ còn đang chạy thì bỏ kết quả của nó.
      epoch += 1
      inflight = null
      apply(res)
      return res.user
    },
    logout: async (): Promise<void> => {
      try {
        await authApi.logout()
      } catch {
        // Máy chủ lỗi vẫn xóa phiên phía trình duyệt; cookie sẽ hết hạn theo TTL.
      }
      epoch += 1
      inflight = null
      clear()
    },
    dispose: () => {
      epoch += 1
      clearTimeout(timer)
      listeners.clear()
    },
  }
}

export type Session = ReturnType<typeof createSession>

/** Phiên dùng chung của ứng dụng. */
export const session = createSession()
