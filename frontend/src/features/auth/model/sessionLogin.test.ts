import { http as mock, HttpResponse } from 'msw'
import { messages } from '@/shared/lib/messages'
import { makeSession } from '@/test/fixtures'
import { API, server } from '@/test/server'
import { createSession, type Session } from './session'

// A còn phiên, máy chủ chậm, B đăng nhập: trả lời làm mới của A đến muộn không được đè cookie của B.
const FLAG = 'wt.auth.logoutPending'
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

let sessions: Session[] = []
const create = () => {
  const s = createSession()
  sessions.push(s)
  return s
}
afterEach(() => {
  sessions.forEach((s) => {
    s.dispose()
  })
  sessions = []
  localStorage.removeItem(FLAG)
  Reflect.deleteProperty(navigator, 'locks')
})

/** navigator.locks tối giản: lần lượt như giữa các tab, bỏ lượt khi signal báo hủy lúc còn chờ. */
function stubLocks() {
  let tail: Promise<unknown> = Promise.resolve()
  type Fn = () => Promise<unknown>
  const request = (_name: string, a: Fn | { signal?: AbortSignal }, b?: Fn) => {
    const fn = typeof a === 'function' ? a : (b as Fn)
    const signal = typeof a === 'function' ? undefined : a.signal
    return new Promise((resolve, reject) => {
      const abort = () => {
        reject(signal?.reason as Error)
      }
      signal?.addEventListener('abort', abort)
      const run = tail.then(() => {
        if (signal?.aborted) return
        signal?.removeEventListener('abort', abort)
        return fn().then(resolve, reject)
      })
      tail = run
    })
  }
  Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true })
}

/**
 * Máy chủ giả với một cookie chung cho mọi tab. Cookie chỉ đổi khi câu trả lời về tới,
 * nên câu trả lời về sau cùng thắng, như trình duyệt thật.
 */
function mockServer() {
  const m = {
    cookie: 'member' as 'member' | 'admin',
    log: [] as string[],
    /** Có giá trị thì lệnh làm mới kế tiếp treo tới khi gọi release. */
    hold: false,
    release: () => {},
    failNext: false,
  }
  server.use(
    mock.post(`${API}/api/v1/auth/refresh`, async () => {
      const who = m.cookie
      m.log.push('refresh')
      if (m.failNext) {
        m.failNext = false
        return new HttpResponse(null, { status: 503 })
      }
      if (m.hold) {
        m.hold = false
        await new Promise<void>((r) => {
          m.release = r
        })
      }
      m.cookie = who
      m.log.push('refresh xong')
      return HttpResponse.json(makeSession(who))
    }),
    mock.post(`${API}/api/v1/auth/login`, () => {
      m.log.push('login')
      m.cookie = 'admin'
      return HttpResponse.json(makeSession('admin'))
    }),
  )
  return m
}

/** Mở trang gặp 503 nên hiện form, rồi lệnh thử lại ngầm bị treo ở máy chủ. */
async function openWithSlowRefresh(m: ReturnType<typeof mockServer>) {
  m.failNext = true
  const s = create()
  await s.start()
  m.hold = true
  void s.retry()
  await vi.waitFor(() => {
    expect(m.log).toEqual(['refresh', 'refresh'])
  })
  return s
}

describe('Đổi tài khoản khi phiên cũ còn đang được làm mới [CF-01]', () => {
  it.each([
    ['có Web Locks', true],
    ['không có Web Locks', false],
  ])('%s: B đăng nhập, lần làm mới sau vẫn là B', async (_n, locks) => {
    if (locks) stubLocks()
    const m = mockServer()
    const s = await openWithSlowRefresh(m)
    const login = s.login('admin@worktrack.local', 'Matkhau123')
    await pause(50)
    m.release()
    await login
    await pause(50)
    expect(s.getSnapshot().user?.role).toBe('admin')
    await s.refresh()
    expect(s.getSnapshot().user?.role).toBe('admin')
  })

  it('nhiều tab: lệnh làm mới của A chạy ở tab khác, B đăng nhập ở tab này', async () => {
    stubLocks()
    const m = mockServer()
    const other = create()
    await other.start()
    m.failNext = true
    const s = create()
    await s.start()
    m.hold = true
    void other.refresh()
    await vi.waitFor(() => {
      expect(m.log.filter((x) => x === 'refresh')).toHaveLength(3)
    })
    const login = s.login('admin@worktrack.local', 'Matkhau123')
    await pause(50)
    m.release()
    await login
    await pause(50)
    await s.refresh()
    expect(s.getSnapshot().user?.role).toBe('admin')
    await other.refresh()
    expect(other.getSnapshot().user?.role).toBe('admin')
  })

  it.each([
    ['có Web Locks', true],
    ['không có Web Locks', false],
  ])('%s: chờ quá lâu thì báo lỗi, chưa gửi đăng nhập; thử lại được', async (_n, locks) => {
    if (locks) stubLocks()
    const m = mockServer()
    const s = await openWithSlowRefresh(m)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const login = s.login('admin@worktrack.local', 'Matkhau123')
    const failed = expect(login).rejects.toMatchObject({
      code: 'SESSION_BUSY',
      message: messages.auth.loginBusy,
    })
    await vi.advanceTimersByTimeAsync(11_000)
    await failed
    expect(m.log).not.toContain('login')

    m.release()
    await s.login('admin@worktrack.local', 'Matkhau123')
    await s.refresh()
    expect(m.log.indexOf('login')).toBeGreaterThan(m.log.indexOf('refresh xong'))
    expect(s.getSnapshot().user?.role).toBe('admin')
  })
})
