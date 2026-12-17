import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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

function mockReport(resp: (info: { request: Request }) => Response) {
  server.use(mock.get(`${API}/api/v1/projects/p-1/reports`, resp))
}

function open() {
  current = renderApp('/reports', 'manager').session
}

describe('Báo cáo dự án (CF-10)', () => {
  it('một dự án thì chọn sẵn và hiện thẻ tổng, hai biểu đồ, bảng theo người; không còn bảng từng việc', async () => {
    mockProjects()
    mockReport(() => HttpResponse.json(makeProjectReport()))
    open()
    const people = await screen.findByRole('table', { name: t.assigneesTable })
    expect(within(people).getByText('Đỗ Thu Hà')).toBeInTheDocument()
    expect(within(people).getByText(t.unassigned)).toBeInTheDocument()
    expect(screen.getAllByRole('table')).toHaveLength(1)
    expect(screen.queryByText('Trang đăng nhập')).not.toBeInTheDocument()
    expect(screen.getByText(t.cards.compliance)).toBeInTheDocument()
    const hours = screen.getByRole('img', { name: new RegExp(`^${t.hoursChart}`) })
    expect(hours.getAttribute('aria-label')).toContain('Đỗ Thu Hà')
    const donut = screen.getByRole('img', { name: new RegExp(`^${t.complianceChart}`) })
    expect(donut.getAttribute('aria-label')).toContain(t.deadline.on_time)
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

describe('Báo cáo dự án — cột hạn gốc và SP ghi nhận (GV7/GV8)', () => {
  it('bảng theo người có SP được ghi nhận, tỷ lệ đúng hạn gốc và số lần gia hạn', async () => {
    mockProjects()
    mockReport(() => HttpResponse.json(makeProjectReport()))
    open()
    const people = await screen.findByRole('table', { name: t.assigneesTable })
    for (const name of [t.col.creditedStoryPoints, t.col.originalCompliance, t.col.extensions]) {
      expect(within(people).getByRole('columnheader', { name })).toBeInTheDocument()
    }
    const row = within(people).getByRole('row', { name: /Đỗ Thu Hà/ })
    expect(within(row).getByText('6,5')).toBeInTheDocument()
    expect(within(row).getByText('3')).toBeInTheDocument()
  })
})

describe('Báo cáo dự án — lọc theo khoảng ngày (GV5)', () => {
  it('chọn từ/đến ngày thì gửi from và to lên server', async () => {
    mockProjects()
    const urls: URL[] = []
    mockReport(({ request }: { request: Request }) => {
      urls.push(new URL(request.url))
      return HttpResponse.json(makeProjectReport())
    })
    open()
    await screen.findByRole('table', { name: t.assigneesTable })
    fireEvent.change(screen.getByLabelText(t.period.from), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText(t.period.to), { target: { value: '2026-12-15' } })
    await waitFor(() => {
      const last = urls.at(-1)
      expect(last?.searchParams.get('from')).toBe('2026-12-01')
      expect(last?.searchParams.get('to')).toBe('2026-12-15')
    })
  })

  it('từ ngày sau đến ngày → báo lỗi dưới ô "Đến ngày", không gửi request', async () => {
    mockProjects()
    const urls: URL[] = []
    mockReport(({ request }: { request: Request }) => {
      urls.push(new URL(request.url))
      return HttpResponse.json(makeProjectReport())
    })
    open()
    await screen.findByRole('table', { name: t.assigneesTable })
    fireEvent.change(screen.getByLabelText(t.period.to), { target: { value: '2026-12-01' } })
    await waitFor(() => {
      expect(urls.at(-1)?.searchParams.get('to')).toBe('2026-12-01')
    })
    const sent = urls.length
    fireEvent.change(screen.getByLabelText(t.period.from), { target: { value: '2026-12-15' } })
    expect(await screen.findByText(t.period.invalid)).toBeInTheDocument()
    expect(screen.getByLabelText(t.period.to)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('table', { name: t.assigneesTable })).not.toBeInTheDocument()
    expect(urls).toHaveLength(sent)
  })

  it('server trả PERIOD_INVALID → cùng câu lỗi dưới ô, không hiện khối lỗi chung', async () => {
    mockProjects()
    mockReport(() =>
      HttpResponse.json({ error: { code: 'PERIOD_INVALID', message: 'x' } }, { status: 400 }),
    )
    open()
    expect(await screen.findByText(t.period.invalid)).toBeInTheDocument()
    expect(screen.getByLabelText(t.period.to)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText(t.loadError)).not.toBeInTheDocument()
  })

  it('xóa bộ lọc ngày thì bỏ from/to khỏi request', async () => {
    mockProjects()
    const urls: URL[] = []
    mockReport(({ request }: { request: Request }) => {
      urls.push(new URL(request.url))
      return HttpResponse.json(makeProjectReport())
    })
    open()
    await screen.findByRole('table', { name: t.assigneesTable })
    fireEvent.change(screen.getByLabelText(t.period.from), { target: { value: '2026-12-01' } })
    fireEvent.click(await screen.findByRole('button', { name: t.period.clear }))
    expect(screen.getByLabelText(t.period.from)).toHaveValue('')
    expect(screen.queryByRole('button', { name: t.period.clear })).not.toBeInTheDocument()
    expect(urls.some((u) => u.searchParams.get('from') === '2026-12-01')).toBe(true)
    expect(urls[0]?.searchParams.has('from')).toBe(false)
  })
})
