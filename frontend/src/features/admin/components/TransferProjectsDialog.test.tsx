import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { AdminUser, ManagedProject } from '../model/types'

const t = messages.admin.transfer

let current: Session | undefined
function setup(role: Role = 'admin') {
  current = renderApp('/admin/users', role).session
}
afterEach(() => {
  current?.dispose()
  current = undefined
})

function person(id: string, fullName: string, over: Partial<AdminUser> = {}): AdminUser {
  return {
    id,
    email: `${id}@worktrack.local`,
    fullName,
    role: 'manager',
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

const AN = person('m-an', 'Nguyễn Văn An')
const BINH = person('m-binh', 'Trần Bình')
const CUC = person('m-cuc', 'Lê Thị Cúc', { status: 'disabled' })
const HA = person('u-ha', 'Đỗ Thu Hà', { role: 'member' })
const USERS = [AN, BINH, CUC, HA]

const PORTAL: ManagedProject = { id: 'p-1', name: 'Cổng khách hàng', status: 'in_progress' }
const VNPAY: ManagedProject = { id: 'p-2', name: 'Tích hợp VNPay', status: 'completed' }

interface Options {
  projects?: ManagedProject[]
  users?: AdminUser[]
  putError?: { code: string; status: number }
  /** Số lần đầu GET impact trả lỗi 500. */
  impactFailures?: number
}

/** Backend giả: lọc nhân sự theo query như server thật; dự án đã chuyển biến mất khỏi impact. */
function mockApi({
  projects = [PORTAL, VNPAY],
  users = USERS,
  putError,
  impactFailures = 0,
}: Options = {}) {
  let remaining = projects
  const calls = { impact: [] as string[], put: [] as { path: string; body: unknown }[] }
  server.use(
    mock.get(`${API}/api/v1/users/:id/impact`, ({ params }) => {
      calls.impact.push(String(params.id))
      if (calls.impact.length <= impactFailures)
        return HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 })
      return HttpResponse.json({
        managedProjects: remaining,
        memberProjectCount: 0,
        openTaskCount: 0,
      })
    }),
    mock.get(`${API}/api/v1/users`, ({ request }) => {
      const q = new URL(request.url).searchParams
      const items = users.filter(
        (u) =>
          (!q.get('role') || u.role === q.get('role')) &&
          (!q.get('status') || u.status === q.get('status')),
      )
      return HttpResponse.json({ items, page: 1, pageSize: 20, total: items.length })
    }),
    mock.get(`${API}/api/v1/departments`, () => HttpResponse.json({ items: [] })),
    mock.get(`${API}/api/v1/job-titles`, () => HttpResponse.json({ items: [] })),
    mock.put(`${API}/api/v1/projects/:id/manager`, async ({ params, request }) => {
      calls.put.push({ path: new URL(request.url).pathname, body: await request.json() })
      if (putError)
        return HttpResponse.json(
          { error: { code: putError.code, message: 'câu của server' } },
          { status: putError.status },
        )
      remaining = remaining.filter((p) => p.id !== params.id)
      return HttpResponse.json({ id: params.id })
    }),
  )
  return calls
}

type User = ReturnType<typeof userEvent.setup>

async function openMenu(user: User, name: string) {
  await user.click(await screen.findByRole('button', { name: `Thao tác khác ${name}` }))
  return within(screen.getByRole('menu'))
}

async function openTransfer(user: User, name = AN.fullName) {
  const menu = await openMenu(user, name)
  await user.click(menu.getByRole('menuitem', { name: 'Chuyển dự án' }))
  return within(await screen.findByRole('dialog', { name: t.title(name) }))
}

type DialogQueries = Awaited<ReturnType<typeof openTransfer>>

/** Chọn Trần Bình cho dự án Cổng khách hàng rồi bấm "Chuyển" (chưa xác nhận). */
async function askTransfer(user: User, dialog: DialogQueries) {
  await user.selectOptions(await dialog.findByLabelText(t.recipientLabel(PORTAL.name)), BINH.id)
  await user.click(dialog.getByRole('button', { name: t.submitLabel(PORTAL.name) }))
}

describe('Chuyển dự án ở trang Nhân sự (CF-02, CF-03)', () => {
  it('liệt kê mọi dự án kèm trạng thái, gồm cả dự án đã đóng', async () => {
    const user = userEvent.setup()
    mockApi()
    setup()
    const dialog = await openTransfer(user)
    const rows = within(await dialog.findByRole('list', { name: t.listLabel })).getAllByRole(
      'listitem',
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Cổng khách hàng')
    expect(rows[0]).toHaveTextContent('Đang tiến hành')
    expect(rows[1]).toHaveTextContent('Tích hợp VNPay')
    expect(rows[1]).toHaveTextContent('Hoàn thành')
  })

  it('ô chọn chỉ có Manager đang hoạt động, không có chính người đó; chưa chọn thì khóa nút', async () => {
    const user = userEvent.setup()
    mockApi()
    setup()
    const dialog = await openTransfer(user)
    const select = await dialog.findByLabelText(t.recipientLabel(PORTAL.name))
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([t.choose, `${BINH.fullName} (${BINH.email})`])
    expect(dialog.getByRole('button', { name: t.submitLabel(PORTAL.name) })).toBeDisabled()
  })

  it('không còn Manager nào khác → khóa ô chọn và nói cách xử lý', async () => {
    const user = userEvent.setup()
    mockApi({ users: [AN, CUC, HA] })
    setup()
    const dialog = await openTransfer(user)
    expect(
      await dialog.findByText(
        'Chưa có Quản lý dự án nào khác đang hoạt động. Tạo hoặc nâng quyền một người trước.',
      ),
    ).toBeVisible()
    expect(dialog.getByLabelText(t.recipientLabel(PORTAL.name))).toBeDisabled()
  })

  it('không phụ trách dự án nào → câu trạng thái rỗng', async () => {
    const user = userEvent.setup()
    mockApi({ projects: [] })
    setup()
    const dialog = await openTransfer(user)
    expect(await dialog.findByText('Người này không phụ trách dự án nào.')).toBeVisible()
  })

  it('không tải được dự án → báo lỗi, "Thử lại" thì hiện danh sách', async () => {
    const user = userEvent.setup()
    mockApi({ impactFailures: 1 })
    setup()
    const dialog = await openTransfer(user)
    expect(await dialog.findByText(t.loadError)).toBeVisible()
    await user.click(dialog.getByRole('button', { name: 'Thử lại' }))
    expect(await dialog.findByText(PORTAL.name)).toBeVisible()
  })

  it('"Chuyển" hỏi lại trước; "Hủy" không gọi API', async () => {
    const user = userEvent.setup()
    const calls = mockApi()
    setup()
    const dialog = await openTransfer(user)
    await askTransfer(user, dialog)
    expect(
      dialog.getByText(
        'Chuyển dự án Cổng khách hàng cho Trần Bình? Nguyễn Văn An sẽ không còn sửa được dự án này.',
      ),
    ).toBeVisible()
    await user.click(dialog.getByRole('button', { name: 'Hủy' }))
    expect(dialog.getByLabelText(t.recipientLabel(PORTAL.name))).toHaveValue(BINH.id)
    expect(calls.put).toEqual([])
  })

  it('xác nhận → gọi đúng API; dòng "Đã chuyển" còn nguyên sau khi tải lại số liệu', async () => {
    const user = userEvent.setup()
    const calls = mockApi()
    setup()
    const dialog = await openTransfer(user)
    await askTransfer(user, dialog)
    await user.click(dialog.getByRole('button', { name: t.confirmSubmit }))
    expect(await dialog.findByText('Đã chuyển cho Trần Bình')).toBeVisible()
    expect(calls.put).toEqual([
      { path: '/api/v1/projects/p-1/manager', body: { managerId: BINH.id } },
    ])
    await waitFor(() => {
      expect(calls.impact).toEqual([AN.id, AN.id])
    })
    expect(dialog.getByText('Đã chuyển cho Trần Bình')).toBeVisible()
    expect(dialog.getByText(PORTAL.name)).toBeVisible()
    // Dự án còn lại vẫn chuyển được.
    expect(dialog.getByLabelText(t.recipientLabel(VNPAY.name))).toBeEnabled()
  })

  it.each([
    [
      'PROJECT_MANAGER_INVALID',
      'Người nhận phải là Quản lý dự án đang hoạt động. Chọn người khác.',
    ],
    ['PROJECT_MANAGER_SAME', 'Người này đang phụ trách dự án rồi.'],
  ])('lỗi %s → hiện đúng câu tại dòng, chọn lại được', async (code, text) => {
    const user = userEvent.setup()
    mockApi({ putError: { code, status: 422 } })
    setup()
    const dialog = await openTransfer(user)
    await askTransfer(user, dialog)
    await user.click(dialog.getByRole('button', { name: t.confirmSubmit }))
    expect(await dialog.findByRole('alert')).toHaveTextContent(text)
    expect(dialog.getByLabelText(t.recipientLabel(PORTAL.name))).toBeEnabled()
  })

  it.each<Role>(['admin', 'ceo'])(
    '%s: hàng Manager đã khóa có "Chuyển dự án", hàng Member không; chưa mở hộp thì chưa gọi impact',
    async (role) => {
      const user = userEvent.setup()
      const calls = mockApi()
      setup(role)
      const locked = await openMenu(user, CUC.fullName)
      expect(locked.getByRole('menuitem', { name: 'Chuyển dự án' })).toBeVisible()
      await user.keyboard('{Escape}')
      const member = await openMenu(user, HA.fullName)
      expect(member.queryByRole('menuitem', { name: 'Chuyển dự án' })).not.toBeInTheDocument()
      expect(calls.impact).toEqual([])
    },
  )
})
