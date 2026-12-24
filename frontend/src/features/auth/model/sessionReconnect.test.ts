import { http as mock, HttpResponse } from 'msw'
import { makeSession } from '@/test/fixtures'
import { API, server } from '@/test/server'
import { createSession, type Session } from './session'

// T4 và L2 (24/12/2026): máy chủ bận hoặc mất mạng không phải là hết phiên.
const URL = `${API}/api/v1/auth/refresh`
const fail = (status: number, headers?: Record<string, string>) => () =>
  HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status, headers })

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
  localStorage.clear()
})

/** Máy chủ giả đếm số lần gọi; trả lần lượt từng câu trả lời, hết thì lặp lại câu cuối. */
function mockRefresh(...replies: (() => Response)[]) {
  const calls: number[] = []
  server.use(
    mock.post(URL, () => {
      calls.push(Date.now())
      return (replies[calls.length - 1] ?? replies.at(-1) ?? fail(500))()
    }),
  )
  return calls
}
const ok = () => HttpResponse.json(makeSession('manager'))

describe('Làm mới phiên khi máy chủ bận hoặc mất mạng (T4)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  it.each([
    ['429', fail(429)],
    ['500', fail(500)],
    ['502 của proxy', () => new HttpResponse('<html>Bad gateway</html>', { status: 502 })],
    ['503', fail(503)],
    ['mất mạng', () => HttpResponse.error()],
    ['200 nhưng không phải JSON (trang đăng nhập Wi-Fi)', () => new HttpResponse('<html/>')],
  ])('mở trang gặp %s: không đăng xuất, tự thử lại và vào được', async (_name, reply) => {
    const calls = mockRefresh(reply, ok)
    const s = create()
    await s.start()
    expect(s.getSnapshot()).toMatchObject({ status: 'loading', reconnecting: true })
    await vi.advanceTimersByTimeAsync(2_000)
    await vi.waitFor(() => {
      expect(s.getSnapshot().status).toBe('authenticated')
    })
    expect(s.getSnapshot().reconnecting).toBeFalsy()
    expect(calls).toHaveLength(2)
  })

  it('đang dùng mà gặp 503: giữ người dùng và token, báo đang kết nối lại', async () => {
    mockRefresh(ok, fail(503))
    const s = create()
    await s.start()
    await expect(s.refresh()).resolves.toBeNull()
    expect(s.getSnapshot()).toMatchObject({ status: 'authenticated', reconnecting: true })
    expect(s.getSnapshot().user?.role).toBe('manager')
    expect(s.getToken()).toBe('tok-1')
  })

  it('theo Retry-After: chưa tới giờ thì không gọi, kể cả khi nơi khác xin làm mới', async () => {
    const calls = mockRefresh(fail(429, { 'Retry-After': '20' }), ok)
    const s = create()
    await s.start()
    await vi.advanceTimersByTimeAsync(15_000)
    await expect(s.refresh()).resolves.toBeNull()
    expect(calls).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(12_000)
    await vi.waitFor(() => {
      expect(calls).toHaveLength(2)
    })
  })

  it('giãn cách tăng dần: 30 giây đầu không gọi quá 6 lần', async () => {
    const calls = mockRefresh(fail(503))
    const s = create()
    await s.start()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(calls.length).toBeGreaterThanOrEqual(3)
    expect(calls.length).toBeLessThanOrEqual(6)
  })

  it('nút Thử lại gọi ngay, không đợi hết thời gian chờ', async () => {
    const calls = mockRefresh(fail(429, { 'Retry-After': '60' }), ok)
    const s = create()
    await s.start()
    await s.retry()
    expect(calls).toHaveLength(2)
    expect(s.getSnapshot().status).toBe('authenticated')
  })

  it.each([401, 403])('đang thử lại mà máy chủ trả %i: phiên hết thật, về đăng nhập', async (c) => {
    mockRefresh(ok, fail(503), fail(c))
    const s = create()
    await s.start()
    await s.refresh()
    await s.retry()
    expect(s.getSnapshot()).toEqual({ status: 'anonymous', user: null })
    expect(s.getToken()).toBeNull()
  })

  it('đăng xuất trong lúc đang làm mới: kết quả về muộn không tự đăng nhập lại', async () => {
    mockRefresh(ok)
    server.use(
      mock.post(`${API}/api/v1/auth/logout`, () => new HttpResponse(null, { status: 204 })),
    )
    const s = create()
    await s.start()
    let release: (() => void) | undefined
    server.use(
      mock.post(URL, async () => {
        await new Promise<void>((r) => {
          release = r
        })
        return ok()
      }),
    )
    const pending = s.refresh()
    await vi.waitFor(() => {
      expect(release).toBeDefined()
    })
    await s.logout()
    release?.()
    await pending
    expect(s.getSnapshot().status).toBe('anonymous')
    expect(s.getToken()).toBeNull()
  })
})

describe('Nhiều tab cùng làm mới phiên (L2)', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'locks')
  })

  /** navigator.locks tối giản: cùng tên thì chạy lần lượt, như trình duyệt làm giữa các tab. */
  function stubLocks() {
    let tail: Promise<unknown> = Promise.resolve()
    const request = vi.fn((_name: string, fn: () => Promise<unknown>) => {
      const run = tail.then(fn)
      tail = run.catch(() => undefined)
      return run
    })
    Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true })
    return request
  }

  it('hai tab cùng thức dậy: gửi lần lượt nên không tab nào dùng lại token cũ', async () => {
    const request = stubLocks()
    // Cookie dùng chung giữa các tab: gửi lên lúc nào thì mang giá trị lúc đó, xoay sau khi trả lời.
    let cookie = 1
    const used = new Set<number>()
    server.use(
      mock.post(URL, async () => {
        const sent = cookie
        if (used.has(sent)) return fail(401)()
        used.add(sent)
        await new Promise((r) => setTimeout(r, 20))
        cookie = sent + 1
        return HttpResponse.json(makeSession('member', `tok-${String(sent)}`))
      }),
    )
    const a = create()
    const b = create()
    await Promise.all([a.start(), b.start()])
    expect(a.getSnapshot().status).toBe('authenticated')
    expect(b.getSnapshot().status).toBe('authenticated')
    await Promise.all([a.refresh(), b.refresh()])
    expect(request).toHaveBeenCalledTimes(4)
    expect(a.getSnapshot().status).toBe('authenticated')
    expect(b.getSnapshot().status).toBe('authenticated')
  })

  it('đăng nhập trong lúc lệnh làm mới cũ còn chạy: trả lời 401 đến muộn không đẩy ra ngoài', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      mock.post(URL, async () => {
        await gate
        return fail(401)()
      }),
      mock.post(`${API}/api/v1/auth/login`, ok),
    )
    const s = create()
    const started = s.start()
    // Đăng nhập chờ lệnh cũ xong mới gửi (cookie về muộn sẽ đè cookie vừa đăng nhập).
    const login = s.login('manager@worktrack.local', 'Matkhau123')
    release()
    await Promise.all([started, login])
    expect(s.getSnapshot().status).toBe('authenticated')
  })

  it('không lưu token vào localStorage hay sessionStorage', async () => {
    mockRefresh(ok)
    const s = create()
    await s.start()
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
  })
})
