import { screen, within } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'

import type { Session } from '@/features/auth'
import { makeProject } from '@/features/projects/test-data'
import { makeCompanyReport } from '@/features/reports/test-data'
import { makeTask } from '@/features/tasks/test-data'
import { messages } from '@/shared/lib/messages'
import { makeSession } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'

const t = messages.home
const page = <T,>(items: T[], total = items.length) => ({ items, page: 1, pageSize: 5, total })

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

function myTasks() {
  server.use(
    mock.get(`${API}/api/v1/me/tasks`, ({ request }) => {
      const group = new URL(request.url).searchParams.get('statusGroup')
      if (group === 'in_progress') {
        return HttpResponse.json(
          page([
            makeTask({ id: 't-1', title: 'Viết API đăng nhập', dueDate: '2020-01-01' }),
            makeTask({ id: 't-2', title: 'Vẽ màn hồ sơ', dueDate: '2999-12-31' }),
          ]),
        )
      }
      return HttpResponse.json(page([], group === 'todo' ? 4 : 7))
    }),
  )
}

describe('Trang của tôi (S03)', () => {
  it('Member: số việc theo nhóm, giờ tuần, danh sách việc đang làm có đánh dấu quá hạn', async () => {
    myTasks()
    current = renderApp('/', 'member').session
    const doingPanel = (await screen.findByRole('heading', { name: t.doingTitle })).closest(
      'section',
    )
    if (!doingPanel) throw new Error('không thấy khối việc đang làm')
    expect(await within(doingPanel).findByText('Viết API đăng nhập')).toBeInTheDocument()
    expect(within(doingPanel).getByText(t.overdue)).toBeInTheDocument()
    expect(within(doingPanel).getByText('Vẽ màn hồ sơ')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: new RegExp(`^${t.todo}\\s*4`) })).toBeInTheDocument()
    expect(screen.getByText(t.weekHours)).toBeInTheDocument()
    // Member không thấy khối của CEO/Admin.
    expect(screen.queryByText(t.company)).not.toBeInTheDocument()
    expect(screen.queryByText(t.pendingAccounts)).not.toBeInTheDocument()
  })

  it('CEO: tổng quan công ty, nhân sự chờ kích hoạt, danh sách dự án; không có khối việc cá nhân', async () => {
    server.use(
      mock.get(`${API}/api/v1/reports/company`, () => HttpResponse.json(makeCompanyReport())),
      mock.get(`${API}/api/v1/users`, ({ request }) => {
        const pending = new URL(request.url).searchParams.get('status') === 'pending'
        return HttpResponse.json(page([], pending ? 2 : 12))
      }),
      mock.get(`${API}/api/v1/projects`, () => HttpResponse.json(page([makeProject()]))),
    )
    current = renderApp('/', 'ceo').session
    expect(
      await screen.findByRole('link', { name: new RegExp(`^${t.compliance}\\s*50%`) }),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: new RegExp(`^${t.pendingAccounts}\\s*2`) }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Cổng thông tin khách hàng')).toBeInTheDocument()
    // Ô "Việc đang làm" của CEO là số toàn công ty; khối danh sách việc cá nhân (tiêu đề h2) không có.
    expect(screen.queryByRole('heading', { name: t.doingTitle })).not.toBeInTheDocument()
  })

  it('Admin: dải chào có mẹo hôm nay, số nhân sự và lối tắt quản trị', async () => {
    current = renderApp('/', 'admin').session
    expect(await screen.findByText(`${t.tipLabel}:`, { exact: false })).toBeInTheDocument()
    const quick = screen.getByRole('region', { name: t.quickTitle })
    expect(
      within(quick).getByRole('link', { name: new RegExp(t.quick.addUser.title) }),
    ).toHaveAttribute('href', '/admin/users')
    expect(
      within(quick).getByRole('link', { name: new RegExp(t.quick.settings.title) }),
    ).toHaveAttribute('href', '/admin/settings')
    expect(screen.queryByRole('heading', { name: t.doingTitle })).not.toBeInTheDocument()
  })

  it('CEO: Bắt đầu nhanh có đủ các màn CEO vào được trong menu, kể cả Cấu hình (19/12)', async () => {
    current = renderApp('/', 'ceo').session
    const quick = await screen.findByRole('region', { name: t.quickTitle })
    const hrefs = within(quick)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual([
      '/projects',
      '/reports',
      '/company',
      '/admin/users',
      '/admin/departments',
      '/admin/job-titles',
      '/admin/skills',
      '/admin/settings',
      '/admin/labels',
      '/admin/settings/ai',
    ])
  })

  it('Member: Bắt đầu nhanh chỉ có màn Member vào được', async () => {
    current = renderApp('/', 'member').session
    const quick = await screen.findByRole('region', { name: t.quickTitle })
    const hrefs = within(quick)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/projects', '/my-tasks'])
  })

  /** a đứng trước b trong trang. */
  const before = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it.each(['member', 'manager'] as const)(
    '%s: ô số liệu, Bắt đầu nhanh, rồi mới tới Việc đang làm; việc đang làm chỉ gọi API một lần',
    async (role) => {
      myTasks()
      let doingCalls = 0
      // Token riêng: chỉ đếm lời gọi của lần vẽ này, không lẫn request còn sót của test trước.
      const token = `tok-dem-${role}`
      server.events.on('request:start', ({ request }) => {
        const mine = request.headers.get('Authorization') === `Bearer ${token}`
        if (mine && request.url.includes('statusGroup=in_progress')) doingCalls++
      })
      current = renderApp('/', role, makeSession(role, token)).session
      const quick = await screen.findByRole('region', { name: t.quickTitle })
      const doing = screen.getByRole('heading', { name: t.doingTitle })
      expect(await screen.findByText('Viết API đăng nhập')).toBeInTheDocument()
      expect(before(screen.getByText(t.weekHours), quick)).toBe(true)
      expect(before(quick, doing)).toBe(true)
      if (role === 'manager')
        expect(before(doing, screen.getByRole('heading', { name: t.myProjects }))).toBe(true)
      expect(doingCalls).toBe(1)
      server.events.removeAllListeners()
      // Ít thẻ thì chia đều hết bề ngang.
      expect(within(quick).getByRole('list')).toHaveClass(
        role === 'member' ? 'sm:grid-cols-2' : 'sm:grid-cols-3',
      )
      expect(within(quick).getByRole('list')).not.toHaveClass('lg:grid-cols-4')
    },
  )

  it('CEO: Bắt đầu nhanh vẫn đứng trước khối dự án, lưới 4 cột', async () => {
    current = renderApp('/', 'ceo').session
    const quick = await screen.findByRole('region', { name: t.quickTitle })
    expect(before(quick, screen.getByRole('heading', { name: t.companyProjects }))).toBe(true)
    expect(within(quick).getByRole('list')).toHaveClass('lg:grid-cols-4')
  })
})
