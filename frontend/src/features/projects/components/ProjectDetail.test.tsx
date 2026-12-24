import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { Board } from '../model/types'
import { makeBoard, makeProject, MEMBERS } from '../test-data'

const t = messages.projects
const P = `${API}/api/v1/projects/p-1`

let current: Session | undefined
function setup(path: string, role: Role) {
  const r = renderApp(path, role)
  current = r.session
  return r
}
afterEach(() => {
  current?.dispose()
  current = undefined
})

function mockDetail(board: Board = makeBoard(), project = makeProject()) {
  server.use(
    mock.get(P, () => HttpResponse.json(project)),
    mock.get(`${P}/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${P}/board`, () => HttpResponse.json(board)),
  )
}

describe('Chi tiết dự án (CF-03)', () => {
  it('hiện thông tin và nút Sửa cho Manager phụ trách', async () => {
    mockDetail()
    setup('/projects/p-1', 'manager')
    expect(
      await screen.findByRole('heading', { name: 'Cổng thông tin khách hàng' }),
    ).toBeInTheDocument()
    expect(screen.getByText(t.status.in_progress)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.detail.edit })).toBeInTheDocument()
    expect(screen.queryByText(t.detail.readOnly)).not.toBeInTheDocument()
  })

  it('Member chỉ xem: không có nút sửa, có ghi chú chỉ xem', async () => {
    mockDetail()
    setup('/projects/p-1', 'member')
    await screen.findByRole('heading', { name: 'Cổng thông tin khách hàng' })
    expect(screen.queryByRole('button', { name: t.detail.edit })).not.toBeInTheDocument()
    expect(screen.getByText(t.detail.readOnly)).toBeInTheDocument()
  })

  it('nút Sửa thông tin nằm trong khung thông tin, không có ở tab Kanban', async () => {
    mockDetail()
    server.use(mock.get(`${P}/board/tasks`, () => HttpResponse.json({ items: [] })))
    setup('/projects/p-1', 'manager')
    const info = await screen.findByRole('region', { name: t.detail.tabs.info })
    expect(within(info).getByRole('button', { name: t.detail.edit })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('tab', { name: messages.kanban.tab }))
    expect(await screen.findByText(messages.kanban.emptyManager)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t.detail.edit })).not.toBeInTheDocument()
  })

  it('dự án chưa có mô tả: khung Mô tả ghi rõ chưa có', async () => {
    mockDetail(makeBoard(), makeProject({ description: '' }))
    setup('/projects/p-1', 'member')
    expect(await screen.findByText(t.detail.noDescription)).toBeInTheDocument()
  })

  it('404 hiện trạng thái không tìm thấy', async () => {
    server.use(
      mock.get(P, () =>
        HttpResponse.json(
          { error: { code: 'PROJECT_NOT_FOUND', message: 'Không tìm thấy' } },
          { status: 404 },
        ),
      ),
    )
    setup('/projects/p-1', 'member')
    expect(await screen.findByText(t.detail.notFoundTitle)).toBeInTheDocument()
  })

  it('sửa thông tin gửi PUT với trạng thái mới', async () => {
    mockDetail()
    let body: unknown
    server.use(
      mock.put(P, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(makeProject({ status: 'paused' }))
      }),
    )
    setup('/projects/p-1', 'manager')
    await userEvent.click(await screen.findByRole('button', { name: t.detail.edit }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.selectOptions(within(dialog).getByLabelText(t.form.status), 'paused')
    await userEvent.click(within(dialog).getByRole('button', { name: t.form.save }))
    await waitFor(() => {
      expect(body).toMatchObject({ name: 'Cổng thông tin khách hàng', status: 'paused' })
    })
  })

  // H4/H7 (chốt 16/12): đóng dự án là đổi cấu hình dùng chung → hỏi lại, nêu hệ quả.
  describe('Đóng và mở lại dự án', () => {
    function capturePut(status: 'completed' | 'in_progress') {
      const bodies: unknown[] = []
      server.use(
        mock.put(P, async ({ request }) => {
          bodies.push(await request.json())
          return HttpResponse.json(makeProject({ status }))
        }),
      )
      return bodies
    }

    it('chọn Hoàn thành thì hỏi lại; xác nhận mới gửi PUT', async () => {
      mockDetail()
      const bodies = capturePut('completed')
      setup('/projects/p-1', 'manager')
      await userEvent.click(await screen.findByRole('button', { name: t.detail.edit }))
      const dialog = await screen.findByRole('dialog')
      await userEvent.selectOptions(within(dialog).getByLabelText(t.form.status), 'completed')
      await userEvent.click(within(dialog).getByRole('button', { name: t.form.save }))

      expect(
        await within(dialog).findByText(t.form.confirmCloseTitle(t.status.completed)),
      ).toBeInTheDocument()
      expect(within(dialog).getByText(t.form.confirmCloseHint)).toBeInTheDocument()
      expect(bodies).toHaveLength(0)

      await userEvent.click(
        within(dialog).getByRole('button', { name: t.form.confirmClose(t.status.completed) }),
      )
      await waitFor(() => {
        expect(bodies).toHaveLength(1)
      })
      expect(bodies[0]).toMatchObject({ status: 'completed' })
    })

    it('bấm Quay lại thì về form, không gửi PUT', async () => {
      mockDetail()
      const bodies = capturePut('completed')
      setup('/projects/p-1', 'manager')
      await userEvent.click(await screen.findByRole('button', { name: t.detail.edit }))
      const dialog = await screen.findByRole('dialog')
      await userEvent.selectOptions(within(dialog).getByLabelText(t.form.status), 'cancelled')
      await userEvent.click(within(dialog).getByRole('button', { name: t.form.save }))
      await userEvent.click(await within(dialog).findByRole('button', { name: t.form.backToForm }))

      expect(within(dialog).getByLabelText(t.form.status)).toHaveValue('cancelled')
      expect(within(dialog).getByRole('button', { name: t.form.save })).toBeEnabled()
      expect(bodies).toHaveLength(0)
    })

    it('dự án đã hoàn thành: ô chỉ đọc, Lưu khóa kèm lý do tới khi chọn trạng thái mở', async () => {
      mockDetail(makeBoard(), makeProject({ status: 'completed' }))
      const bodies = capturePut('in_progress')
      setup('/projects/p-1', 'manager')
      await userEvent.click(await screen.findByRole('button', { name: t.detail.edit }))
      const dialog = await screen.findByRole('dialog')

      expect(within(dialog).getByLabelText(t.form.name)).toHaveAttribute('readonly')
      expect(within(dialog).getByLabelText(t.form.description)).toHaveAttribute('readonly')
      const save = within(dialog).getByRole('button', { name: t.form.save })
      expect(save).toBeDisabled()
      expect(save).toHaveAccessibleDescription(t.form.closedOnlyStatus(t.status.completed))
      // Đóng → đóng bị backend chặn nên không có trong danh sách.
      const select = within(dialog).getByLabelText(t.form.status)
      expect(within(select).queryByRole('option', { name: t.status.cancelled })).toBeNull()

      await userEvent.selectOptions(select, 'in_progress')
      expect(save).toBeEnabled()
      await userEvent.click(save)
      expect(
        await within(dialog).findByText(t.form.confirmReopenTitle(t.status.in_progress)),
      ).toBeInTheDocument()
      await userEvent.click(within(dialog).getByRole('button', { name: t.form.confirmReopen }))
      await waitFor(() => {
        expect(bodies).toHaveLength(1)
      })
      expect(bodies[0]).toMatchObject({ status: 'in_progress', name: 'Cổng thông tin khách hàng' })
    })
  })

  // H5 (chốt 16/12): dự án đã đóng → cấu hình khóa kèm lý do. Nút "Sửa thông tin" để mở lại dự án
  // nằm ở tab Thông tin (24/12), xem ca "dự án đã hoàn thành: ô chỉ đọc" ở trên.
  it.each(['members', 'columns', 'transitions'] as const)(
    'dự án đã hoàn thành: tab %s khóa cấu hình kèm lý do',
    async (tab) => {
      mockDetail(makeBoard(), makeProject({ status: 'completed' }))
      setup(`/projects/p-1?tab=${tab}`, 'manager')
      expect(await screen.findByText(t.detail.configLocked(t.status.completed))).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: t.detail.edit })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: t.members.add })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: t.columns.add })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: t.transitions.save })).not.toBeInTheDocument()
    },
  )

  it('dự án đang tiến hành: không hiện ghi chú khóa cấu hình', async () => {
    mockDetail()
    setup('/projects/p-1?tab=columns', 'manager')
    expect(await screen.findByRole('button', { name: t.columns.add })).toBeInTheDocument()
    expect(screen.queryByText(t.detail.configLocked(t.status.in_progress))).not.toBeInTheDocument()
  })

  describe('Thành viên', () => {
    it('Manager thêm thành viên từ danh sách ứng viên', async () => {
      mockDetail()
      let added: unknown
      server.use(
        mock.get(`${P}/member-candidates`, () =>
          HttpResponse.json({
            items: [
              {
                userId: 'u-9',
                fullName: 'Lê Văn Cường',
                email: 'cuong@worktrack.local',
                role: 'member',
                status: 'pending',
              },
            ],
          }),
        ),
        mock.post(`${P}/members`, async ({ request }) => {
          added = await request.json()
          return new HttpResponse(null, { status: 204 })
        }),
      )
      setup('/projects/p-1?tab=members', 'manager')
      await userEvent.click(await screen.findByRole('button', { name: t.members.add }))
      const dialog = await screen.findByRole('dialog')
      await userEvent.click(
        await within(dialog).findByRole('button', { name: `${t.members.choose} Lê Văn Cường` }),
      )
      await waitFor(() => {
        expect(added).toEqual({ userId: 'u-9' })
      })
    })

    it('Manager bỏ thành viên qua hộp xác nhận; không có nút bỏ cho Manager phụ trách', async () => {
      mockDetail()
      let removedPath = ''
      server.use(
        mock.delete(`${P}/members/:userId`, ({ params }) => {
          removedPath = String(params.userId)
          return new HttpResponse(null, { status: 204 })
        }),
      )
      setup('/projects/p-1?tab=members', 'manager')
      const table = await screen.findByRole('table', { name: t.members.tableLabel })
      expect(within(table).getAllByRole('button', { name: t.members.remove })).toHaveLength(1)
      await userEvent.click(within(table).getByRole('button', { name: t.members.remove }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText(t.members.removeTitle('Đỗ Thu Hà'))).toBeInTheDocument()
      await userEvent.click(within(dialog).getByRole('button', { name: t.members.remove }))
      await waitFor(() => {
        expect(removedPath).toBe('u-2')
      })
    })

    it('khóa nút Bỏ và nêu số việc khi thành viên còn được giao việc', async () => {
      server.use(
        mock.get(P, () => HttpResponse.json(makeProject())),
        mock.get(`${P}/members`, () =>
          HttpResponse.json({
            items: MEMBERS.map((m) => (m.userId === 'u-2' ? { ...m, assignedTaskCount: 3 } : m)),
          }),
        ),
        mock.get(`${P}/board`, () => HttpResponse.json(makeBoard())),
      )
      setup('/projects/p-1?tab=members', 'manager')
      const table = await screen.findByRole('table', { name: t.members.tableLabel })
      expect(within(table).getByRole('button', { name: t.members.remove })).toBeDisabled()
      expect(within(table).getByText(t.members.removeBlocked('3'))).toBeInTheDocument()
    })

    it('Member không thấy nút thêm/bỏ', async () => {
      mockDetail()
      setup('/projects/p-1?tab=members', 'member')
      await screen.findByRole('table', { name: t.members.tableLabel })
      expect(screen.queryByRole('button', { name: t.members.add })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: t.members.remove })).not.toBeInTheDocument()
    })
  })

  describe('Cột Kanban', () => {
    it('nói rõ số việc tính cả việc con, vì bảng Kanban chỉ đếm việc cha (L4)', async () => {
      mockDetail()
      setup('/projects/p-1?tab=columns', 'manager')
      expect(
        await screen.findByRole('columnheader', { name: 'Số việc (gồm việc con)' }),
      ).toBeInTheDocument()
    })

    it('đổi thứ tự gửi columnIds mới', async () => {
      mockDetail()
      let body: unknown
      server.use(
        mock.put(`${P}/column-order`, async ({ request }) => {
          body = await request.json()
          return HttpResponse.json(makeBoard())
        }),
      )
      setup('/projects/p-1?tab=columns', 'manager')
      await userEvent.click(
        await screen.findByRole('button', { name: t.columns.moveDown('Backlog') }),
      )
      await waitFor(() => {
        expect(body).toEqual({ columnIds: ['c-2', 'c-1', 'c-3'] })
      })
    })

    it('xóa cột đang có việc: nêu lý do và khóa nút xác nhận (#4)', async () => {
      mockDetail()
      setup('/projects/p-1?tab=columns', 'manager')
      const table = await screen.findByRole('table', { name: t.columns.tableLabel })
      const row = within(table).getByText('In Progress').closest('tr')
      if (!row) throw new Error('không thấy hàng In Progress')
      await userEvent.click(within(row).getByRole('button', { name: t.columns.remove }))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText(t.columns.removeHasTasks('3'))).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: t.columns.remove })).toBeDisabled()
    })

    it('số việc trên màn hình đã cũ: vẫn hiện lỗi server COLUMN_HAS_TASKS', async () => {
      mockDetail()
      server.use(
        mock.delete(`${P}/columns/c-1`, () =>
          HttpResponse.json(
            { error: { code: 'COLUMN_HAS_TASKS', message: 'Cột còn công việc' } },
            { status: 409 },
          ),
        ),
      )
      setup('/projects/p-1?tab=columns', 'manager')
      const table = await screen.findByRole('table', { name: t.columns.tableLabel })
      const row = within(table).getByText('Backlog').closest('tr')
      if (!row) throw new Error('không thấy hàng Backlog')
      await userEvent.click(within(row).getByRole('button', { name: t.columns.remove }))
      const dialog = await screen.findByRole('dialog')
      const confirm = within(dialog).getByRole('button', { name: t.columns.remove })
      expect(confirm).toBeEnabled()
      await userEvent.click(confirm)
      expect(await within(dialog).findByText('Cột còn công việc')).toBeInTheDocument()
    })

    it('thêm cột gửi tên và nhóm trạng thái', async () => {
      mockDetail()
      let body: unknown
      server.use(
        mock.post(`${P}/columns`, async ({ request }) => {
          body = await request.json()
          return HttpResponse.json(makeBoard(), { status: 201 })
        }),
      )
      setup('/projects/p-1?tab=columns', 'manager')
      await userEvent.click(await screen.findByRole('button', { name: t.columns.add }))
      const dialog = await screen.findByRole('dialog')
      // Tên được cắt và gộp khoảng trắng như backend trước khi gửi.
      await userEvent.type(within(dialog).getByLabelText(t.columns.name), '  Code   Review ')
      await userEvent.selectOptions(within(dialog).getByLabelText(t.columns.group), 'in_progress')
      await userEvent.click(within(dialog).getByRole('button', { name: t.columns.save }))
      await waitFor(() => {
        expect(body).toEqual({ name: 'Code Review', statusGroup: 'in_progress' })
      })
    })

    it('form cột nhập dở mà Hủy thì hỏi "Bỏ thay đổi chưa lưu?"; chọn Bỏ thì đóng', async () => {
      mockDetail()
      setup('/projects/p-1?tab=columns', 'manager')
      const common = messages.common
      await userEvent.click(await screen.findByRole('button', { name: t.columns.add }))
      const dialog = within(await screen.findByRole('dialog'))
      await userEvent.type(dialog.getByLabelText(t.columns.name), 'QA')
      await userEvent.click(dialog.getByRole('button', { name: common.cancel }))
      const ask = within(await screen.findByRole('dialog', { name: common.discardTitle }))
      await userEvent.click(ask.getByRole('button', { name: common.discard }))
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    // Server so tên không phân biệt hoa thường; giao diện luôn báo cùng một câu dưới ô tên.
    const taken = () =>
      HttpResponse.json({ error: { code: 'COLUMN_NAME_TAKEN', message: 'trùng' } }, { status: 409 })

    it('thêm cột trùng tên (khác hoa thường) báo "Tên cột đã có trong dự án" dưới ô nhập', async () => {
      mockDetail()
      server.use(mock.post(`${P}/columns`, taken))
      setup('/projects/p-1?tab=columns', 'manager')
      await userEvent.click(await screen.findByRole('button', { name: t.columns.add }))
      const dialog = await screen.findByRole('dialog')
      const input = within(dialog).getByLabelText(t.columns.name)
      await userEvent.type(input, 'done')
      await userEvent.click(within(dialog).getByRole('button', { name: t.columns.save }))
      expect(await within(dialog).findByText(t.columns.nameTaken)).toBeInTheDocument()
      expect(input).toHaveAttribute('aria-invalid', 'true')
    })

    it('đổi tên cột trùng tên báo "Tên cột đã có trong dự án" dưới ô nhập', async () => {
      mockDetail()
      server.use(mock.put(`${P}/columns/c-2`, taken))
      setup('/projects/p-1?tab=columns', 'manager')
      const table = await screen.findByRole('table', { name: t.columns.tableLabel })
      const row = within(table).getByText('In Progress').closest('tr')
      if (!row) throw new Error('không thấy hàng In Progress')
      await userEvent.click(within(row).getByRole('button', { name: t.columns.edit }))
      const dialog = await screen.findByRole('dialog')
      const input = within(dialog).getByLabelText(t.columns.name)
      await userEvent.clear(input)
      await userEvent.type(input, 'BACKLOG')
      await userEvent.click(within(dialog).getByRole('button', { name: t.columns.save }))
      expect(await within(dialog).findByText(t.columns.nameTaken)).toBeInTheDocument()
      expect(input).toHaveAttribute('aria-invalid', 'true')
    })
  })

  describe('Luật chuyển', () => {
    it('ô Member vào/ra nhóm Hoàn thành bị khóa', async () => {
      mockDetail()
      setup('/projects/p-1?tab=transitions', 'manager')
      const matrix = await screen.findByRole('table', {
        name: t.transitions.matrixLabel(t.transitionRoles.member),
      })
      expect(
        within(matrix).getByRole('checkbox', { name: t.transitions.cell('In Progress', 'Done') }),
      ).toBeDisabled()
      expect(
        within(matrix).getByRole('checkbox', {
          name: t.transitions.cell('Backlog', 'In Progress'),
        }),
      ).toBeChecked()
    })

    it('lưu luật chuyển gửi danh sách mới', async () => {
      mockDetail()
      let body: { transitions: unknown[] } | undefined
      server.use(
        mock.put(`${P}/transitions`, async ({ request }) => {
          body = (await request.json()) as { transitions: unknown[] }
          return HttpResponse.json(makeBoard())
        }),
      )
      setup('/projects/p-1?tab=transitions', 'manager')
      const matrix = await screen.findByRole('table', {
        name: t.transitions.matrixLabel(t.transitionRoles.manager),
      })
      await userEvent.click(
        within(matrix).getByRole('checkbox', {
          name: t.transitions.cell('In Progress', 'Backlog'),
        }),
      )
      expect(screen.getByText(t.transitions.unsaved)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: t.transitions.save }))
      await waitFor(() => {
        expect(body?.transitions).toContainEqual({
          fromColumnId: 'c-2',
          toColumnId: 'c-1',
          role: 'manager',
        })
      })
      expect(body?.transitions).toHaveLength(4)
    })

    it('Member xem luật chuyển ở chế độ chỉ đọc', async () => {
      mockDetail()
      setup('/projects/p-1?tab=transitions', 'member')
      const matrix = await screen.findByRole('table', {
        name: t.transitions.matrixLabel(t.transitionRoles.manager),
      })
      for (const box of within(matrix).getAllByRole('checkbox')) expect(box).toBeDisabled()
      expect(screen.queryByRole('button', { name: t.transitions.save })).not.toBeInTheDocument()
    })
  })
})
