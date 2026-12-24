import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { AppProviders } from '@/app/providers'
import { routes } from '@/app/routes'
import type { Session } from '@/features/auth'
import { makeComment, makeReview, makeTask, page } from '@/features/tasks/test-data'
import { messages } from '@/shared/lib/messages'
import { makeSession } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { AppNotification } from '../model/types'

// CF-07 — chuông thông báo ở Topbar.
const n = messages.notifications
const BASE = `${API}/api/v1/me/notifications`

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

function makeNotification(over: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'n-1',
    type: 'task_assigned',
    task: { id: 't-1', name: 'Thiết kế API đăng nhập' },
    project: { id: 'p-1', name: 'Cổng thông tin khách hàng' },
    actor: { id: 'u-manager', name: 'Trần Bình' },
    message: '',
    read: false,
    createdAt: '2026-11-27T02:00:00Z',
    ...over,
  }
}

function mockBell(count: number, items: AppNotification[]) {
  server.use(
    mock.get(`${API}/api/v1/me/tasks`, () => HttpResponse.json(page([]))),
    mock.get(`${API}/api/v1/me/wip`, () => HttpResponse.json({ count: 0 })),
    mock.get(`${BASE}/unread-count`, () => HttpResponse.json({ count })),
    mock.get(BASE, () => HttpResponse.json(page(items))),
  )
}

function mockTask() {
  const task = makeTask({
    id: 't-1',
    title: 'Thiết kế API đăng nhập',
    description: 'Mô tả của việc t-1',
  })
  server.use(
    mock.get(`${API}/api/v1/tasks/t-1`, () => HttpResponse.json(task)),
    mock.get(`${API}/api/v1/tasks/t-1/subtasks`, () => HttpResponse.json({ items: [] })),
    mock.get(`${API}/api/v1/tasks/t-1/comments`, () => HttpResponse.json(page([]))),
  )
}

async function openBell(label: string, role: 'member' | 'manager' = 'member') {
  const r = renderApp('/my-tasks', role)
  current = r.session
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: label }))
  const panel = await screen.findByRole('region', { name: n.title })
  return { user, panel }
}

describe('Chuông thông báo (CF-07)', () => {
  it('nhãn chuông nói số chưa đọc', async () => {
    mockBell(2, [])
    const r = renderApp('/my-tasks', 'member')
    current = r.session
    expect(await screen.findByRole('button', { name: n.bellUnread('2') })).toBeInTheDocument()
  })

  it('không có chưa đọc thì nhãn chỉ là "Thông báo"', async () => {
    mockBell(0, [])
    const r = renderApp('/my-tasks', 'member')
    current = r.session
    expect(await screen.findByRole('button', { name: n.bell })).toBeInTheDocument()
  })

  it('mỗi loại đúng 2 dòng: tên việc, rồi nội dung ngắn · thời gian; không lộ dự án, lý do, trích đoạn', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T05:00:00Z') })
    const long = 'Tích hợp cổng thanh toán VNPay cho đơn hàng trả góp của khách doanh nghiệp'
    mockBell(2, [
      makeNotification({ createdAt: '2026-12-24T04:55:00Z' }),
      makeNotification({
        id: 'n-2',
        type: 'review_rejected',
        message: 'Thiếu test refresh token',
        task: { id: 't-2', name: long },
        createdAt: '2026-12-22T04:00:00Z',
      }),
      makeNotification({
        id: 'n-3',
        type: 'task_commented',
        message: 'Nhớ thêm rate limit',
        read: true,
        createdAt: '2026-12-01T18:30:00Z',
      }),
    ])
    const { panel } = await openBell(n.bellUnread('2'))
    const items = await within(panel).findAllByRole('listitem')
    expect(items.map((x) => x.textContent)).toEqual([
      'Thiết kế API đăng nhậpĐược giao cho bạn · 5 phút trước',
      `${long}Bị từ chối nghiệm thu · 2 ngày trước`,
      // 18:30 UTC ngày 01/12 là 01:30 ngày 02/12 ở Việt Nam.
      'Thiết kế API đăng nhậpTrần Bình đã bình luận · 02/12/2026',
    ])
    expect(within(panel).getByTitle(long)).toHaveClass('truncate')
    expect(within(panel).getByText('02/12/2026')).toHaveAttribute('title', '02/12/2026 01:30')
    // Chưa đọc: nền nhạt và chấm; nhãn đọc màn hình vẫn nói đủ ai, làm gì, việc nào, đã đọc chưa.
    expect(within(panel).getAllByTestId('unread-dot')).toHaveLength(2)
    expect(
      within(panel).getByRole('button', {
        name: n.openUnread(n.text.review_rejected('Trần Bình', long)),
      }),
    ).toHaveClass('bg-accent-subtle')
    expect(
      within(panel).getByRole('button', {
        name: n.openTask(n.text.task_commented('Trần Bình', 'Thiết kế API đăng nhập')),
      }),
    ).not.toHaveClass('bg-accent-subtle')
  })

  it('việc được duyệt: dòng "Đã được nghiệm thu", biểu tượng khác bị từ chối, bấm vào mở chi tiết (T2, CF-09)', async () => {
    mockBell(1, [
      makeNotification({ type: 'review_approved' }),
      makeNotification({ id: 'n-2', type: 'review_rejected', read: true }),
    ])
    mockTask()
    server.use(mock.post(`${BASE}/:id/read`, () => new HttpResponse(null, { status: 204 })))
    const { user, panel } = await openBell(n.bellUnread('1'))
    const [approved, rejected] = await within(panel).findAllByRole('listitem')
    expect(approved).toHaveTextContent('Đã được nghiệm thu · ')
    const icon = (el?: HTMLElement) => el?.querySelector('svg')?.innerHTML
    expect(icon(approved)).toBeTruthy()
    expect(icon(approved)).not.toBe(icon(rejected))
    await user.click(
      within(panel).getByRole('button', {
        name: n.openUnread('Trần Bình đã nghiệm thu công việc Thiết kế API đăng nhập'),
      }),
    )
    expect(await screen.findByText('Mô tả của việc t-1')).toBeInTheDocument()
  })

  it('loại thông báo lạ: hiện câu chung, các dòng khác và việc bấm mở vẫn chạy (T2)', async () => {
    mockBell(0, [
      makeNotification({ type: 'loai_moi_sau_nay', read: true }),
      makeNotification({ id: 'n-2', read: true, task: { id: 't-2', name: 'Việc khác' } }),
    ])
    mockTask()
    const { user, panel } = await openBell(n.bell)
    const items = await within(panel).findAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Có cập nhật mới · ')
    expect(items[1]).toHaveTextContent('Được giao cho bạn · ')
    await user.click(
      within(panel).getByRole('button', {
        name: n.openTask('Có cập nhật mới ở công việc Thiết kế API đăng nhập'),
      }),
    )
    expect(await screen.findByText('Mô tả của việc t-1')).toBeInTheDocument()
  })

  it('bấm thông báo bình luận: chi tiết công việc hiện bình luận đó', async () => {
    mockBell(0, [makeNotification({ type: 'task_commented', message: 'Nhớ thêm…', read: true })])
    mockTask()
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1/comments`, () =>
        HttpResponse.json(page([makeComment({ body: 'Nhớ thêm rate limit cho đăng nhập.' })])),
      ),
    )
    const { user, panel } = await openBell(n.bell)
    await user.click(await within(panel).findByRole('button', { name: /đã bình luận trong/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    expect(await within(dialog).findByText('Nhớ thêm rate limit cho đăng nhập.')).toBeVisible()
  })

  it('việc có nhiều trang bình luận: bấm thông báo bình luận thì mở trang cuối, nơi có bình luận mới', async () => {
    mockBell(0, [makeNotification({ type: 'task_commented', read: true })])
    mockTask()
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1/comments`, ({ request }) => {
        const p = Number(new URL(request.url).searchParams.get('page') ?? '1')
        const body = p === 2 ? 'Bình luận thứ 26' : 'Bình luận đầu tiên'
        return HttpResponse.json({
          items: [makeComment({ id: `cm-${String(p)}`, body })],
          page: p,
          pageSize: 20,
          total: 26,
        })
      }),
    )
    const { user, panel } = await openBell(n.bell)
    await user.click(await within(panel).findByRole('button', { name: /đã bình luận trong/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    expect(await within(dialog).findByText('Bình luận thứ 26')).toBeInTheDocument()
    expect(within(dialog).queryByText('Bình luận đầu tiên')).not.toBeInTheDocument()
  })

  it('bấm thông báo chưa đọc: đánh dấu đã đọc, mở đúng công việc, số chưa đọc giảm', async () => {
    let unread = 1
    mockBell(1, [makeNotification()])
    mockTask()
    let marked = ''
    server.use(
      mock.get(`${BASE}/unread-count`, () => HttpResponse.json({ count: unread })),
      mock.post(`${BASE}/:id/read`, ({ params }) => {
        marked = String(params.id)
        unread = 0
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, panel } = await openBell(n.bellUnread('1'))
    await user.click(
      await within(panel).findByRole('button', {
        name: n.openUnread(n.text.task_assigned('Trần Bình', 'Thiết kế API đăng nhập')),
      }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    expect(await within(dialog).findByText('Mô tả của việc t-1')).toBeInTheDocument()
    expect(marked).toBe('n-1')
    // Sau khi đánh dấu, chuông hỏi lại số chưa đọc ngay, không chờ chu kỳ 30 giây.
    expect(await screen.findByRole('button', { name: n.bell })).toBeInTheDocument()
  })

  it('bấm thông báo đã đọc vẫn mở công việc, không gọi đánh dấu; Esc đóng và focus về chuông', async () => {
    mockBell(0, [makeNotification({ read: true })])
    mockTask()
    let called = false
    server.use(
      mock.post(`${BASE}/:id/read`, () => {
        called = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, panel } = await openBell(n.bell)
    await user.click(
      await within(panel).findByRole('button', {
        name: n.openTask(n.text.task_assigned('Trần Bình', 'Thiết kế API đăng nhập')),
      }),
    )
    await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    expect(screen.queryByRole('region', { name: n.title })).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: n.bell })).toHaveFocus()
    expect(called).toBe(false)
  })

  it('vừa xem việc rồi bấm thông báo bị trả lại: chi tiết hiện cột mới và lý do từ chối (CF-09)', async () => {
    const before = makeTask({
      id: 't-1',
      column: { id: 'c-3', name: 'Chờ nghiệm thu', statusGroup: 'in_progress' },
      version: 2,
    })
    const after = makeTask({
      id: 't-1',
      column: { id: 'c-2', name: 'Đang làm', statusGroup: 'in_progress' },
      version: 3,
    })
    let rejected = false
    mockBell(1, [makeNotification({ type: 'review_rejected', message: 'Thiếu test.' })])
    mockTask()
    server.use(
      mock.post(`${API}/api/v1/auth/refresh`, () => HttpResponse.json(makeSession('member'))),
      mock.get(`${API}/api/v1/me/tasks`, () => HttpResponse.json(page([before]))),
      mock.get(`${API}/api/v1/tasks/t-1`, () => HttpResponse.json(rejected ? after : before)),
      mock.get(`${API}/api/v1/tasks/t-1/reviews`, () =>
        HttpResponse.json({ items: rejected ? [makeReview({ reason: 'Thiếu test.' })] : [] }),
      ),
      mock.post(`${BASE}/:id/read`, () => new HttpResponse(null, { status: 204 })),
    )
    // Dùng AppProviders thật: renderApp có staleTime 0 nên luôn tải lại, không thấy được lỗi cache 30 giây.
    const router = createMemoryRouter(routes, { initialEntries: ['/my-tasks'] })
    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )
    const user = userEvent.setup()
    const openDialog = () => screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })

    await user.click(
      await screen.findByRole('button', {
        name: messages.tasks.list.open('Thiết kế API đăng nhập'),
      }),
    )
    const first = await openDialog()
    expect(await within(first).findByText('Chờ nghiệm thu')).toBeInTheDocument()
    expect(await within(first).findByText(messages.tasks.review.historyEmpty)).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    rejected = true
    await user.click(screen.getByRole('button', { name: n.bellUnread('1') }))
    await user.click(await screen.findByRole('button', { name: /đã từ chối nghiệm thu/ }))
    const second = await openDialog()
    expect(await within(second).findByText('Đang làm')).toBeInTheDocument()
    expect(within(second).queryByText('Chờ nghiệm thu')).not.toBeInTheDocument()
    expect(await within(second).findByText('Thiếu test.')).toBeInTheDocument()
  })

  it('công việc không còn xem được (bị gỡ khỏi dự án) thì báo không tìm thấy', async () => {
    mockBell(0, [makeNotification({ read: true })])
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1`, () =>
        HttpResponse.json({ error: { code: 'TASK_NOT_FOUND', message: 'x' } }, { status: 404 }),
      ),
    )
    const { user, panel } = await openBell(n.bell)
    await user.click(await within(panel).findByRole('button', { name: /Thiết kế API đăng nhập/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    expect(await within(dialog).findByText(messages.tasks.detail.notFoundTitle)).toBeInTheDocument()
  })

  it('403 (không còn là thành viên dự án) cũng báo không tìm thấy, không có nút Thử lại vô ích', async () => {
    mockBell(0, [makeNotification({ read: true })])
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1`, () =>
        HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'x' } }, { status: 403 }),
      ),
    )
    const { user, panel } = await openBell(n.bell)
    await user.click(await within(panel).findByRole('button', { name: /Thiết kế API đăng nhập/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    expect(await within(dialog).findByText(messages.tasks.detail.notFoundTitle)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: messages.common.retry })).toBeNull()
  })

  it('Manager: tải dự án lỗi thì báo lỗi có Thử lại, không mở chi tiết ở chế độ chỉ xem', async () => {
    mockBell(0, [makeNotification({ read: true })])
    mockTask()
    server.use(
      mock.get(`${API}/api/v1/projects/:id`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    const { user, panel } = await openBell(n.bell, 'manager')
    await user.click(await within(panel).findByRole('button', { name: /Thiết kế API đăng nhập/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    expect(
      await within(dialog).findByRole(
        'button',
        { name: messages.common.retry },
        { timeout: 15000 },
      ),
    ).toBeInTheDocument()
    expect(within(dialog).queryByText('Mô tả của việc t-1')).toBeNull()
  }, 20000)

  it('đánh dấu đọc hết báo toast', async () => {
    mockBell(1, [makeNotification()])
    let called = false
    server.use(
      mock.post(`${BASE}/read-all`, () => {
        called = true
        return HttpResponse.json({ count: 1 })
      }),
    )
    const { user, panel } = await openBell(n.bellUnread('1'))
    await user.click(await within(panel).findByRole('button', { name: n.markAll }))
    expect(await screen.findByText(n.markedAll)).toBeInTheDocument()
    expect(called).toBe(true)
  })

  it('tên việc và tên người chứa HTML hiển thị nguyên văn, không thành thẻ (đoán lỗi XSS)', async () => {
    const xss = '<img src=x onerror="alert(1)">'
    mockBell(1, [
      makeNotification({
        type: 'task_commented',
        actor: { id: 'u-x', name: '<b>Bình</b>' },
        task: { id: 't-1', name: '<script>alert(1)</script>' },
        message: xss,
      }),
    ])
    const { panel } = await openBell(n.bellUnread('1'))
    const [item] = await within(panel).findAllByRole('listitem')
    expect(item).toHaveTextContent('<script>alert(1)</script>')
    expect(item).toHaveTextContent('<b>Bình</b> đã bình luận')
    expect(item).not.toHaveTextContent(xss)
    expect(panel.querySelector('img, script, b')).toBeNull()
  })

  it('trạng thái rỗng', async () => {
    mockBell(0, [])
    const { panel } = await openBell(n.bell)
    expect(await within(panel).findByText(n.emptyTitle)).toBeInTheDocument()
  })

  it('lỗi tải danh sách hiện ErrorState', async () => {
    mockBell(0, [])
    server.use(
      mock.get(BASE, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    const { panel } = await openBell(n.bell)
    expect(await within(panel).findByText(n.loadError)).toBeInTheDocument()
  })

  it('Escape đóng bảng thông báo', async () => {
    mockBell(0, [])
    const { user } = await openBell(n.bell)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: n.title })).not.toBeInTheDocument()
  })
})
