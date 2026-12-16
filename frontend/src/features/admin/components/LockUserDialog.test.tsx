import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { AdminUser } from '../model/types'

let current: Session | undefined
function setup(role: Role = 'admin') {
  current = renderApp('/admin/users', role).session
}
afterEach(() => {
  current?.dispose()
  current = undefined
})

function makeAdminUser(over: Partial<AdminUser>): AdminUser {
  return {
    id: 'u-x',
    email: 'x@worktrack.local',
    fullName: 'x',
    role: 'member',
    status: 'active',
    lastLoginAt: null,
    createdAt: '2026-11-01T00:00:00Z',
    permissions: [],
    department: null,
    jobTitle: null,
    skills: [],
    ...over,
  }
}

const USERS: AdminUser[] = [
  makeAdminUser({ id: 'u-1', fullName: 'Nguyễn Văn An' }),
  makeAdminUser({ id: 'u-2', fullName: 'Trần Bình', status: 'pending' }),
  makeAdminUser({ id: 'u-3', fullName: 'Lê Thị Cúc', status: 'disabled' }),
  // Chính người đang đăng nhập (fixtures: admin có id "u-admin").
  makeAdminUser({ id: 'u-admin', fullName: 'Trần Thị Mai', role: 'admin' }),
]

/** Backend giả: danh sách nhân sự + ghi lại đường dẫn khóa/mở khóa đã gọi. */
function mockApi(lockError?: { code: string; message: string; status: number }) {
  const calls: string[] = []
  server.use(
    mock.get(`${API}/api/v1/users`, () =>
      HttpResponse.json({ items: USERS, page: 1, pageSize: 20, total: USERS.length }),
    ),
    mock.get(`${API}/api/v1/departments`, () => HttpResponse.json({ items: [] })),
    mock.get(`${API}/api/v1/job-titles`, () => HttpResponse.json({ items: [] })),
    mock.post(`${API}/api/v1/users/:id/:action`, ({ params }) => {
      calls.push(`/users/${String(params.id)}/${String(params.action)}`)
      if (lockError)
        return HttpResponse.json(
          { error: { code: lockError.code, message: lockError.message } },
          { status: lockError.status },
        )
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return calls
}

async function rowOf(name: string) {
  const table = await screen.findByRole('table')
  const row = (await within(table).findByText(name)).closest('tr')
  if (!row) throw new Error(`không thấy dòng ${name}`)
  return within(row)
}

/** Mở menu "⋯" của một hàng; menu nằm ngoài bảng (portal) nên tìm trên toàn màn hình. */
async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click((await rowOf(name)).getByRole('button', { name: `Thao tác khác ${name}` }))
  return within(screen.getByRole('menu'))
}

describe('Khóa / mở khóa tài khoản (CF-01)', () => {
  it.each([
    ['active', 'Nguyễn Văn An', ['Kỹ năng', 'Khóa']],
    ['disabled', 'Lê Thị Cúc', ['Kỹ năng', 'Mở khóa']],
    ['pending', 'Trần Bình', ['Kỹ năng', 'Gửi lại email kích hoạt']],
    ['chính mình', 'Trần Thị Mai', ['Kỹ năng']],
  ])('menu của tài khoản %s có đúng các mục', async (_, name, labels) => {
    const user = userEvent.setup()
    mockApi()
    setup()
    const menu = await openMenu(user, name)
    expect(menu.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(labels)
  })

  it('CEO cũng thấy mục Khóa', async () => {
    const user = userEvent.setup()
    mockApi()
    setup('ceo')
    const menu = await openMenu(user, 'Nguyễn Văn An')
    expect(menu.getByRole('menuitem', { name: 'Khóa' })).toBeVisible()
  })

  it('xác nhận khóa → gọi POST /lock và hiện toast', async () => {
    const user = userEvent.setup()
    const calls = mockApi()
    setup()
    const menu = await openMenu(user, 'Nguyễn Văn An')
    await user.click(menu.getByRole('menuitem', { name: 'Khóa' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Khóa tài khoản Nguyễn Văn An?')).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Khóa' }))
    expect(await screen.findByText('Đã khóa tài khoản')).toBeInTheDocument()
    expect(calls).toEqual(['/users/u-1/lock'])
  })

  it('bấm Hủy thì không gọi API', async () => {
    const user = userEvent.setup()
    const calls = mockApi()
    setup()
    const menu = await openMenu(user, 'Nguyễn Văn An')
    await user.click(menu.getByRole('menuitem', { name: 'Khóa' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(calls).toEqual([])
  })

  it('mở khóa → gọi POST /unlock', async () => {
    const user = userEvent.setup()
    const calls = mockApi()
    setup()
    const menu = await openMenu(user, 'Lê Thị Cúc')
    await user.click(menu.getByRole('menuitem', { name: 'Mở khóa' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Mở khóa' }))
    expect(await screen.findByText('Đã mở khóa tài khoản')).toBeInTheDocument()
    expect(calls).toEqual(['/users/u-3/unlock'])
  })

  it.each([
    [
      'USER_LAST_ACTIVE_ADMIN',
      409,
      'Không thể khóa Admin cuối cùng đang hoạt động. Hãy kích hoạt thêm một Admin khác trước.',
    ],
    ['USER_CANNOT_LOCK_SELF', 422, 'Bạn không thể tự khóa tài khoản của chính mình.'],
  ])('lỗi %s → câu tiếng Việt trong hộp thoại', async (code, status, text) => {
    const user = userEvent.setup()
    mockApi({ code, status, message: 'server message' })
    setup()
    const menu = await openMenu(user, 'Nguyễn Văn An')
    await user.click(menu.getByRole('menuitem', { name: 'Khóa' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Khóa' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(text)
  })
})
