import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { Project, Sprint } from '../model/types'
import { makeBoard, makeProject, makeSprint, MEMBERS } from '../test-data'

const t = messages.projects.sprints
const P = `${API}/api/v1/projects/p-1`

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

function open(role: Role, sprints: Sprint[], project: Project = makeProject()) {
  server.use(
    mock.get(P, () => HttpResponse.json(project)),
    mock.get(`${P}/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${P}/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${P}/sprints`, () => HttpResponse.json({ items: sprints })),
  )
  current = renderApp('/projects/p-1?tab=sprints', role).session
}

const PLANNED = makeSprint({
  id: 's-2',
  name: 'Chu kỳ 2',
  status: 'planned',
  goal: null,
  startDate: '2026-12-15',
  endDate: '2027-01-04',
})
const ACTIVE = makeSprint({ id: 's-1', name: 'Chu kỳ 1', status: 'active' })

describe('Tab Chu kỳ (CF13, UC13)', () => {
  it('CF13 Manager phụ trách thấy bảng, trạng thái và nút Tạo / Kết thúc; Kích hoạt khóa khi đã có chu kỳ chạy', async () => {
    open('manager', [PLANNED, ACTIVE])
    const table = await screen.findByRole('table', { name: t.tableLabel })
    expect(within(table).getByText('Chu kỳ 1')).toBeInTheDocument()
    expect(within(table).getByText(t.status.active)).toBeInTheDocument()
    expect(within(table).getByText(t.status.planned)).toBeInTheDocument()
    expect(within(table).getByText(t.noGoal)).toBeInTheDocument()
    expect(within(table).getByText('01/12 – 14/12/2026')).toBeInTheDocument()
    expect(within(table).getByText('15/12/2026 – 04/01/2027')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.add })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.closeLabel('Chu kỳ 1') })).toBeEnabled()
    expect(screen.getByRole('button', { name: t.activateLabel('Chu kỳ 2') })).toBeDisabled()
    // V1: nút khóa kèm lý do hiển thị.
    expect(screen.getByText(t.activateBlocked('Chu kỳ 1'))).toBeInTheDocument()
  })

  it.each<Role>(['member', 'ceo'])(
    'CF13 %s chỉ xem: thấy danh sách, không có nút thao tác',
    async (role) => {
      open(role, [PLANNED, ACTIVE])
      const table = await screen.findByRole('table', { name: t.tableLabel })
      expect(within(table).getByText('Chu kỳ 2')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: t.add })).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: t.closeLabel('Chu kỳ 1') }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: t.activateLabel('Chu kỳ 2') }),
      ).not.toBeInTheDocument()
      expect(within(table).queryByText(t.colActions)).not.toBeInTheDocument()
    },
  )

  it('CF13 chưa có chu kỳ: trạng thái rỗng theo vai trò', async () => {
    open('member', [])
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument()
    expect(screen.getByText(t.emptyViewer)).toBeInTheDocument()
  })

  it('CF13 lỗi tải danh sách: hiện khối lỗi có mã tham chiếu', async () => {
    open('manager', [])
    server.use(
      mock.get(`${P}/sprints`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'Lỗi' } }, { status: 500 }),
      ),
    )
    expect(await screen.findByText(t.loadError)).toBeInTheDocument()
  })

  it('CF13 tạo chu kỳ: kiểm ngày ở form rồi gửi đúng body', async () => {
    const user = userEvent.setup()
    let body: unknown
    open('manager', [])
    server.use(
      mock.post(`${P}/sprints`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(makeSprint({ id: 's-9', name: 'Chu kỳ 3' }), { status: 201 })
      }),
    )
    await user.click(await screen.findByRole('button', { name: t.add }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText(t.name), '  Chu kỳ   3 ')
    await user.type(within(dialog).getByLabelText(t.startDate), '2026-12-15')
    await user.type(within(dialog).getByLabelText(t.endDate), '2026-12-10')
    await user.click(within(dialog).getByRole('button', { name: t.save }))
    expect(await within(dialog).findByText(t.datesInvalid)).toBeInTheDocument()
    expect(body).toBeUndefined()

    await user.clear(within(dialog).getByLabelText(t.endDate))
    await user.type(within(dialog).getByLabelText(t.endDate), '2026-12-28')
    await user.click(within(dialog).getByRole('button', { name: t.save }))
    await waitFor(() => {
      expect(body).toEqual({
        name: 'Chu kỳ 3',
        goal: null,
        startDate: '2026-12-15',
        endDate: '2026-12-28',
      })
    })
    expect(await screen.findByText(t.created)).toBeInTheDocument()
  })

  it('CF13 kích hoạt: 409 SPRINT_ALREADY_ACTIVE hiện câu tiếng Việt của server', async () => {
    const user = userEvent.setup()
    const msg =
      'Dự án đang có một chu kỳ đang chạy. Hãy kết thúc chu kỳ đó trước rồi kích hoạt chu kỳ mới.'
    open('manager', [PLANNED])
    server.use(
      mock.post(`${P}/sprints/s-2/activate`, () =>
        HttpResponse.json(
          { error: { code: 'SPRINT_ALREADY_ACTIVE', message: msg } },
          { status: 409 },
        ),
      ),
    )
    await user.click(await screen.findByRole('button', { name: t.activateLabel('Chu kỳ 2') }))
    expect(await screen.findByText(msg)).toBeInTheDocument()
  })

  it('CF13 kích hoạt thành công thì làm mới danh sách và báo toast', async () => {
    const user = userEvent.setup()
    let activated = false
    open('manager', [PLANNED])
    server.use(
      mock.get(`${P}/sprints`, () =>
        HttpResponse.json({
          items: [activated ? { ...PLANNED, status: 'active' } : PLANNED],
        }),
      ),
      mock.post(`${P}/sprints/s-2/activate`, () => {
        activated = true
        return HttpResponse.json({ ...PLANNED, status: 'active' })
      }),
    )
    await user.click(await screen.findByRole('button', { name: t.activateLabel('Chu kỳ 2') }))
    expect(await screen.findByText(t.activated)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: t.closeLabel('Chu kỳ 2') })).toBeEnabled()
  })

  it('CF13 kết thúc phải xác nhận trước rồi mới gọi API', async () => {
    const user = userEvent.setup()
    let closed = 0
    open('manager', [ACTIVE])
    server.use(
      mock.post(`${P}/sprints/s-1/close`, () => {
        closed++
        return HttpResponse.json({ ...ACTIVE, status: 'closed' })
      }),
    )
    await user.click(await screen.findByRole('button', { name: t.closeLabel('Chu kỳ 1') }))
    const dialog = await screen.findByRole('dialog', { name: t.closeTitle('Chu kỳ 1') })
    expect(closed).toBe(0)
    await user.click(within(dialog).getByRole('button', { name: t.close }))
    await waitFor(() => {
      expect(closed).toBe(1)
    })
    expect(await screen.findByText(t.closed)).toBeInTheDocument()
  })

  it('CF13 dự án đã hoàn thành: ẩn Tạo, khóa Kích hoạt kèm lý do, vẫn cho Kết thúc', async () => {
    open('manager', [PLANNED, ACTIVE], makeProject({ status: 'completed' }))
    await screen.findByRole('table', { name: t.tableLabel })
    expect(screen.queryByRole('button', { name: t.add })).not.toBeInTheDocument()
    expect(screen.getByText(t.closedLocked)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.activateLabel('Chu kỳ 2') })).toBeDisabled()
    expect(screen.getByRole('button', { name: t.closeLabel('Chu kỳ 1') })).toBeEnabled()
  })
})
