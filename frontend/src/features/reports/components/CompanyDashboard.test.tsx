import { screen, within } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeCompanyReport } from '../test-data'

const t = messages.reports

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

function mockCompany(resp: () => Response) {
  server.use(mock.get(`${API}/api/v1/reports/company`, resp))
}

function open() {
  current = renderApp('/company', 'ceo').session
}

describe('Dashboard công ty — CEO chỉ xem (CF-11)', () => {
  it('hiện tổng, trạng thái dự án, bảng dự án và ghi rõ chỉ xem', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport()))
    open()
    const table = await screen.findByRole('table', { name: t.company.projectsTable })
    expect(within(table).getByText('Cổng thông tin khách hàng')).toBeInTheDocument()
    expect(within(table).getByText('Trần Bình')).toBeInTheDocument()
    expect(screen.getByText(t.company.readOnly)).toBeInTheDocument()
    expect(screen.getByText(t.cards.compliance)).toBeInTheDocument()
  })

  it('không có nút thao tác ghi nào trong vùng nội dung', async () => {
    mockCompany(() => HttpResponse.json(makeCompanyReport()))
    open()
    await screen.findByRole('table', { name: t.company.projectsTable })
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
