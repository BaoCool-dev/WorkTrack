import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeCompanyReport, makeSummary } from '../test-data'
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
const hoursChartName = new RegExp(`^${t.company.hoursChart}`)

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

function mockCompany(resp: (info: { request: Request }) => Response) {
  server.use(mock.get(`${API}/api/v1/reports/company`, resp))
}

function open() {
  const r = renderApp('/company', 'ceo')
  current = r.session
  return r
}

function project(id: string, name: string, percent: number | null) {
  return {
    id,
    name,
    status: 'in_progress' as const,
    managerName: 'Trần Bình',
    endDate: null,
    summary: makeSummary({ compliance: { onTime: 1, late: 1, noDue: 0, percent } }),
  }
}

describe('Dashboard công ty — CEO chỉ xem (CF-11)', () => {
  it('hiện tổng, biểu đồ trạng thái, tuân thủ, giờ theo dự án và ghi rõ chỉ xem', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport()))
    open()
    const hours = await screen.findByRole('img', { name: hoursChartName })
    expect(hours.getAttribute('aria-label')).toContain('Cổng thông tin khách hàng')
    expect(
      screen.getByRole('img', { name: new RegExp(`^${t.company.statusTitle}`) }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: new RegExp(`^${t.complianceChart}`) }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByText(t.company.readOnly)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: t.cards.compliance })).toBeInTheDocument()
  })

  it('không có nút thao tác ghi nào trong vùng nội dung', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport()))
    open()
    await screen.findByRole('img', { name: hoursChartName })
    const main = screen.getByRole('main')
    // Nút duy nhất được phép là "?" (mở hướng dẫn, không ghi gì).
    const buttons = within(main).queryAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([messages.guide.open])
  })

  it('chưa có dự án → trạng thái rỗng', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport({ projects: [], statusCounts: {} })))
    open()
    expect(await screen.findByText(t.company.emptyTitle)).toBeInTheDocument()
  })

  it('server từ chối (403) → không có quyền', async () => {
    mockCompany(() =>
      HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'x' } }, { status: 403 }),
    )
    open()
    expect(await screen.findByText(t.forbiddenTitle)).toBeInTheDocument()
    expect(screen.getByText(t.company.forbiddenDescription)).toBeInTheDocument()
  })

  it('lỗi server → ErrorState có nút Thử lại', async () => {
    mockCompany(() =>
      HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
    )
    open()
    expect(await screen.findByText(t.loadError)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: messages.common.retry })).toBeInTheDocument()
  })
})

describe('Dashboard công ty — lọc theo khoảng ngày (GV5)', () => {
  function recordUrls() {
    const urls: URL[] = []
    mockCompany(({ request }: { request: Request }) => {
      urls.push(new URL(request.url))
      return HttpResponse.json(makeCompanyReport())
    })
    return urls
  }

  it('chọn từ/đến ngày thì gửi from và to lên server', async () => {
    const urls = recordUrls()
    open()
    await screen.findByRole('img', { name: hoursChartName })
    fireEvent.change(screen.getByLabelText(t.period.from), { target: { value: '2026-11-01' } })
    fireEvent.change(screen.getByLabelText(t.period.to), { target: { value: '2026-11-30' } })
    await waitFor(() => {
      const last = urls.at(-1)
      expect(last?.searchParams.get('from')).toBe('2026-11-01')
      expect(last?.searchParams.get('to')).toBe('2026-11-30')
    })
  })

  it('từ ngày sau đến ngày → báo lỗi dưới ô "Đến ngày", không gửi request', async () => {
    const urls = recordUrls()
    open()
    await screen.findByRole('img', { name: hoursChartName })
    fireEvent.change(screen.getByLabelText(t.period.to), { target: { value: '2026-11-01' } })
    await waitFor(() => {
      expect(urls.at(-1)?.searchParams.get('to')).toBe('2026-11-01')
    })
    const sent = urls.length
    fireEvent.change(screen.getByLabelText(t.period.from), { target: { value: '2026-11-30' } })
    expect(await screen.findByText(t.period.invalid)).toBeInTheDocument()
    expect(screen.getByLabelText(t.period.to)).toHaveAttribute('aria-invalid', 'true')
    expect(urls).toHaveLength(sent)
  })

  it('server trả PERIOD_INVALID → cùng câu lỗi dưới ô, không hiện khối lỗi chung', async () => {
    mockCompany(() =>
      HttpResponse.json({ error: { code: 'PERIOD_INVALID', message: 'x' } }, { status: 400 }),
    )
    open()
    expect(await screen.findByText(t.period.invalid)).toBeInTheDocument()
    expect(screen.queryByText(t.loadError)).not.toBeInTheDocument()
  })
})

describe('Dashboard công ty — biểu đồ dự án xếp theo tỷ lệ đúng hạn (SUS vòng 1)', () => {
  const projects = [
    project('p-a', 'Dự án A', 90),
    project('p-b', 'Dự án B', null),
    project('p-c', 'Dự án C', 40),
    project('p-d', 'Dự án D', 70),
  ]

  it('xếp tăng dần, chưa có số liệu ở cuối; mỗi hàng ghi tỷ lệ đúng hạn', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport({ projects })))
    open()
    const chart = await screen.findByRole('img', { name: hoursChartName })
    const label = chart.getAttribute('aria-label') ?? ''
    const order = ['Dự án C', 'Dự án D', 'Dự án A', 'Dự án B'].map((n) => label.indexOf(n))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(screen.getByText(t.company.sortByOnTime)).toBeInTheDocument()
    expect(within(chart).getByText(t.company.onTimeRate('40%'))).toBeInTheDocument()
    expect(within(chart).getByText(t.company.noOnTimeData)).toBeInTheDocument()
  })

  it('bấm hàng mở đúng dự án; Enter trên hàng đang sáng cũng mở', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport({ projects })))
    const { router } = open()
    const chart = await screen.findByRole('img', { name: hoursChartName })
    fireEvent.click(within(chart).getByText('Dự án D'))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/projects/p-d')
    })

    await router.navigate('/company')
    const again = await screen.findByRole('img', { name: hoursChartName })
    fireEvent.focus(again) // hàng đầu tiên (Dự án C) sáng lên
    fireEvent.keyDown(again, { key: 'Enter' })
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/projects/p-c')
    })
  })

  it('CEO bấm dự án thì vào thẳng Kanban (L10)', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport({ projects })))
    const { router } = open()
    const chart = await screen.findByRole('img', { name: hoursChartName })
    fireEvent.click(within(chart).getByText('Dự án D'))
    await waitFor(() => {
      expect(router.state.location.search).toBe('?tab=board')
    })
  })

  it('dự án đã hủy xuống cuối và có nhãn trạng thái, không đứng đầu (L9)', async () => {
    const cancelled = { ...project('p-x', 'Dự án X', 0), status: 'cancelled' as const }
    mockCompany(() => HttpResponse.json(makeCompanyReport({ projects: [cancelled, ...projects] })))
    open()
    const chart = await screen.findByRole('img', { name: hoursChartName })
    const label = chart.getAttribute('aria-label') ?? ''
    expect(label.indexOf('Dự án X')).toBeGreaterThan(label.indexOf('Dự án B'))
    expect(label).toContain(`Dự án X (${messages.projects.status.cancelled})`)
    expect(within(chart).getByText(messages.projects.status.cancelled)).toBeInTheDocument()
  })

  it('0% vì việc xong không đặt hạn: chú thích ngay cạnh số; 0% vì trễ thì không (L9)', async () => {
    const noDue = {
      ...project('p-n', 'Dự án N', 0),
      summary: makeSummary({ compliance: { onTime: 0, late: 0, noDue: 3, percent: 0 } }),
    }
    const late = {
      ...project('p-l', 'Dự án L', 0),
      summary: makeSummary({ compliance: { onTime: 0, late: 2, noDue: 1, percent: 0 } }),
    }
    mockCompany(() => HttpResponse.json(makeCompanyReport({ projects: [noDue, late] })))
    open()
    const chart = await screen.findByRole('img', { name: hoursChartName })
    expect(within(chart).getAllByText(/việc xong đều không đặt hạn/)).toHaveLength(1)
    expect(within(chart).getByText('Đúng hạn 0% (việc xong đều không đặt hạn)')).toBeInTheDocument()
  })

  it('thẻ Giờ ghi hệ số 1 Story Point = X giờ kèm dòng giải thích thấy ngay', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport()))
    open()
    const rate = await screen.findByText(t.cards.spRate('4'))
    expect(rate).not.toHaveAttribute('title')
    expect(screen.getByText(t.cards.spRateHint)).toBeVisible()
  })
})

describe('Hướng dẫn Dashboard công ty (SUS vòng 1)', () => {
  const g = t.company.guide

  it('không tự hiện; bấm "?" thì mở, bấm lại thì đóng', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport()))
    open()
    await screen.findByRole('img', { name: hoursChartName })
    expect(screen.queryByRole('region', { name: g.title })).not.toBeInTheDocument()
    const user = userEvent.setup()
    const toggle = screen.getByRole('button', { name: messages.guide.open })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    const panel = screen.getByRole('region', { name: g.title })
    for (const step of g.steps) expect(within(panel).getByText(step)).toBeInTheDocument()
    await user.click(toggle)
    expect(screen.queryByRole('region', { name: g.title })).not.toBeInTheDocument()
  })

  it('"Xem từng bước" tô biểu đồ dự án, hệ số Story Point và mục Báo cáo hiệu suất', async () => {
    driverMock.mockClear()
    mockCompany(() => HttpResponse.json(makeCompanyReport()))
    const r = open()
    await screen.findByText(t.cards.spRate('4'))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: messages.guide.open }))
    await user.click(screen.getByRole('button', { name: messages.guide.showOnScreen }))
    await waitFor(() => {
      expect(driverMock).toHaveBeenCalledOnce()
    })
    expect(tourTargets()).toEqual([
      '[data-tour="project-chart"]',
      '[data-tour="sp-rate"]',
      '[data-tour="nav:/reports"]',
    ])
    expect(screen.queryByRole('region', { name: g.title })).not.toBeInTheDocument()
    // Rời trang → tour bị destroy.
    const tour = driverMock.mock.results.at(-1)?.value as { destroy: () => void }
    r.unmount()
    expect(tour.destroy).toHaveBeenCalled()
  })
})
