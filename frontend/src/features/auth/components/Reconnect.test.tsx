import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import { messages } from '@/shared/lib/messages'
import { makeSession } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { Session } from '../model/session'

// T4: màn hình khi không làm mới được phiên.
const t = messages.auth.reconnect
const REFRESH = `${API}/api/v1/auth/refresh`
const busy = () =>
  HttpResponse.json(
    { error: { code: 'RATE_LIMITED', message: 'x' } },
    { status: 429, headers: { 'Retry-After': '60' } },
  )
const users = () => HttpResponse.json({ items: [], page: 1, pageSize: 20, total: 0 })

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

function open(path: string) {
  const r = renderApp(path, 'admin')
  current = r.session
  server.use(
    mock.get(`${API}/api/v1/me/notifications/unread-count`, () => HttpResponse.json({ count: 0 })),
    mock.get(`${API}/api/v1/users`, users),
  )
  return r
}

describe('Mất kết nối khi làm mới phiên (T4)', () => {
  it('tải lại trang gặp 429: ở nguyên trang đích, hiện Đang kết nối lại; Thử lại thì vào được', async () => {
    const { router } = open('/admin/users?status=active')
    server.use(mock.post(REFRESH, busy))
    expect(await screen.findByText(t.title)).toBeInTheDocument()
    expect(screen.queryByLabelText(messages.auth.password)).not.toBeInTheDocument()
    expect(router.state.location.pathname + router.state.location.search).toBe(
      '/admin/users?status=active',
    )
    server.use(mock.post(REFRESH, () => HttpResponse.json(makeSession('admin'))))
    await userEvent.setup().click(screen.getByRole('button', { name: t.retry }))
    expect(await screen.findByRole('button', { name: messages.notifications.bell })).toBeVisible()
    expect(screen.queryByText(t.title)).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/admin/users')
  })

  it('đang dùng: hiện dải Đang kết nối lại, vẫn thấy trang; nối lại xong thì dải mất', async () => {
    const { session } = open('/admin/users')
    await screen.findByRole('button', { name: messages.notifications.bell })
    server.use(mock.post(REFRESH, () => new HttpResponse(null, { status: 503 })))
    await session.refresh()
    expect(await screen.findByText(t.title)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: messages.notifications.bell })).toBeInTheDocument()
    server.use(mock.post(REFRESH, () => HttpResponse.json(makeSession('admin'))))
    await userEvent.setup().click(screen.getByRole('button', { name: t.retry }))
    await waitFor(() => {
      expect(screen.queryByText(t.title)).not.toBeInTheDocument()
    })
  })

  it('mở trang đăng nhập khi máy chủ không làm mới được phiên: vẫn có form và đăng nhập được', async () => {
    const { router } = open('/login')
    server.use(
      mock.post(REFRESH, () => new HttpResponse(null, { status: 500 })),
      mock.post(`${API}/api/v1/auth/login`, () => HttpResponse.json(makeSession('admin'))),
    )
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(messages.auth.email), 'admin@worktrack.local')
    await user.type(screen.getByLabelText(messages.auth.password), 'Matkhau123')
    await user.click(screen.getByRole('button', { name: messages.auth.submitLogin }))
    expect(await screen.findByRole('button', { name: messages.notifications.bell })).toBeVisible()
    expect(router.state.location.pathname).not.toBe('/login')
  })

  it('đăng nhập khi lệnh làm mới cũ còn treo: báo lỗi rõ, nút bấm lại được', async () => {
    const { session } = open('/login')
    server.use(mock.post(REFRESH, () => new HttpResponse(null, { status: 503 })))
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(messages.auth.email), 'admin@worktrack.local')
    await user.type(screen.getByLabelText(messages.auth.password), 'Matkhau123')
    const login = vi.fn(() => HttpResponse.json(makeSession('admin')))
    let release = () => {}
    const gate = new Promise<void>((r) => {
      release = r
    })
    server.use(
      mock.post(`${API}/api/v1/auth/login`, login),
      mock.post(REFRESH, async () => {
        await gate
        return HttpResponse.json(makeSession('member'))
      }),
    )
    const old = session.retry()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const button = screen.getByRole('button', { name: messages.auth.submitLogin })
    fireEvent.click(button)
    await waitFor(() => {
      expect(button).toBeDisabled()
    })
    await vi.advanceTimersByTimeAsync(11_000)
    expect(await screen.findByText(messages.auth.loginBusy)).toBeInTheDocument()
    expect(button).toBeEnabled()
    expect(login).not.toHaveBeenCalled()
    release()
    await old
    // Lệnh cũ của A về sau đó cũng không tự mở tài khoản A.
    expect(session.getSnapshot().status).not.toBe('authenticated')
    fireEvent.click(button)
    expect(await screen.findByRole('button', { name: messages.notifications.bell })).toBeVisible()
    expect(session.getSnapshot().user?.role).toBe('admin')
  })

  it('tài khoản bị khóa giữa chừng: vẫn bị đưa ra trang đăng nhập', async () => {
    const { session, router } = open('/admin/users')
    await screen.findByRole('button', { name: messages.notifications.bell })
    const disabled = () =>
      HttpResponse.json(
        { error: { code: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị khóa' } },
        { status: 401 },
      )
    server.use(mock.get(`${API}/api/v1/users`, disabled), mock.post(REFRESH, disabled))
    await session.refresh()
    expect(await screen.findByLabelText(messages.auth.password)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })
})
