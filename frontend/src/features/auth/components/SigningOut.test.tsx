import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import { messages } from '@/shared/lib/messages'
import { makeSession } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { Session } from '../model/session'

// Màn hình khi đăng xuất chưa tới được máy chủ.
const LOGOUT = `${API}/api/v1/auth/logout`
const FLAG = 'wt.auth.logoutPending'
const FAILED = 'Chưa đăng xuất được khỏi máy chủ, đang thử lại'
const done = () => new HttpResponse(null, { status: 204 })
const later = (status: number) => () =>
  new HttpResponse(null, { status, headers: { 'Retry-After': '60' } })

let current: Session | undefined
beforeEach(() => {
  localStorage.clear()
})
afterEach(() => {
  current?.dispose()
  current = undefined
  localStorage.clear()
})

function open(path: string) {
  const r = renderApp(path, 'member')
  current = r.session
  return r
}
const fullName = makeSession('member').user.fullName
const clickLogout = async () => {
  await userEvent.setup().click(await screen.findByRole('button', { name: messages.auth.logout }))
}

describe('Màn chờ đăng xuất [CF-01]', () => {
  it.each([
    ['mất mạng', () => HttpResponse.error()],
    ['429', later(429)],
    ['503', later(503)],
  ])('%s: ẩn dữ liệu, không báo đã đăng xuất, có nút thử lại', async (_n, reply) => {
    server.use(mock.post(LOGOUT, reply))
    open('/my-tasks')
    await clickLogout()
    expect(await screen.findByText(FAILED)).toBeInTheDocument()
    expect(screen.queryByText(messages.auth.loggedOut)).not.toBeInTheDocument()
    expect(screen.queryByTitle(fullName)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(messages.auth.password)).not.toBeInTheDocument()

    server.use(mock.post(LOGOUT, done))
    await userEvent.setup().click(screen.getByRole('button', { name: 'Thử lại ngay' }))
    expect(await screen.findByText(messages.auth.loggedOut)).toBeInTheDocument()
    expect(await screen.findByLabelText(messages.auth.password)).toBeInTheDocument()
    expect(screen.queryByText(FAILED)).not.toBeInTheDocument()
  })

  it('lệnh ghi dở của người cũ trả về trong lúc chờ: người đăng nhập sau không thấy dữ liệu đó', async () => {
    server.use(mock.post(LOGOUT, later(503)))
    const { queryClient, session } = open('/my-tasks')
    await clickLogout()
    await screen.findByText(FAILED)
    queryClient.setQueryData(['du-lieu-nguoi-cu'], 'x')
    server.use(mock.post(LOGOUT, done))
    await session.retry()
    await screen.findByLabelText(messages.auth.password)
    expect(queryClient.getQueryData(['du-lieu-nguoi-cu'])).toBeUndefined()
  })

  it('trình duyệt báo có mạng lại: tự thử lại và xong', async () => {
    server.use(mock.post(LOGOUT, later(503)))
    open('/my-tasks')
    await clickLogout()
    await screen.findByText(FAILED)
    server.use(mock.post(LOGOUT, done))
    window.dispatchEvent(new Event('online'))
    expect(await screen.findByText(messages.auth.loggedOut)).toBeInTheDocument()
  })

  it('tải lại khi đang chờ: vẫn ở màn chờ, xong thì về đăng nhập, không vào tài khoản cũ', async () => {
    localStorage.setItem(FLAG, '1')
    server.use(mock.post(LOGOUT, later(503)))
    const { router } = open('/my-tasks')
    expect(await screen.findByText(FAILED)).toBeInTheDocument()
    expect(screen.queryByTitle(fullName)).not.toBeInTheDocument()
    server.use(mock.post(LOGOUT, done))
    await userEvent.setup().click(screen.getByRole('button', { name: 'Thử lại ngay' }))
    await screen.findByLabelText(messages.auth.password)
    await waitFor(() => {
      expect(router.state.location.pathname + router.state.location.search).toBe('/login')
    })
  })
})
