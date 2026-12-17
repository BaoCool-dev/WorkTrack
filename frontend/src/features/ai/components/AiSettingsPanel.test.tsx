import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { AiSettings } from '../model/types'

const t = messages.ai.settings
const PATH = '/admin/settings/ai'
const URL = `${API}/api/v1/settings/ai`

const SETTINGS: AiSettings = {
  enabled: true,
  model: 'model-a',
  timeoutSeconds: 15,
  // Tên giả: chứng minh danh sách lấy từ API, không viết cứng ở giao diện.
  models: ['model-a', 'model-b'],
  apiKeyConfigured: true,
  updatedAt: '2026-12-16T02:00:00Z',
}

let current: Session | undefined
function setup(role: Role = 'admin') {
  const r = renderApp(PATH, role)
  current = r.session
  return { ...r, user: userEvent.setup() }
}
afterEach(() => {
  current?.dispose()
  current = undefined
})

function mockSettings(patch: Partial<AiSettings> = {}) {
  server.use(mock.get(URL, () => HttpResponse.json({ ...SETTINGS, ...patch })))
}

/** Bắt body của PUT; trả lại đúng giá trị vừa gửi như server thật. */
function mockSave() {
  const bodies: unknown[] = []
  server.use(
    mock.put(URL, async ({ request }) => {
      const body = (await request.json()) as Partial<AiSettings>
      bodies.push(body)
      return HttpResponse.json({ ...SETTINGS, ...body })
    }),
  )
  return bodies
}

describe('Trang Cấu hình → Trợ lý AI (CF-12, UC16)', () => {
  it.each<Role>(['admin', 'ceo'])('%s thấy giá trị hiện tại từ API', async (role) => {
    mockSettings()
    setup(role)
    expect(await screen.findByRole('switch', { name: t.enabled })).toBeChecked()
    expect(screen.getByRole('heading', { level: 1, name: 'Trợ lý AI' })).toBeInTheDocument()
    const model = screen.getByLabelText(t.model)
    expect(model).toHaveValue('model-a')
    expect(
      within(model)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['model-a', 'model-b'])
    expect(screen.getByLabelText(t.timeout)).toHaveValue(15)
    expect(screen.getByText(t.updatedAt('16/12/2026'))).toBeInTheDocument()
  })

  it('tắt AI: hỏi lại, xác nhận thì gửi đúng body và hiện toast', async () => {
    mockSettings()
    const bodies = mockSave()
    const { user } = setup()
    await user.click(await screen.findByRole('switch', { name: t.enabled }))
    await user.selectOptions(screen.getByLabelText(t.model), 'model-b')
    const timeout = screen.getByLabelText(t.timeout)
    await user.clear(timeout)
    await user.type(timeout, '20')
    await user.click(screen.getByRole('button', { name: t.save }))
    const dialog = await screen.findByRole('dialog', { name: t.disableTitle })
    expect(within(dialog).getByText(t.disableHint)).toBeVisible()
    expect(bodies).toEqual([])
    await user.click(within(dialog).getByRole('button', { name: t.disableConfirm }))
    expect(await screen.findByText(t.saved)).toBeInTheDocument()
    expect(bodies).toEqual([{ enabled: false, model: 'model-b', timeoutSeconds: 20 }])
    expect(screen.getByRole('switch', { name: t.enabled })).not.toBeChecked()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('tắt AI rồi bấm Hủy trong hộp hỏi → không gửi request', async () => {
    mockSettings()
    const bodies = mockSave()
    const { user } = setup()
    await user.click(await screen.findByRole('switch', { name: t.enabled }))
    await user.click(screen.getByRole('button', { name: t.save }))
    const dialog = await screen.findByRole('dialog', { name: t.disableTitle })
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bodies).toEqual([])
  })

  it('chỉ đổi mô hình (AI vẫn bật) → lưu thẳng, không hỏi', async () => {
    mockSettings()
    const bodies = mockSave()
    const { user } = setup()
    await user.selectOptions(await screen.findByLabelText(t.model), 'model-b')
    await user.click(screen.getByRole('button', { name: t.save }))
    expect(await screen.findByText(t.saved)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bodies).toEqual([{ enabled: true, model: 'model-b', timeoutSeconds: 15 }])
  })

  it('đang tắt mà bật lên → lưu thẳng, không hỏi', async () => {
    mockSettings({ enabled: false })
    const bodies = mockSave()
    const { user } = setup()
    await user.click(await screen.findByRole('switch', { name: t.enabled }))
    await user.click(screen.getByRole('button', { name: t.save }))
    expect(await screen.findByText(t.saved)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bodies).toEqual([{ enabled: true, model: 'model-a', timeoutSeconds: 15 }])
  })

  it.each(['4', '30'])('chặn timeout %s giây, không gửi request', async (value) => {
    mockSettings()
    const bodies = mockSave()
    const { user } = setup()
    const timeout = await screen.findByLabelText(t.timeout)
    await user.clear(timeout)
    await user.type(timeout, value)
    await user.click(screen.getByRole('button', { name: t.save }))
    expect(await screen.findByText(t.timeoutInvalid)).toBeInTheDocument()
    expect(timeout).toHaveAttribute('aria-invalid', 'true')
    expect(bodies).toHaveLength(0)
  })

  it.each(['5', '29'])('nhận timeout ở biên %s giây', async (value) => {
    mockSettings()
    const bodies = mockSave()
    const { user } = setup()
    const timeout = await screen.findByLabelText(t.timeout)
    await user.clear(timeout)
    await user.type(timeout, value)
    await user.click(screen.getByRole('button', { name: t.save }))
    expect(await screen.findByText(t.saved)).toBeInTheDocument()
    expect(bodies).toEqual([{ enabled: true, model: 'model-a', timeoutSeconds: Number(value) }])
  })

  it.each([
    { configured: true, shown: t.keyConfigured, hidden: t.keyMissing },
    { configured: false, shown: t.keyMissing, hidden: t.keyConfigured },
  ])('trạng thái API key: $shown', async ({ configured, shown, hidden }) => {
    mockSettings({ apiKeyConfigured: configured })
    setup()
    expect(await screen.findByText(shown)).toBeInTheDocument()
    expect(screen.queryByText(hidden)).not.toBeInTheDocument()
  })

  it('server từ chối mô hình (422): báo lỗi ngay ở ô mô hình', async () => {
    mockSettings()
    const message = 'Mô hình AI không nằm trong danh sách được hỗ trợ'
    server.use(
      mock.put(URL, () =>
        HttpResponse.json({ error: { code: 'AI_MODEL_INVALID', message } }, { status: 422 }),
      ),
    )
    const { user } = setup()
    await user.click(await screen.findByRole('button', { name: t.save }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByLabelText(t.model)).toHaveAttribute('aria-invalid', 'true')
  })
})
