import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'

const t = messages.tasks.settings
const PATH = '/admin/settings'

let current: Session | undefined
function setup(role: Role = 'admin') {
  const r = renderApp(PATH, role)
  current = r.session
  return r
}
afterEach(() => {
  current?.dispose()
  current = undefined
})

function mockSettings(hours = 4, runningProjectCount = 0) {
  server.use(
    mock.get(`${API}/api/v1/settings`, () =>
      HttpResponse.json({
        storyPointHours: hours,
        updatedAt: '2026-11-20T02:00:00Z',
        runningProjectCount,
      }),
    ),
  )
}

/** Ghi lại các body PUT; trả về giá trị mới. */
function mockSave() {
  const bodies: unknown[] = []
  server.use(
    mock.put(`${API}/api/v1/settings`, async ({ request }) => {
      const body = (await request.json()) as { storyPointHours: number }
      bodies.push(body)
      return HttpResponse.json({
        storyPointHours: body.storyPointHours,
        updatedAt: '2026-11-21T02:00:00Z',
        runningProjectCount: 0,
      })
    }),
  )
  return bodies
}

describe('Tab Cấu hình B1 (CF-06)', () => {
  it('mục "Cấu hình" riêng trên sidebar hiện giá trị hiện tại', async () => {
    mockSettings(4)
    setup()
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: messages.admin.sections.settings.title,
      }),
    ).toBeInTheDocument()
    expect(await screen.findByLabelText(t.hours)).toHaveValue(4)
    expect(screen.getByText(t.updatedAt('20/11/2026'))).toBeInTheDocument()
  })

  it('chặn giá trị ngoài 1–40 ở client, không gửi request', async () => {
    mockSettings(4)
    let called = false
    server.use(
      mock.put(`${API}/api/v1/settings`, () => {
        called = true
        return HttpResponse.json({})
      }),
    )
    setup()
    const user = userEvent.setup()
    const input = await screen.findByLabelText(t.hours)
    await user.clear(input)
    await user.type(input, '41')
    await user.click(screen.getByRole('button', { name: t.save }))
    expect(await screen.findByText(t.invalid)).toBeInTheDocument()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(called).toBe(false)
  })

  it('đổi hệ số: hỏi lại, xác nhận thì gửi PUT dạng số và hiện toast', async () => {
    mockSettings(4)
    const bodies = mockSave()
    setup()
    const user = userEvent.setup()
    const input = await screen.findByLabelText(t.hours)
    await user.clear(input)
    await user.type(input, '6')
    await user.click(screen.getByRole('button', { name: t.save }))
    const dialog = await screen.findByRole('dialog', { name: t.confirmTitle('4', '6') })
    expect(within(dialog).getByText(t.confirmHint)).toBeVisible()
    // S1 (a): số mới chỉ áp dụng cho việc đặt SP sau khi đổi, không tính lại việc cũ.
    expect(t.confirmHint).toMatch(/sau khi đổi/)
    expect(t.confirmHint).not.toMatch(/tính lại/)
    expect(bodies).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: t.confirm }))
    expect(await screen.findByText(t.saved)).toBeInTheDocument()
    expect(bodies).toEqual([{ storyPointHours: 6 }])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('đổi hệ số rồi bấm Hủy trong hộp hỏi → không gửi request, giữ số đã nhập', async () => {
    mockSettings(4)
    const bodies = mockSave()
    setup()
    const user = userEvent.setup()
    const input = await screen.findByLabelText(t.hours)
    await user.clear(input)
    await user.type(input, '6')
    await user.click(screen.getByRole('button', { name: t.save }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: messages.common.cancel }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bodies).toEqual([])
    expect(input).toHaveValue(6)
  })

  it('giữ nguyên số cũ mà bấm Lưu → lưu thẳng, không hỏi', async () => {
    mockSettings(4)
    const bodies = mockSave()
    setup()
    const user = userEvent.setup()
    await screen.findByLabelText(t.hours)
    await user.click(screen.getByRole('button', { name: t.save }))
    expect(await screen.findByText(t.saved)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bodies).toEqual([{ storyPointHours: 4 }])
  })

  it('còn dự án chạy dở → khóa ô và nút Lưu, nêu lý do', async () => {
    mockSettings(4, 3)
    setup()
    const input = await screen.findByLabelText(t.hours)
    expect(input).toBeDisabled()
    expect(screen.getByRole('button', { name: t.save })).toBeDisabled()
    expect(screen.getByText(t.projectsRunning('3'))).toBeVisible()
  })

  it('lỗi SETTING_PROJECTS_RUNNING (dự án vừa chạy) hiện bằng FormAlert', async () => {
    mockSettings(4)
    const msg = 'Đang có dự án chạy dở nên chưa đổi được số giờ cho 1 Story Point.'
    server.use(
      mock.put(`${API}/api/v1/settings`, () =>
        HttpResponse.json(
          { error: { code: 'SETTING_PROJECTS_RUNNING', message: msg } },
          { status: 409 },
        ),
      ),
    )
    setup()
    const user = userEvent.setup()
    const input = await screen.findByLabelText(t.hours)
    await user.clear(input)
    await user.type(input, '6')
    await user.click(screen.getByRole('button', { name: t.save }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: t.confirm }),
    )
    const form = screen.getByRole('form', { name: t.title })
    expect(await within(form).findByRole('alert')).toHaveTextContent(msg)
    expect(input).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('lỗi server SETTING_INVALID gắn vào ô nhập', async () => {
    mockSettings(4)
    server.use(
      mock.put(`${API}/api/v1/settings`, () =>
        HttpResponse.json(
          { error: { code: 'SETTING_INVALID', message: 'Hệ số không hợp lệ' } },
          { status: 422 },
        ),
      ),
    )
    setup()
    const user = userEvent.setup()
    const input = await screen.findByLabelText(t.hours)
    await user.clear(input)
    await user.type(input, '8')
    await user.click(screen.getByRole('button', { name: t.save }))
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: t.confirm }),
    )
    const form = screen.getByRole('form', { name: t.title })
    expect(await within(form).findByText('Hệ số không hợp lệ')).toBeInTheDocument()
  })

  it('lỗi tải hiện ErrorState', async () => {
    server.use(
      mock.get(`${API}/api/v1/settings`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    setup()
    expect(await screen.findByText(t.loadError)).toBeInTheDocument()
  })
})
