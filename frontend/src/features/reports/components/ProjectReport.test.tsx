import { screen, within } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { Session } from '@/features/auth'
import { makeProject } from '@/features/projects/test-data'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeProjectReport } from '../test-data'

const t = messages.reports

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

function mockProjects(count = 1) {
  const items = Array.from({ length: count }, (_, i) =>
    makeProject({ id: `p-${String(i + 1)}`, name: `Dự án ${String(i + 1)}` }),
  )
  server.use(
    mock.get(`${API}/api/v1/projects`, () =>
      HttpResponse.json({ items, page: 1, pageSize: 100, total: items.length }),
    ),
  )
}

function mockReport(resp: () => Response) {
  server.use(mock.get(`${API}/api/v1/projects/p-1/reports`, resp))
}

function open() {
  current = renderApp('/reports', 'manager').session
}

describe('Báo cáo dự án (CF-10)', () => {
  it('một dự án thì chọn sẵn và hiện thẻ tổng, bảng theo người, bảng từng việc', async () => {
    mockProjects()
    mockReport(() => HttpResponse.json(makeProjectReport()))
    open()
    const people = await screen.findByRole('table', { name: t.assigneesTable })
    expect(within(people).getByText('Đỗ Thu Hà')).toBeInTheDocument()
    expect(within(people).getByText(t.unassigned)).toBeInTheDocument()
    const tasks = screen.getByRole('table', { name: t.tasksTable })
    expect(within(tasks).getByText('Trang đăng nhập')).toBeInTheDocument()
    expect(within(tasks).getByText(t.overdueBadge)).toBeInTheDocument()
    expect(within(tasks).getByText(t.rejectedBadge)).toBeInTheDocument()
    expect(screen.getByText(t.cards.compliance)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: new RegExp(`^${t.hoursChart}`) })).toBeInTheDocument()
  })

  it('nhiều dự án thì yêu cầu chọn dự án', async () => {
    mockProjects(2)
    open()
    expect(await screen.findByText(t.pickProject)).toBeInTheDocument()
  })

  it('không có dự án → trạng thái rỗng', async () => {
    mockProjects(0)
    open()
    expect(await screen.findByText(t.noProjectsTitle)).toBeInTheDocument()
  })

  it('dự án chưa có công việc → trạng thái rỗng', async () => {
    mockProjects()
    mockReport(() => HttpResponse.json({ ...makeProjectReport(), assignees: [], tasks: [] }))
    open()
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument()
  })

  it('server từ chối (403) → thông báo không có quyền, không nút Thử lại', async () => {
    mockProjects()
    mockReport(() =>
      HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'x' } }, { status: 403 }),
    )
    open()
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: messages.common.retry })).not.toBeInTheDocument()
  })

  it('lỗi server → ErrorState có nút Thử lại', async () => {
    mockProjects()
    mockReport(() =>
      HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
    )
    open()
    expect(await screen.findByText(t.loadError)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: messages.common.retry })).toBeInTheDocument()
  })
})
