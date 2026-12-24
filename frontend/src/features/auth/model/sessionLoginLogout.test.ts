import { http as mock, HttpResponse } from 'msw'
import { messages } from '@/shared/lib/messages'
import { makeSession } from '@/test/fixtures'
import { API, server } from '@/test/server'
import { pause, relayStorage, resetTabs, stubLocks } from '@/test/tabs'
import { LOGIN_MARK_KEY } from './loginMark'
import { createSession, type Session } from './session'

// A (Quản lý) đăng xuất ở một tab trong lúc B (Thành viên) đăng nhập ở tab khác.
type Who = 'manager' | 'member'
let sessions: Session[] = []
const create = () => {
  const s = createSession()
  sessions.push(s)
  return s
}
/** Máy chủ giả: một cookie chung cho mọi tab, đăng xuất hủy đúng phiên của cookie lúc gửi. */
let m: {
  cookie: Who | null
  log: string[]
  hold: Partial<Record<string, Promise<void>>>
  failLogout: boolean
}
const held = (name: string) => {
  let release = () => {}
  m.hold[name] = new Promise<void>((r) => {
    release = r
  })
  return () => {
    m.hold[name] = undefined
    release()
  }
}
const busy = () => new HttpResponse(null, { status: 503, headers: { 'Retry-After': '60' } })

beforeEach(() => {
  localStorage.clear()
  stubLocks()
  relayStorage()
  m = { cookie: 'manager', log: [], hold: {}, failLogout: false }
  server.use(
    mock.post(`${API}/api/v1/auth/refresh`, () =>
      m.cookie
        ? HttpResponse.json(makeSession(m.cookie, `tok-${m.cookie}`))
        : HttpResponse.json({ error: { code: 'X', message: 'x' } }, { status: 401 }),
    ),
    mock.post(`${API}/api/v1/auth/login`, async ({ request }) => {
      const { email } = (await request.json()) as { email: string }
      m.log.push('login')
      await m.hold.login
      m.cookie = email.startsWith('member') ? 'member' : 'manager'
      m.log.push('login xong')
      return HttpResponse.json(makeSession(m.cookie, `tok-${m.cookie}`))
    }),
    mock.post(`${API}/api/v1/auth/logout`, async () => {
      m.log.push(`logout ${m.cookie ?? 'không ai'}`)
      await m.hold.logout
      if (m.failLogout) return busy()
      m.cookie = null
      m.log.push('logout xong')
      return new HttpResponse(null, { status: 204 })
    }),
  )
})
afterEach(() => {
  sessions.forEach((s) => {
    s.dispose()
  })
  sessions = []
  resetTabs()
})

/** Tab của A đã vào, tab kia đang ở form đăng nhập (mở lúc máy chủ bận nên chưa khôi phục được phiên). */
async function twoTabs() {
  const a = create()
  await a.login('manager@worktrack.local', 'Matkhau123')
  server.use(mock.post(`${API}/api/v1/auth/refresh`, busy, { once: true }))
  const form = create()
  await form.start()
  await a.start()
  m.log = []
  return { a, form }
}
const loginB = (s: Session) => s.login('member@worktrack.local', 'Matkhau123')
const role = (s: Session) => s.getSnapshot().user?.role
async function expectBEverywhere(...tabs: Session[]) {
  for (const s of tabs)
    await vi.waitFor(() => {
      expect(role(s)).toBe('member')
    })
  await pause(50)
  // Tải lại trang: vẫn là B, không còn cờ nào của A làm B bị đăng xuất.
  const reloaded = create()
  await reloaded.start()
  expect(role(reloaded)).toBe('member')
  expect(m.log).not.toContain('logout member')
}

describe('Đăng xuất của A và đăng nhập của B chạy lần lượt [CF-01]', () => {
  it('B đang chờ máy chủ thì A bấm Đăng xuất: B vẫn vào, tab của A chuyển sang B', async () => {
    const { a, form } = await twoTabs()
    const release = held('login')
    const login = loginB(form)
    await vi.waitFor(() => {
      expect(m.log).toEqual(['login'])
    })
    void a.logout()
    await pause(30)
    release()
    await login
    await expectBEverywhere(form, a)
    expect(m.log).toEqual(['login', 'login xong'])
  })

  it('đăng xuất của A tới trước: hoàn tất rồi mới gửi đăng nhập của B', async () => {
    const { a, form } = await twoTabs()
    const release = held('logout')
    const leaving = a.logout()
    // B đã bấm Đăng nhập trước khi tab này kịp biết A đang đăng xuất.
    const login = loginB(form)
    await pause(50)
    expect(m.log).toEqual(['logout manager'])
    release()
    await Promise.all([leaving, login])
    expect(m.log).toEqual(['logout manager', 'logout xong', 'login', 'login xong'])
    await expectBEverywhere(form)
  })

  it('đăng xuất của A đang chờ thử lại: B đăng nhập thì hoàn tất đăng xuất trước, lệnh thử lại sau đó không đụng tới B', async () => {
    const { a, form } = await twoTabs()
    m.failLogout = true
    // Chưa hoàn tất được: báo lỗi rõ, chưa gửi đăng nhập.
    const failed = expect(loginB(form)).rejects.toMatchObject({
      code: 'SESSION_BUSY',
      message: messages.auth.loginBusy,
    })
    await a.logout()
    expect(a.getSnapshot()).toMatchObject({ status: 'signing-out', failed: true })
    await failed
    expect(m.log).not.toContain('login')
    m.failLogout = false
    await loginB(form)
    await a.retry()
    await expectBEverywhere(form)
  })

  it('đăng xuất treo quá lâu: đăng nhập báo lỗi trong thời hạn, chưa gửi gì', async () => {
    const { a, form } = await twoTabs()
    const release = held('logout')
    void a.logout()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const failed = expect(loginB(form)).rejects.toMatchObject({ code: 'SESSION_BUSY' })
    await vi.advanceTimersByTimeAsync(11_000)
    await failed
    expect(m.log).not.toContain('login')
    release()
    await loginB(form)
    await expectBEverywhere(form)
  })

  it('lệnh hoàn tất đăng xuất do chính tab đăng nhập gửi bị treo: cũng có thời hạn', async () => {
    const { a, form } = await twoTabs()
    m.failLogout = true
    await a.logout()
    a.dispose() // Đóng tab của A khi đăng xuất chưa xong.
    const release = held('logout')
    const again = create()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const failed = expect(loginB(again)).rejects.toMatchObject({ code: 'SESSION_BUSY' })
    await vi.advanceTimersByTimeAsync(11_000)
    await failed
    m.failLogout = false
    release()
    await pause(30)
    expect(m.log).not.toContain('login')
    form.dispose()
    await loginB(again)
    await expectBEverywhere(again)
  })

  it('tab của A chưa kịp được báo mà bấm Đăng xuất: không gửi, chuyển sang B', async () => {
    const { a, form } = await twoTabs()
    vi.restoreAllMocks() // Không có sự kiện nào tới tab của A.
    await loginB(form)
    expect(role(a)).toBe('manager')
    await a.logout()
    await expectBEverywhere(a, form)
  })

  it('B tự bấm Đăng xuất: máy chủ hủy phiên của B, mọi tab đều thoát, tải lại không vào', async () => {
    const { a, form } = await twoTabs()
    await loginB(form)
    await vi.waitFor(() => {
      expect(role(a)).toBe('member')
    })
    await a.logout()
    await vi.waitFor(() => {
      expect(form.getSnapshot().status).toBe('anonymous')
    })
    expect(a.getSnapshot().status).toBe('anonymous')
    expect(m.log.at(-2)).toBe('logout member')
    const reloaded = create()
    await reloaded.start()
    expect(reloaded.getSnapshot().status).toBe('anonymous')
  })

  it('B đăng nhập sai mật khẩu khi A đăng xuất: B vẫn ở form, A thoát thật', async () => {
    const { a, form } = await twoTabs()
    const release = held('login')
    server.use(
      mock.post(`${API}/api/v1/auth/login`, async () => {
        m.log.push('login')
        await m.hold.login
        return HttpResponse.json({ error: { code: 'SAI', message: 'Sai' } }, { status: 401 })
      }),
    )
    const failed = expect(loginB(form)).rejects.toMatchObject({ code: 'SAI' })
    await vi.waitFor(() => {
      expect(m.log).toEqual(['login'])
    })
    const leaving = a.logout()
    await pause(20)
    release()
    await Promise.all([failed, leaving])
    expect(form.getSnapshot().status).not.toBe('signing-out')
    expect(a.getSnapshot().status).toBe('anonymous')
    expect(m.cookie).toBeNull()
  })

  it('dấu đăng nhập tới tab của A trễ hơn khóa: vẫn không gửi đăng xuất bằng phiên của B', async () => {
    const { a, form } = await twoTabs()
    // Trình duyệt chuyển localStorage và khóa giữa các tab bằng hai đường riêng, không hứa thứ tự.
    const real = localStorage.getItem.bind(localStorage)
    const before = real(LOGIN_MARK_KEY)
    let changedAt = 0
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation((key) => {
      const now = real(key)
      if (key !== LOGIN_MARK_KEY || now === before) return now
      changedAt ||= Date.now()
      return Date.now() - changedAt < 40 ? before : now
    })
    const release = held('login')
    const login = loginB(form)
    await vi.waitFor(() => {
      expect(m.log).toEqual(['login'])
    })
    void a.logout()
    release()
    await login
    await expectBEverywhere(form, a)
  })

  it.each([
    ['chưa kịp được báo', false],
    ['lần đăng nhập kia còn đang chờ máy chủ', true],
  ])('chính A đăng nhập lại ở tab khác, %s: bấm Đăng xuất vẫn thoát thật', async (_n, waiting) => {
    const { a, form } = await twoTabs()
    const release = waiting ? held('login') : () => {}
    if (!waiting) vi.restoreAllMocks()
    const again = form.login('manager@worktrack.local', 'Matkhau123')
    if (waiting)
      await vi.waitFor(() => {
        expect(m.log).toEqual(['login'])
      })
    else await again
    const leaving = a.logout()
    release()
    await Promise.all([again, leaving])
    await vi.waitFor(() => {
      expect(a.getSnapshot().status).toBe('anonymous')
    })
    expect(m.cookie).toBeNull()
    if (waiting)
      await vi.waitFor(() => {
        expect(form.getSnapshot().status).toBe('anonymous')
      })
  })

  it('A đăng nhập lại ở tab khác giữa lúc tab này đang làm mới: lần bấm Đăng xuất đầu tiên có tác dụng', async () => {
    Reflect.deleteProperty(navigator, 'locks')
    const { a, form } = await twoTabs()
    let release = () => {}
    const gate = new Promise<void>((r) => {
      release = r
    })
    server.use(
      mock.post(`${API}/api/v1/auth/refresh`, async () => {
        await gate
        return HttpResponse.json(makeSession('manager'))
      }),
    )
    const refreshing = a.refresh()
    await form.login('manager@worktrack.local', 'Matkhau123')
    await pause(20)
    release()
    await refreshing
    await a.logout()
    expect(a.getSnapshot().status).toBe('anonymous')
    expect(m.log).toContain('logout manager')
  })
})
