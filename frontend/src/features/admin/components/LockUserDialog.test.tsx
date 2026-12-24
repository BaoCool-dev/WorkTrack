import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { AdminUser, UserImpact } from '../model/types'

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

const NO_IMPACT: UserImpact = { managedProjects: [], memberProjectCount: 0, openTaskCount: 0 }

/**
 * Backend giả: danh sách nhân sự + ảnh hưởng khi khóa + ghi lại đường dẫn khóa/mở khóa đã gọi.
 * `impact: 'error'` giả lập không tải được số liệu ảnh hưởng.
 */
function mockApi(
  lockError?: { code: string; message: string; status: number },
  impact: UserImpact | 'error' = NO_IMPACT,
) {
  const calls: string[] = []
  server.use(
    mock.get(`${API}/api/v1/users/:id/impact`, () =>
      impact === 'error'
        ? HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 })
        : HttpResponse.json(impact),
    ),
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

/** Mở hộp Khóa của một người và chờ tải xong số liệu ảnh hưởng (nút Khóa hết loading). */
async function openLockDialog(user: ReturnType<typeof userEvent.setup>, name: string) {
  const menu = await openMenu(user, name)
  await user.click(menu.getByRole('menuitem', { name: 'Khóa' }))
  const dialog = await screen.findByRole('dialog')
  await waitFor(() => {
    expect(within(dialog).getByRole('button', { name: 'Khóa' })).toBeEnabled()
  })
  return dialog
}

/** Các dòng trong khung cảnh báo dự án đang phụ trách. */
function projectLines(dialog: HTMLElement) {
  return within(dialog)
    .getAllByRole('listitem')
    .map((i) => i.textContent)
}

describe('Khóa / mở khóa tài khoản (CF-01)', () => {
  it.each([
    ['active', 'Nguyễn Văn An', ['Kỹ năng', 'Gửi link đặt lại mật khẩu', 'Khóa']],
    ['disabled', 'Lê Thị Cúc', ['Kỹ năng', 'Mở khóa']],
    // Khóa vẫn hiện nhưng mờ, kèm lý do (24/12, L3).
    [
      'pending',
      'Trần Bình',
      ['Kỹ năng', 'Gửi lại email kích hoạt', `Khóa${messages.admin.users.lockPending}`],
    ],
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
    const dialog = await openLockDialog(user, 'Nguyễn Văn An')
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
      'Không thể khóa Quản trị viên cuối cùng đang hoạt động. Hãy kích hoạt thêm một Quản trị viên khác trước.',
    ],
    ['USER_CANNOT_LOCK_SELF', 422, 'Bạn không thể tự khóa tài khoản của chính mình.'],
  ])('lỗi %s → câu tiếng Việt trong hộp thoại', async (code, status, text) => {
    const user = userEvent.setup()
    mockApi({ code, status, message: 'server message' })
    setup()
    const dialog = await openLockDialog(user, 'Nguyễn Văn An')
    await user.click(within(dialog).getByRole('button', { name: 'Khóa' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(text)
  })

  it('khóa Manager đang phụ trách dự án và có việc chưa xong → nêu tên dự án và số việc', async () => {
    const user = userEvent.setup()
    mockApi(undefined, {
      managedProjects: [
        { id: 'p-1', name: 'Cổng thông tin khách hàng', status: 'in_progress' },
        { id: 'p-2', name: 'Tích hợp cổng thanh toán VNPay', status: 'paused' },
        // Dự án đã đóng không nhắc khi khóa.
        { id: 'p-3', name: 'Website cũ', status: 'completed' },
      ],
      memberProjectCount: 2,
      openTaskCount: 4,
    })
    setup()
    const dialog = await openLockDialog(user, 'Nguyễn Văn An')
    expect(within(dialog).getByText('Đang phụ trách 2 dự án')).toBeVisible()
    expect(projectLines(dialog)).toEqual([
      'Cổng thông tin khách hàng',
      'Tích hợp cổng thanh toán VNPay',
    ])
    expect(within(dialog).getByText('Người này đang có 4 việc chưa xong.')).toBeVisible()
    // Vẫn cho khóa (nguyên tắc 16/12/2026: cảnh báo, không chặn).
    expect(within(dialog).getByRole('button', { name: 'Khóa' })).toBeEnabled()
  })

  it.each([
    [1, ['Dự án 1']],
    [3, ['Dự án 1', 'Dự án 2', 'Dự án 3']],
    [10, ['Dự án 1', 'Dự án 2', 'Dự án 3', '+7 dự án khác']],
  ])('khung cảnh báo khi phụ trách %i dự án → tối đa 3 tên', async (n, lines) => {
    const user = userEvent.setup()
    mockApi(undefined, {
      managedProjects: Array.from({ length: n }, (_, i) => ({
        id: `p-${String(i + 1)}`,
        name: `Dự án ${String(i + 1)}`,
        status: 'in_progress' as const,
      })),
      memberProjectCount: n,
      openTaskCount: 0,
    })
    setup()
    const dialog = await openLockDialog(user, 'Nguyễn Văn An')
    expect(
      within(dialog).getByText('Người này sẽ không đăng nhập được cho tới khi được mở khóa.'),
    ).toBeVisible()
    expect(within(dialog).getByText(`Đang phụ trách ${String(n)} dự án`)).toBeVisible()
    expect(projectLines(dialog)).toEqual(lines)
    expect(
      within(dialog).getByText('Sau khi khóa, hãy chuyển các dự án này: menu ⋯ → Chuyển dự án.'),
    ).toBeVisible()
  })

  it('người không có việc chưa xong → chỉ câu mặc định', async () => {
    const user = userEvent.setup()
    mockApi()
    setup()
    const dialog = await openLockDialog(user, 'Nguyễn Văn An')
    expect(
      within(dialog).getByText('Người này sẽ không đăng nhập được cho tới khi được mở khóa.'),
    ).toBeVisible()
    expect(within(dialog).queryByText(/việc chưa xong/)).toBeNull()
    expect(within(dialog).queryByText(/Đang phụ trách/)).toBeNull()
    expect(within(dialog).queryByRole('list')).toBeNull()
    expect(within(dialog).queryByText(/Chuyển dự án/)).toBeNull()
  })

  it('không tải được số liệu ảnh hưởng → vẫn khóa được với câu mặc định', async () => {
    const user = userEvent.setup()
    const calls = mockApi(undefined, 'error')
    setup()
    const dialog = await openLockDialog(user, 'Nguyễn Văn An')
    expect(
      within(dialog).getByText('Người này sẽ không đăng nhập được cho tới khi được mở khóa.'),
    ).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Khóa' }))
    expect(await screen.findByText('Đã khóa tài khoản')).toBeInTheDocument()
    expect(calls).toEqual(['/users/u-1/lock'])
  })
})
