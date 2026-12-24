import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeProject, MEMBERS } from '../../projects/test-data'
import type { Label } from '../model/types'
import { LABELS, PROJECT_LABELS } from '../test-data'

const t = messages.tasks.labels
const tabs = messages.projects.detail.tabs
const PATH = '/projects/p-1?tab=labels'
const URL_LABELS = `${API}/api/v1/projects/p-1/labels`

let current: Session | undefined
function setup(role: Role) {
  const r = renderApp(PATH, role)
  current = r.session
  return r
}
afterEach(() => {
  current?.dispose()
  current = undefined
})

function mockProject(labels: Label[] = PROJECT_LABELS) {
  server.use(
    mock.get(`${API}/api/v1/projects/p-1`, () => HttpResponse.json(makeProject())),
    mock.get(`${API}/api/v1/projects/p-1/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(URL_LABELS, () => HttpResponse.json({ items: labels })),
  )
}

async function findTable() {
  return screen.findByRole('table', { name: t.projectTableLabel })
}

describe('ProjectLabelsPanel — nhãn riêng của dự án', () => {
  it('Manager phụ trách thấy tab Nhãn, bảng chỉ có nhãn riêng (không lẫn nhãn chung)', async () => {
    mockProject()
    setup('manager')
    expect(await screen.findByRole('tab', { name: tabs.labels })).toBeInTheDocument()
    const table = await findTable()
    expect(within(table).getByText('VNPay')).toBeInTheDocument()
    expect(within(table).queryByText('Backend')).not.toBeInTheDocument()
    expect(screen.getByText(t.projectIntro)).toBeInTheDocument()
  })

  it.each<Role>(['member', 'ceo'])('%s không thấy tab Nhãn', async (role) => {
    mockProject()
    setup(role)
    expect(await screen.findByRole('tab', { name: tabs.info })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: tabs.labels })).not.toBeInTheDocument()
  })

  it('chỉ có nhãn chung thì hiện trạng thái rỗng', async () => {
    mockProject(LABELS)
    setup('manager')
    expect(await screen.findByText(t.projectEmptyTitle)).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: t.projectTableLabel })).not.toBeInTheDocument()
  })

  it('tải lỗi thì hiện trạng thái lỗi', async () => {
    mockProject()
    server.use(
      mock.get(URL_LABELS, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    setup('manager')
    expect(await screen.findByText(t.loadError)).toBeInTheDocument()
  })

  it('thêm nhãn gửi POST vào dự án, tên được cắt và gộp khoảng trắng', async () => {
    mockProject()
    let body: unknown
    server.use(
      mock.post(URL_LABELS, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(
          {
            id: 'l-9',
            name: 'Momo Pay',
            scope: 'project',
            projectId: 'p-1',
            taskCount: 0,
            createdAt: '2026-11-20T00:00:00Z',
          },
          { status: 201 },
        )
      }),
    )
    setup('manager')
    const user = userEvent.setup()
    await findTable()
    await user.click(screen.getByRole('button', { name: t.add }))
    const dialog = await screen.findByRole('dialog', { name: t.createTitle })
    await user.type(within(dialog).getByLabelText(t.name), '  Momo    Pay  ')
    await user.click(within(dialog).getByRole('button', { name: t.save }))
    await waitFor(() => {
      expect(body).toEqual({ name: 'Momo Pay' })
    })
    expect(await screen.findByText(t.created)).toBeInTheDocument()
  })

  it('nhập dở tên nhãn mà Hủy thì hỏi "Bỏ thay đổi chưa lưu?"', async () => {
    mockProject()
    setup('manager')
    const user = userEvent.setup()
    const common = messages.common
    await findTable()
    await user.click(screen.getByRole('button', { name: t.add }))
    const dialog = await screen.findByRole('dialog', { name: t.createTitle })
    await user.type(within(dialog).getByLabelText(t.name), 'Mo')
    await user.click(within(dialog).getByRole('button', { name: common.cancel }))
    const ask = within(await screen.findByRole('dialog', { name: common.discardTitle }))
    await user.click(ask.getByRole('button', { name: common.discard }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('tên trống báo lỗi, không gửi request', async () => {
    mockProject()
    let called = false
    server.use(
      mock.post(URL_LABELS, () => {
        called = true
        return HttpResponse.json({}, { status: 201 })
      }),
    )
    setup('manager')
    const user = userEvent.setup()
    await findTable()
    await user.click(screen.getByRole('button', { name: t.add }))
    const dialog = await screen.findByRole('dialog', { name: t.createTitle })
    await user.click(within(dialog).getByRole('button', { name: t.save }))
    expect(await within(dialog).findByText(t.nameRequired)).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('đổi tên gửi PATCH đúng nhãn', async () => {
    mockProject()
    let body: unknown
    server.use(
      mock.patch(`${URL_LABELS}/l-3`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...PROJECT_LABELS[2], name: 'VNPay QR' })
      }),
    )
    setup('manager')
    const user = userEvent.setup()
    await findTable()
    await user.click(screen.getByRole('button', { name: `${t.edit} VNPay` }))
    const dialog = await screen.findByRole('dialog', { name: t.editTitle })
    const input = within(dialog).getByLabelText(t.name)
    await user.clear(input)
    await user.type(input, 'VNPay QR')
    await user.click(within(dialog).getByRole('button', { name: t.save }))
    await waitFor(() => {
      expect(body).toEqual({ name: 'VNPay QR' })
    })
    expect(await screen.findByText(t.updated)).toBeInTheDocument()
  })

  it('nhãn đang gắn vào công việc thì không cho xóa', async () => {
    mockProject()
    setup('manager')
    const user = userEvent.setup()
    await findTable()
    await user.click(screen.getByRole('button', { name: `${t.remove} VNPay` }))
    const dialog = await screen.findByRole('dialog', { name: t.removeTitle('VNPay') })
    expect(within(dialog).getByText(t.removeBlocked)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: t.remove })).toBeDisabled()
  })

  it('nhãn chưa dùng thì xóa được, gửi DELETE đúng nhãn', async () => {
    const free: Label = { ...(PROJECT_LABELS[2] as Label), id: 'l-4', name: 'Momo', taskCount: 0 }
    mockProject([...PROJECT_LABELS, free])
    let deleted = false
    server.use(
      mock.delete(`${URL_LABELS}/l-4`, () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    setup('manager')
    const user = userEvent.setup()
    await findTable()
    await user.click(screen.getByRole('button', { name: `${t.remove} Momo` }))
    const dialog = await screen.findByRole('dialog', { name: t.removeTitle('Momo') })
    await user.click(within(dialog).getByRole('button', { name: t.remove }))
    await waitFor(() => {
      expect(deleted).toBe(true)
    })
    expect(await screen.findByText(t.removed)).toBeInTheDocument()
  })
})
