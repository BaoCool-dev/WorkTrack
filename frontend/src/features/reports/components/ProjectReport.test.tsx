import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { Session } from '@/features/auth'
import { makeProject, makeSprint } from '@/features/projects/test-data'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeProjectReport } from '../test-data'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

// "Xem từng bước": giả lập driver.js, chỉ ghi lại các bước được truyền vào.
const driverMock = vi.hoisted(() =>
  vi.fn(() => ({ drive: vi.fn(), destroy: vi.fn(), isActive: () => true })),
)
vi.mock('driver.js', () => ({ driver: driverMock }))
vi.mock('driver.js/dist/driver.css', () => ({}))
const tourTargets = () =>
  (
    driverMock.mock.calls.at(-1) as unknown as [{ steps: { element: string }[] }] | undefined
  )?.[0].steps.map((s) => s.element) ?? []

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
    expect(screen.getByRole('heading', { name: t.cards.compliance })).toBeInTheDocument()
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

describe('Báo cáo theo chu kỳ (CF13)', () => {
  const ACTIVE = makeSprint({ id: 's-1', name: 'Chu kỳ 1', status: 'active' })
  const CLOSED = makeSprint({
    id: 's-0',
    name: 'Chu kỳ 0',
    status: 'closed',
    startDate: '2026-11-17',
    endDate: '2026-11-30',
  })

  // MSW dùng chung cả file: request còn treo của test trước có thể rơi vào handler của test này.
  // Vì vậy chỉ ghi các request báo cáo đến SAU khi test này đã đọc danh sách chu kỳ.
  let sprintsRequested = false
  beforeEach(() => {
    sprintsRequested = false
  })

  function mockSprints(items = [ACTIVE, CLOSED]) {
    server.use(
      mock.get(`${API}/api/v1/projects/p-1/sprints`, () => {
        sprintsRequested = true
        return HttpResponse.json({ items })
      }),
    )
  }

  function trackReports() {
    const urls: URL[] = []
    mockReport(({ request }) => {
      if (sprintsRequested) urls.push(new URL(request.url))
      return HttpResponse.json(makeProjectReport())
    })
    return urls
  }

  it('CF13 mặc định chọn chu kỳ đang chạy: gửi sprint_id, không gửi from/to, ẩn bộ lọc ngày', async () => {
    mockProjects()
    mockSprints()
    const urls = trackReports()
    open()
    await screen.findByRole('table', { name: t.assigneesTable })
    const select = screen.getByLabelText(t.sprint.label)
    expect(select).toHaveValue('s-1')
    // Nhãn dài có thể bị cắt trong ô: tooltip giữ đủ "tên · ngày · trạng thái".
    expect(select).toHaveAttribute(
      'title',
      t.sprint.option('Chu kỳ 1', '01/12 – 14/12/2026', messages.projects.sprints.status.active),
    )
    expect(screen.getByText(t.sprint.hint('01/12 – 14/12/2026'))).toBeInTheDocument()
    expect(screen.queryByLabelText(t.period.from)).not.toBeInTheDocument()
    // Không gọi bản "Toàn dự án" trước rồi mới đổi sang chu kỳ.
    expect(urls).toHaveLength(1)
    expect(urls[0]?.searchParams.get('sprint_id')).toBe('s-1')
    expect(urls[0]?.searchParams.has('from')).toBe(false)
    expect(urls[0]?.searchParams.has('to')).toBe(false)
  })

  it('CF13 ô chu kỳ: tên dài chỉ cắt phần tên, ngày và trạng thái không bị cắt', async () => {
    mockProjects()
    const long = 'Chu kỳ hoàn thiện thanh toán trả góp cho khách hàng doanh nghiệp'
    mockSprints([{ ...ACTIVE, name: long }])
    trackReports()
    open()
    await screen.findByRole('table', { name: t.assigneesTable })
    const field = screen.getByLabelText(t.sprint.label).parentElement
    if (!field) throw new Error('không thấy khung ô chọn')
    // option cũng chứa tên → chỉ tìm trong lớp hiển thị (span).
    expect(within(field).getByText(long, { selector: 'span' })).toHaveClass('truncate')
    const tail = `· 01/12 – 14/12/2026 · ${messages.projects.sprints.status.active}`
    expect(within(field).getByText(tail, { selector: 'span' })).toHaveClass('shrink-0')
  })

  it('CF13 chọn "Toàn dự án" thì bỏ sprint_id và hiện lại bộ lọc ngày; chọn chu kỳ đã kết thúc gửi đúng id', async () => {
    mockProjects()
    mockSprints()
    const urls = trackReports()
    open()
    await screen.findByRole('table', { name: t.assigneesTable })
    fireEvent.change(screen.getByLabelText(t.sprint.label), { target: { value: '' } })
    await waitFor(() => {
      expect(urls.at(-1)?.searchParams.has('sprint_id')).toBe(false)
    })
    expect(screen.getByLabelText(t.period.from)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(t.sprint.label), { target: { value: 's-0' } })
    await waitFor(() => {
      expect(urls.at(-1)?.searchParams.get('sprint_id')).toBe('s-0')
    })
  })

  it('CF13 không có chu kỳ đang chạy thì mặc định "Toàn dự án"', async () => {
    mockProjects()
    mockSprints([CLOSED])
    const urls = trackReports()
    open()
    await screen.findByRole('table', { name: t.assigneesTable })
    expect(screen.getByLabelText(t.sprint.label)).toHaveValue('')
    expect(urls[0]?.searchParams.has('sprint_id')).toBe(false)
  })

  it('CF13 dự án chưa có chu kỳ thì không hiện ô chọn chu kỳ', async () => {
    mockProjects()
    mockSprints([])
    trackReports()
    open()
    await screen.findByRole('table', { name: t.assigneesTable })
    expect(screen.queryByLabelText(t.sprint.label)).not.toBeInTheDocument()
    expect(screen.getByLabelText(t.period.from)).toBeInTheDocument()
  })
})

describe('CEO xem Báo cáo hiệu suất (chỉ xem)', () => {
  it('CEO chọn được mọi dự án, thấy bảng theo người và không có nút ghi', async () => {
    mockProjects(2)
    server.use(
      mock.get(`${API}/api/v1/projects/p-2/reports`, () => HttpResponse.json(makeProjectReport())),
    )
    current = renderApp('/reports', 'ceo').session
    const select = await screen.findByLabelText(t.projectSelect)
    expect(within(select).getByRole('option', { name: 'Dự án 1' })).toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'p-2' } })
    const people = await screen.findByRole('table', { name: t.assigneesTable })
    expect(within(people).getByText('Đỗ Thu Hà')).toBeInTheDocument()
    const main = screen.getByRole('main')
    expect(
      within(main).queryByRole('button', { name: /Tạo|Sửa|Xóa|Lưu|Nghiệm thu|Log/ }),
    ).not.toBeInTheDocument()
  })
})

describe('Hướng dẫn Báo cáo hiệu suất (SUS vòng 1)', () => {
  it.each(['manager', 'ceo'] as const)(
    '%s: không tự hiện; "?" mở panel; "Xem từng bước" tô bộ lọc, thẻ đúng hạn, bảng và cột Mức giờ',
    async (role) => {
      driverMock.mockClear()
      mockProjects()
      mockReport(() => HttpResponse.json(makeProjectReport()))
      current = renderApp('/reports', role).session
      await screen.findByRole('table', { name: t.assigneesTable })
      expect(screen.queryByRole('region', { name: t.guide.title })).not.toBeInTheDocument()
      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: messages.guide.open }))
      const panel = screen.getByRole('region', { name: t.guide.title })
      for (const step of t.guide.steps) expect(within(panel).getByText(step)).toBeInTheDocument()
      await user.click(within(panel).getByRole('button', { name: messages.guide.showOnScreen }))
      await waitFor(() => {
        expect(driverMock).toHaveBeenCalledOnce()
      })
      expect(tourTargets()).toEqual([
        '[data-tour="report-filters"]',
        '[data-tour="compliance-card"]',
        '[data-tour="assignee-table"]',
        '[data-tour="hours-level-col"]',
      ])
    },
  )
})
