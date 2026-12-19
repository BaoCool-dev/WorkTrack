import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeCompanyReport } from '../test-data'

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
  current = renderApp('/company', 'ceo').session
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
    expect(screen.getByText(t.cards.compliance)).toBeInTheDocument()
  })

  it('không có nút thao tác ghi nào trong vùng nội dung', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport()))
    open()
    await screen.findByRole('img', { name: hoursChartName })
    const main = screen.getByRole('main')
    expect(within(main).queryAllByRole('button')).toHaveLength(0)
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
