import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Session } from '@/features/auth'
import { makeSession } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'

// A (Quản lý) đang đăng nhập, B mở link đặt mật khẩu của mình trong cùng trình duyệt.
const A = makeSession('manager').user
const ACTIVATED = 'Đã kích hoạt tài khoản. Trình duyệt này đang đăng nhập bằng tài khoản khác.'
const RESET = 'Đã đặt lại mật khẩu. Trình duyệt này đang đăng nhập bằng tài khoản khác.'
const LEAVE = 'Đăng xuất để vào tài khoản mới'
const STAY = 'Ở lại tài khoản hiện tại'

let session: Session | undefined
let verified = 0
let logouts = 0
beforeEach(() => {
  localStorage.clear()
  verified = 0
  logouts = 0
})
afterEach(() => {
  session?.dispose()
  session = undefined
  localStorage.clear()
})

async function submitAsB(
  purpose: 'activation' | 'password_reset',
  {
    email = 'moi@worktrack.local',
    refresh,
    beforeSubmit,
  }: {
    email?: string
    refresh?: () => Response | Promise<Response>
    beforeSubmit?: () => void
  } = {},
) {
  const user = userEvent.setup()
  const r = renderApp('/activate?token=tok-b', 'manager')
  session = r.session
  server.use(
    mock.post(`${API}/api/v1/auth/activation/verify`, () => {
      verified += 1
      return HttpResponse.json({ email, fullName: 'Người Mới', purpose })
    }),
    mock.post(`${API}/api/v1/auth/activation`, () => new HttpResponse(null, { status: 204 })),
    mock.post(`${API}/api/v1/auth/logout`, () => {
      logouts += 1
      return new HttpResponse(null, { status: 204 })
    }),
  )
  if (refresh) server.use(mock.post(`${API}/api/v1/auth/refresh`, refresh))
  await user.type(await screen.findByLabelText('Mật khẩu mới'), 'matkhau123')
  await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'matkhau123')
  beforeSubmit?.()
  await user.click(screen.getByRole('button', { name: /^(Kích hoạt tài khoản|Đặt lại mật khẩu)$/ }))
  return { ...r, user }
}

describe('Đặt mật khẩu khi trình duyệt đang có phiên của người khác [CF-01][UC02]', () => {
  it.each([
    ['kích hoạt', 'activation', ACTIVATED],
    ['đặt lại mật khẩu', 'password_reset', RESET],
  ] as const)(
    '%s: ở lại trang, báo rõ, không lộ tên hay email của A',
    async (_n, purpose, text) => {
      const { router, container } = await submitAsB(purpose)
      expect(await screen.findByText(text)).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/activate')
      expect(screen.getByRole('button', { name: LEAVE })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: STAY })).toBeInTheDocument()
      expect(screen.queryByLabelText('Mật khẩu mới')).not.toBeInTheDocument()
      expect(container.innerHTML).not.toContain(A.fullName)
      expect(container.innerHTML).not.toContain(A.email)
      expect(logouts).toBe(0)
    },
  )

  it('bấm Đăng xuất: máy chủ xác nhận rồi về trang đăng nhập, không kiểm lại link đã dùng', async () => {
    const { router, user } = await submitAsB('activation')
    await user.click(await screen.findByRole('button', { name: LEAVE }))
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
    expect(router.state.location.pathname + router.state.location.search).toBe('/login')
    expect(session?.getSnapshot().status).toBe('anonymous')
    expect([logouts, verified]).toEqual([1, 1])
  })

  it('bấm Ở lại: vào trang của A, không đăng xuất', async () => {
    const { router, user } = await submitAsB('activation')
    await user.click(await screen.findByRole('button', { name: STAY }))
    expect(await screen.findByRole('navigation', { name: 'Điều hướng chính' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(logouts).toBe(0)
  })

  it('phiên của A khôi phục xong sau khi B đã đặt mật khẩu: vẫn không vào trang của A', async () => {
    let release = () => {}
    const slowRefresh = new Promise<void>((r) => {
      release = r
    })
    const { router } = await submitAsB('activation', {
      refresh: async () => {
        await slowRefresh
        return HttpResponse.json(makeSession('manager'))
      },
    })
    await screen.findByRole('status', { name: 'Đang kiểm tra phiên đăng nhập…' })
    release()
    expect(await screen.findByText(ACTIVATED)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/activate')
  })

  it('A tự đặt lại mật khẩu của mình: không báo là tài khoản khác', async () => {
    const { router } = await submitAsB('password_reset', { email: A.email })
    await waitFor(() => {
      expect(router.state.location.pathname).not.toBe('/activate')
    })
    expect(screen.queryByText(RESET)).not.toBeInTheDocument()
  })

  it('máy chủ chưa trả lời được về phiên: vẫn báo mật khẩu đã lưu, có lại thì hỏi như thường', async () => {
    let busy = true
    const { router } = await submitAsB('activation', {
      refresh: () =>
        busy ? new HttpResponse(null, { status: 503 }) : HttpResponse.json(makeSession('manager')),
    })
    expect(await screen.findByText('Mật khẩu của bạn đã được lưu')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/activate')
    busy = false
    await session?.retry()
    expect(await screen.findByText(ACTIVATED)).toBeInTheDocument()
  })

  it('A đăng nhập ở tab khác sau khi B đã mở link: vẫn báo, không về form đăng nhập', async () => {
    let signedIn = false
    const { router } = await submitAsB('activation', {
      refresh: () =>
        signedIn
          ? HttpResponse.json(makeSession('manager'))
          : HttpResponse.json(
              { error: { code: 'UNAUTHENTICATED', message: 'x' } },
              { status: 401 },
            ),
      beforeSubmit: () => {
        expect(session?.getSnapshot().status).toBe('anonymous')
        signedIn = true
      },
    })
    expect(await screen.findByText(ACTIVATED)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/activate')
  })
})
