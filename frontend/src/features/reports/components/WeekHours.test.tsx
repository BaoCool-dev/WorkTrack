import { screen, waitFor } from '@testing-library/react'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'

const t = messages.reports.week

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

describe('Giờ của tôi tuần này ở sidebar (CF-10)', () => {
  it.each<Role>(['manager', 'member'])('%s thấy giờ đã ghi trên mục tiêu', async (role) => {
    server.use(
      mock.get(`${API}/api/v1/me/week-hours`, () =>
        HttpResponse.json({
          from: '2026-11-23',
          to: '2026-11-29',
          loggedMinutes: 1200,
          targetMinutes: 2400,
        }),
      ),
    )
    current = renderApp('/', role).session
    expect(await screen.findByText(t.label)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Đã ghi 20/ })).toBeInTheDocument()
  })

  it('số có phần lẻ không dính vào nhãn và không bị ngắt giữa chừng (L6)', async () => {
    server.use(
      mock.get(`${API}/api/v1/me/week-hours`, () =>
        HttpResponse.json({
          from: '2026-11-23',
          to: '2026-11-29',
          loggedMinutes: 1050,
          targetMinutes: 2400,
        }),
      ),
    )
    current = renderApp('/', 'member').session
    const value = await screen.findByText('17,5h/40h')
    expect(value).toHaveClass('whitespace-nowrap')
    expect(value.parentElement).toHaveClass('gap-x-2', 'flex-wrap')
  })

  it.each<Role>(['admin', 'ceo'])('%s không có widget và không gọi API', async (role) => {
    let called = false
    server.use(
      mock.get(`${API}/api/v1/me/week-hours`, () => {
        called = true
        return HttpResponse.json({})
      }),
    )
    current = renderApp('/', role).session
    await screen.findByRole('navigation', { name: messages.shell.mainNav })
    await waitFor(() => {
      expect(screen.queryByText(t.label)).not.toBeInTheDocument()
    })
    expect(called).toBe(false)
  })
})
