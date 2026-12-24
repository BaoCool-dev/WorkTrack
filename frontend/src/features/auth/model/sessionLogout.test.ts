import { http as mock, HttpResponse } from 'msw'
import { makeSession } from '@/test/fixtures'
import { API, server } from '@/test/server'
import { createSession, type Session } from './session'

// Đăng xuất chỉ xong khi máy chủ xác nhận: cookie phiên là HttpOnly, trình duyệt không tự xóa được.
const LOGOUT = `${API}/api/v1/auth/logout`
const REFRESH = `${API}/api/v1/auth/refresh`
const FLAG = 'wt.auth.logoutPending'
const done = () => new HttpResponse(null, { status: 204 })
const fail = (status: number, headers?: Record<string, string>) => () =>
  HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status, headers })

let sessions: Session[] = []
const create = () => {
  const s = createSession()
  sessions.push(s)
  return s
}
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  sessions.forEach((s) => {
    s.dispose()
  })
  sessions = []
  localStorage.clear()
  Reflect.deleteProperty(navigator, 'locks')
})

/** Máy chủ giả có một phiên; đăng xuất trả lần lượt từng câu, chỉ 204 mới thật sự hủy phiên. */
function mockServer(...replies: (() => Response)[]) {
  const seen = { logout: 0, refresh: 0, alive: true }
  server.use(
    mock.post(REFRESH, () => {
      seen.refresh += 1
      return seen.alive ? HttpResponse.json(makeSession('manager')) : fail(401)()
    }),
    mock.post(LOGOUT, () => {
      seen.logout += 1
      const res = (replies[seen.logout - 1] ?? done)()
      if (res.status === 204) seen.alive = false
      return res
    }),
  )
  return seen
}

/** jsdom không bắn sự kiện storage trong cùng cửa sổ: giả lập thay đổi đến từ tab khác. */
function fromOtherTab(newValue: '1' | '0') {
  localStorage.setItem(FLAG, newValue)
  window.dispatchEvent(new StorageEvent('storage', { key: FLAG, newValue }))
}

/** navigator.locks tối giản: chạy lần lượt như giữa các tab. */
function stubLocks() {
  let tail: Promise<unknown> = Promise.resolve()
  const request = (_name: string, fn: () => Promise<unknown>) => {
    const run = tail.then(fn)
    tail = run.catch(() => undefined)
    return run
  }
  Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true })
}

describe('Đăng xuất khi máy chủ chưa nhận được lệnh [CF-01]', () => {
  it.each([
    ['mất mạng', () => HttpResponse.error()],
    ['429', fail(429)],
    ['500', fail(500)],
    ['503', fail(503)],
    ['200 của trang Wi-Fi', () => new HttpResponse('<html/>')],
  ])('%s: chưa coi là đã đăng xuất, bỏ token, rồi tự thử lại tới khi xong', async (_n, reply) => {
    const seen = mockServer(reply)
    const s = create()
    await s.start()
    await s.logout()
    expect(s.getSnapshot()).toEqual({ status: 'signing-out', user: null, failed: true })
    expect(s.getToken()).toBeNull()
    expect(localStorage.getItem(FLAG)).toBe('1')
    await vi.advanceTimersByTimeAsync(2_000)
    await vi.waitFor(() => {
      expect(s.getSnapshot().status).toBe('anonymous')
    })
    expect(seen).toEqual({ logout: 2, refresh: 1, alive: false })
    expect(localStorage.getItem(FLAG)).not.toBe('1')
  })

  it('đăng xuất bình thường: báo đang đăng xuất ngay, xong thì xóa cờ', async () => {
    const seen = mockServer()
    const s = create()
    await s.start()
    const pending = s.logout()
    expect(s.getSnapshot()).toEqual({ status: 'signing-out', user: null, failed: false })
    expect(s.getToken()).toBeNull()
    await pending
    expect(s.getSnapshot()).toEqual({ status: 'anonymous', user: null })
    expect(localStorage.getItem(FLAG)).not.toBe('1')
    expect(seen.logout).toBe(1)
  })

  // Máy chủ WorkTrack luôn trả 204 cho lệnh này; 401/403 là của proxy hoặc cổng Wi-Fi.
  it.each([401, 403])('bị chặn giữa đường với %i: chưa coi là đã đăng xuất', async (code) => {
    const seen = mockServer(fail(code))
    const s = create()
    await s.start()
    await s.logout()
    expect(s.getSnapshot()).toMatchObject({ status: 'signing-out', failed: true })
    expect(seen.alive).toBe(true)
  })

  it('localStorage bị xóa khi đang chờ: vẫn phải gửi lệnh, không tự coi là xong', async () => {
    const seen = mockServer(fail(503))
    const s = create()
    await s.start()
    await s.logout()
    localStorage.clear()
    await s.retry()
    expect(s.getSnapshot().status).toBe('anonymous')
    expect(seen).toMatchObject({ logout: 2, alive: false })
  })

  it('theo Retry-After, nhưng thử lại bằng tay thì gửi ngay', async () => {
    const seen = mockServer(fail(429, { 'Retry-After': '60' }))
    const s = create()
    await s.start()
    await s.logout()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(seen.logout).toBe(1)
    await s.retry()
    expect(seen.logout).toBe(2)
    expect(s.getSnapshot().status).toBe('anonymous')
  })

  it('đang chờ đăng xuất: lời gọi làm mới phiên không gửi gì và không vào lại', async () => {
    const seen = mockServer(fail(503, { 'Retry-After': '60' }))
    const s = create()
    await s.start()
    await s.logout()
    await expect(s.refresh()).resolves.toBeNull()
    expect(seen.refresh).toBe(1)
    expect(s.getSnapshot().status).toBe('signing-out')
  })

  it('chỉ lưu một cờ, không lưu token hay thông tin người dùng', async () => {
    mockServer(fail(503))
    const s = create()
    await s.start()
    await s.logout()
    expect(localStorage).toHaveLength(1)
    expect(localStorage.getItem(FLAG)).toBe('1')
    expect(sessionStorage).toHaveLength(0)
  })

  it('trình duyệt chặn localStorage: vẫn gửi lệnh và đăng xuất được', async () => {
    const seen = mockServer(fail(503))
    const s = create()
    await s.start()
    const spies = (['getItem', 'setItem', 'removeItem'] as const).map((m) =>
      vi.spyOn(Storage.prototype, m).mockImplementation(() => {
        throw new Error('blocked')
      }),
    )
    await s.logout()
    expect(s.getSnapshot().status).toBe('signing-out')
    await s.retry()
    spies.forEach((x) => {
      x.mockRestore()
    })
    expect(s.getSnapshot().status).toBe('anonymous')
    expect(seen.logout).toBe(2)
  })
})

describe('Tải lại trang khi đang chờ đăng xuất [CF-01]', () => {
  it('hoàn tất đăng xuất trước, không gọi làm mới phiên', async () => {
    localStorage.setItem(FLAG, '1')
    const seen = mockServer()
    const s = create()
    await s.start()
    expect(s.getSnapshot().status).toBe('anonymous')
    expect(seen).toEqual({ logout: 1, refresh: 0, alive: false })
    expect(localStorage.getItem(FLAG)).not.toBe('1')
  })

  it('máy chủ vẫn lỗi: vẫn chờ đăng xuất, không vào lại tài khoản cũ', async () => {
    localStorage.setItem(FLAG, '1')
    const seen = mockServer(fail(503))
    const s = create()
    await s.start()
    expect(s.getSnapshot()).toMatchObject({ status: 'signing-out', failed: true })
    expect(seen.refresh).toBe(0)
  })
})

describe('Đăng xuất khi mở nhiều tab [CF-01]', () => {
  it('tab khác bấm đăng xuất: tab này bỏ người dùng và token ngay', async () => {
    mockServer(fail(503))
    const s = create()
    await s.start()
    fromOtherTab('1')
    expect(s.getSnapshot()).toMatchObject({ status: 'signing-out', user: null })
    expect(s.getToken()).toBeNull()
    await vi.waitFor(() => {
      expect(s.getSnapshot()).toMatchObject({ failed: true })
    })
  })

  it('tab khác đăng xuất xong: tab này về đăng nhập, không gửi thêm lệnh', async () => {
    const seen = mockServer(fail(503, { 'Retry-After': '60' }))
    const s = create()
    await s.start()
    await s.logout()
    fromOtherTab('0')
    expect(s.getSnapshot().status).toBe('anonymous')
    await vi.advanceTimersByTimeAsync(90_000)
    expect(seen.logout).toBe(1)
  })

  it('hai tab cùng chờ khóa: chỉ một lệnh được gửi, không hủy nhầm phiên đăng nhập sau đó', async () => {
    stubLocks()
    const seen = mockServer()
    const a = create()
    const b = create()
    await a.start()
    await b.start()
    const first = a.logout()
    fromOtherTab('1')
    await first
    await vi.waitFor(() => {
      expect(b.getSnapshot().status).toBe('anonymous')
    })
    expect(seen.logout).toBe(1)
  })

  it('làm mới đang chờ khóa khi tab khác đăng xuất: không mở lại phiên', async () => {
    stubLocks()
    const seen = mockServer(fail(503, { 'Retry-After': '60' }))
    const s = create()
    await s.start()
    // Sự kiện storage chưa kịp tới, chỉ có cờ.
    localStorage.setItem(FLAG, '1')
    await expect(s.refresh()).resolves.toBeNull()
    expect(seen.refresh).toBe(1)
    expect(s.getSnapshot().status).toBe('signing-out')
  })

  it('đăng nhập trả lời sau khi tab khác đã bấm đăng xuất: không vào phiên', async () => {
    mockServer(fail(503))
    let release = () => {}
    const gate = new Promise<void>((r) => {
      release = r
    })
    server.use(
      mock.post(`${API}/api/v1/auth/login`, async () => {
        await gate
        return HttpResponse.json(makeSession('admin'))
      }),
      mock.post(REFRESH, fail(401)),
    )
    const s = create()
    await s.start()
    const login = s.login('a@b.vn', 'Matkhau123')
    fromOtherTab('1')
    release()
    await login
    expect(s.getSnapshot().status).toBe('signing-out')
    expect(s.getToken()).toBeNull()
  })
})
