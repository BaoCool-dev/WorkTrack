import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { AdminUser } from '../model/types'

const LABEL = 'Gửi link đặt lại mật khẩu'

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

const person = (id: string, fullName: string, role: Role, status: AdminUser['status'] = 'active') =>
  ({
    id,
    email: `${id}@worktrack.local`,
    fullName,
    role,
    status,
    lastLoginAt: null,
    createdAt: '2026-11-01T00:00:00Z',
    permissions: [],
    department: null,
    jobTitle: null,
    skills: [],
  }) satisfies AdminUser

const USERS: AdminUser[] = [
  person('u-1', 'Nguyễn Văn An', 'member'),
  person('u-2', 'Vũ Minh Quân', 'manager'),
  person('u-3', 'Đặng Thu Hương', 'admin'),
  person('u-4', 'Phạm Quốc Hùng', 'ceo'),
  person('u-5', 'Trần Bình', 'member', 'pending'),
  person('u-6', 'Lê Thị Cúc', 'member', 'disabled'),
]

function setup(role: Role, error?: { code: string; message: string; status: number }) {
  const calls: string[] = []
  server.use(
    mock.get(`${API}/api/v1/users`, () =>
      HttpResponse.json({ items: USERS, page: 1, pageSize: 20, total: USERS.length }),
    ),
    mock.get(`${API}/api/v1/departments`, () => HttpResponse.json({ items: [] })),
    mock.get(`${API}/api/v1/job-titles`, () => HttpResponse.json({ items: [] })),
    mock.post(`${API}/api/v1/users/:id/password-reset-email`, ({ params }) => {
      calls.push(String(params.id))
      return error
        ? HttpResponse.json(
            { error: { code: error.code, message: error.message } },
            { status: error.status },
          )
        : new HttpResponse(null, { status: 204 })
    }),
  )
  current = renderApp('/admin/users', role).session
  return calls
}

/** Người nào có mục gửi link trong menu "⋯". */
async function whoHasItem(user: ReturnType<typeof userEvent.setup>) {
  const table = await screen.findByRole('table')
  await within(table).findByText('Nguyễn Văn An')
  const found: string[] = []
  for (const u of USERS) {
    const button = within(table).queryByRole('button', { name: `Thao tác khác ${u.fullName}` })
    if (!button) continue
    await user.click(button)
    if (within(screen.getByRole('menu')).queryByRole('menuitem', { name: LABEL })) found.push(u.id)
    await user.keyboard('{Escape}')
  }
  return found
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Thao tác khác Nguyễn Văn An' }))
  await user.click(screen.getByRole('menuitem', { name: LABEL }))
  return within(await screen.findByRole('dialog'))
}

describe('Gửi link đặt lại mật khẩu (CF-01)', () => {
  it.each<[Role, string[]]>([
    ['admin', ['u-1', 'u-2']],
    ['ceo', ['u-1', 'u-2', 'u-3', 'u-4']],
  ])('%s chỉ thấy mục này ở tài khoản đang hoạt động và đúng vai trò', async (role, want) => {
    const user = userEvent.setup()
    setup(role)
    expect(await whoHasItem(user)).toEqual(want)
  })

  it('nói rõ gửi tới email nào, xác nhận mới gọi API rồi báo đã gửi', async () => {
    const user = userEvent.setup()
    const calls = setup('admin')
    const dialog = await openDialog(user)
    expect(dialog.getByText(/u-1@worktrack\.local/)).toBeVisible()
    expect(dialog.getByText(/72 giờ/)).toBeVisible()
    expect(calls).toEqual([])
    await user.click(dialog.getByRole('button', { name: 'Gửi link' }))
    expect(await screen.findByText('Đã gửi link đặt lại mật khẩu')).toBeInTheDocument()
    expect(calls).toEqual(['u-1'])
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('bấm Hủy → không gọi API', async () => {
    const user = userEvent.setup()
    const calls = setup('admin')
    const dialog = await openDialog(user)
    await user.click(dialog.getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it.each([
    ['EMAIL_DELIVERY_FAILED', 502, 'Không gửi được email, vui lòng thử lại sau'],
    ['FORBIDDEN', 403, /Bạn chỉ gửi được cho tài khoản có vai trò thấp hơn mình/],
  ])('lỗi %s → hiện trong hộp thoại, hộp thoại vẫn mở', async (code, status, text) => {
    const user = userEvent.setup()
    setup('admin', { code, status, message: 'Không gửi được email, vui lòng thử lại sau' })
    const dialog = await openDialog(user)
    await user.click(dialog.getByRole('button', { name: 'Gửi link' }))
    expect(await dialog.findByText(text)).toBeVisible()
  })
})
