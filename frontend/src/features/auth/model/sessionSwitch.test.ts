import { http as mock, HttpResponse } from 'msw'
import { makeSession } from '@/test/fixtures'
import { API, server } from '@/test/server'
import { pause, relayStorage, resetTabs, stubLocks } from '@/test/tabs'
import { createSession, type Session } from './session'

// Tab đang mở tài khoản A, B đăng nhập ở tab khác: cookie phiên là của chung mọi tab.
let sessions: Session[] = []
const create = () => {
  const s = createSession()
  sessions.push(s)
  return s
}
let cookie: 'manager' | 'member'
let refreshes: number
beforeEach(() => {
  localStorage.clear()
  cookie = 'manager'
  refreshes = 0
  relayStorage()
  server.use(
    mock.post(`${API}/api/v1/auth/refresh`, () => {
      refreshes += 1
      return HttpResponse.json(makeSession(cookie, `tok-${cookie}`))
    }),
    mock.post(`${API}/api/v1/auth/login`, async ({ request }) => {
      const { email } = (await request.json()) as { email: string }
      cookie = email.startsWith('member') ? 'member' : 'manager'
      return HttpResponse.json(makeSession(cookie, `tok-${cookie}`))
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

/** Ghi lại lần lượt vai trò (hoặc trạng thái) mà giao diện thấy. */
function watch(s: Session) {
  const seen: string[] = []
  s.subscribe(() => {
    const st = s.getSnapshot()
    seen.push(st.user?.role ?? st.status)
  })
  return seen
}

describe('Tab khác đăng nhập tài khoản khác [CF-01]', () => {
  it.each([
    ['có Web Locks', true],
    ['không có Web Locks', false],
  ])('%s: tab của A được báo ngay, bỏ A trước rồi mới vào B', async (_n, locks) => {
    if (locks) stubLocks()
    const a = create()
    await a.start()
    const seen = watch(a)
    await create().login('member@worktrack.local', 'Matkhau123')
    await vi.waitFor(() => {
      expect(a.getSnapshot().user?.role).toBe('member')
    })
    expect(seen).toEqual(['loading', 'member'])
    expect(a.getToken()).toBe('tok-member')
  })

  it('không nhận được thông báo: lần làm mới sau vẫn bỏ A trước khi vào B, lời gọi của A không nhận token của B', async () => {
    const a = create()
    await a.start()
    const seen = watch(a)
    cookie = 'member'
    await expect(a.refresh()).resolves.toBeNull()
    expect(seen).toEqual(['loading', 'member'])
  })

  it('máy chủ lỗi lúc đổi người: không hiện lại A, tự thử lại rồi vào B', async () => {
    const a = create()
    await a.start()
    server.use(
      mock.post(
        `${API}/api/v1/auth/refresh`,
        () => new HttpResponse(null, { status: 503, headers: { 'Retry-After': '60' } }),
        { once: true },
      ),
    )
    await create().login('member@worktrack.local', 'Matkhau123')
    await vi.waitFor(() => {
      expect(a.getSnapshot()).toMatchObject({ status: 'loading', reconnecting: true })
    })
    expect(a.getToken()).toBeNull()
    await a.retry()
    expect(a.getSnapshot().user?.role).toBe('member')
  })

  it('cùng một người đăng nhập ở tab khác hoặc làm mới phiên: không rời phiên, không gọi thêm', async () => {
    stubLocks()
    const a = create()
    await a.start()
    const seen = watch(a)
    await create().login('manager@worktrack.local', 'Matkhau123')
    await pause(30)
    expect(seen).toEqual([])
    expect(refreshes).toBe(1)
    await a.refresh()
    expect(seen).toEqual(['manager'])
  })

  it('đang chuyển sang B thì C đăng nhập tiếp: vào đúng người đăng nhập sau cùng', async () => {
    const a = create()
    await a.start()
    let release = () => {}
    server.use(
      mock.post(
        `${API}/api/v1/auth/refresh`,
        async () => {
          await new Promise<void>((r) => {
            release = r
          })
          return HttpResponse.json(makeSession('member'))
        },
        { once: true },
      ),
    )
    await create().login('member@worktrack.local', 'Matkhau123')
    await pause(30)
    expect(a.getSnapshot().status).toBe('loading')
    server.use(
      mock.post(`${API}/api/v1/auth/login`, () => HttpResponse.json(makeSession('admin'))),
      mock.post(`${API}/api/v1/auth/refresh`, () => HttpResponse.json(makeSession('admin'))),
    )
    await create().login('admin@worktrack.local', 'Matkhau123')
    await pause(30)
    release()
    await pause(30)
    expect(a.getSnapshot().user?.role).toBe('admin')
  })

  it('không lưu token hay thông tin đọc được của người dùng', async () => {
    const a = create()
    await a.login('member@worktrack.local', 'Matkhau123')
    const saved = Object.entries(localStorage).join()
    for (const x of ['tok-member', 'member@worktrack.local', makeSession('member').user.fullName])
      expect(saved).not.toContain(x)
    expect(sessionStorage).toHaveLength(0)
  })
})
