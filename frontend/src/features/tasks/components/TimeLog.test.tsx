import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { MEMBERS, makeBoard, makeProject } from '@/features/projects/test-data'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { Task, TimeLog } from '../model/types'
import { makeSubtask, makeTask, makeTimeLog, page } from '../test-data'

// CF-08 — mục giờ làm thực tế, hộp Log giờ và lịch sử trong chi tiết công việc.
const t = messages.tasks
const tl = t.timeLog

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

const ME = { id: 'u-member', name: 'Đỗ Thu Hà' }
const parent = makeTask({
  assignee: ME,
  estimatedMinutes: 960,
  actualMinutes: 870,
  column: { id: 'c-2', name: 'In Progress', statusGroup: 'in_progress' },
})

interface Mocks {
  task?: Task
  subtasks?: Task[]
  logs?: TimeLog[]
  closed?: boolean
}

function mockAll({ task = parent, subtasks = [], logs = [], closed = false }: Mocks = {}) {
  server.use(
    mock.get(`${API}/api/v1/tasks/${task.id}/time-log-window`, () => HttpResponse.json({ closed })),
    mock.get(`${API}/api/v1/me/tasks`, () => HttpResponse.json(page([task]))),
    mock.get(`${API}/api/v1/me/wip`, () => HttpResponse.json({ count: 1 })),
    mock.get(`${API}/api/v1/tasks/${task.id}`, () => HttpResponse.json(task)),
    mock.get(`${API}/api/v1/projects/p-1/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${API}/api/v1/tasks/${task.id}/subtasks`, () =>
      HttpResponse.json({ items: subtasks }),
    ),
    mock.get(`${API}/api/v1/tasks/${task.id}/comments`, () => HttpResponse.json(page([]))),
    mock.get(`${API}/api/v1/tasks/${task.id}/time-logs`, () => HttpResponse.json(page(logs))),
    // CEO không có trang "Việc của tôi" → mở chi tiết từ tab Công việc của dự án.
    mock.get(`${API}/api/v1/projects/p-1`, () => HttpResponse.json(makeProject())),
    mock.get(`${API}/api/v1/projects/p-1/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${API}/api/v1/projects/p-1/tasks`, () => HttpResponse.json(page([task]))),
    mock.get(`${API}/api/v1/labels`, () => HttpResponse.json({ items: [] })),
  )
}

async function openDetail(role: Role = 'member') {
  const r = renderApp(role === 'ceo' ? '/projects/p-1?tab=tasks' : '/my-tasks', role)
  current = r.session
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: t.list.open(parent.title) }))
  const dialog = await screen.findByRole('dialog')
  return { user, dialog }
}

async function openLogDialog(role: Role = 'member') {
  const { user, dialog } = await openDetail(role)
  await user.click(await within(dialog).findByRole('button', { name: tl.log }))
  const form = await screen.findByRole('dialog', { name: tl.dialogTitle })
  return { user, form }
}

describe('Giờ làm thực tế trong chi tiết công việc (CF-08)', () => {
  it('hiện giờ thực tế/ước tính kèm ký hiệu mức', async () => {
    mockAll()
    const { dialog } = await openDetail()
    expect(await within(dialog).findByText('14,5/16h')).toBeInTheDocument()
    expect(within(dialog).getByRole('img', { name: messages.kanban.hoursLevel.ok })).toBeVisible()
  })

  it('người nhận việc thấy nút Log giờ; CEO thì không', async () => {
    mockAll()
    const { dialog } = await openDetail('member')
    expect(await within(dialog).findByRole('button', { name: tl.log })).toBeInTheDocument()
  })

  it('CEO chỉ xem, không có nút Log giờ', async () => {
    mockAll({ task: makeTask({ ...parent, assignee: { id: 'u-x', name: 'Lê Minh' } }) })
    const { dialog } = await openDetail('ceo')
    await within(dialog).findByText('14,5/16h')
    expect(within(dialog).queryByRole('button', { name: tl.log })).not.toBeInTheDocument()
  })
})

describe('Hộp Log giờ (CF-08)', () => {
  it('số giờ bằng 0 hoặc âm: báo lỗi dưới ô, không gửi', async () => {
    mockAll()
    let posted = false
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/time-logs`, () => {
        posted = true
        return HttpResponse.json(makeTimeLog(), { status: 201 })
      }),
    )
    const { user, form } = await openLogDialog()
    await user.type(within(form).getByLabelText(tl.hours), '-2')
    await user.type(within(form).getByLabelText(tl.note), 'Sửa lỗi')
    await user.click(within(form).getByRole('button', { name: tl.submit }))
    expect(await within(form).findByText('Số giờ phải lớn hơn 0.')).toBeInTheDocument()
    expect(within(form).getByLabelText(tl.hours)).toHaveAttribute('aria-invalid', 'true')
    expect(posted).toBe(false)
  })

  it('H1: vượt 24 giờ trong ngày → lỗi hiện ngay dưới ô Số giờ, form giữ nguyên', async () => {
    mockAll()
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/time-logs`, () =>
        HttpResponse.json(
          { error: { code: 'TIME_LOG_DAILY_LIMIT', message: 'vượt 24 giờ' } },
          { status: 409 },
        ),
      ),
    )
    const { user, form } = await openLogDialog()
    await user.type(within(form).getByLabelText(tl.hours), '20')
    await user.type(within(form).getByLabelText(tl.note), 'Sửa lỗi')
    await user.click(within(form).getByRole('button', { name: tl.submit }))
    expect(await within(form).findByText(tl.dailyLimit)).toBeInTheDocument()
    expect(within(form).getByLabelText(tl.hours)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('dialog', { name: tl.dialogTitle })).toBeInTheDocument()
  })

  it('ghi 1,5 giờ = 90 phút, báo toast và trở về chi tiết', async () => {
    mockAll()
    let body: unknown
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/time-logs`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(makeTimeLog(), { status: 201 })
      }),
    )
    const { user, form } = await openLogDialog()
    await user.type(within(form).getByLabelText(tl.hours), '1,5')
    await user.type(within(form).getByLabelText(tl.note), 'Viết handler và test.')
    await user.click(within(form).getByRole('button', { name: tl.submit }))
    await waitFor(() => {
      expect(body).toMatchObject({ minutes: 90, note: 'Viết handler và test.' })
    })
    expect((body as { workDate: string }).workDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(await screen.findByText(tl.saved)).toBeInTheDocument()
    const detail = await screen.findByRole('dialog', { name: parent.title })
    // Lưu xong: về đúng chi tiết công việc, focus nằm trên nút "Log giờ".
    await waitFor(() => {
      expect(within(detail).getByRole('button', { name: tl.log })).toHaveFocus()
    })
  })

  it('chọn việc con làm đích: gửi vào việc con', async () => {
    mockAll({ subtasks: [makeSubtask({ assignee: ME })] })
    let hit = false
    server.use(
      mock.post(`${API}/api/v1/tasks/s-1/time-logs`, () => {
        hit = true
        return HttpResponse.json(makeTimeLog({ taskId: 's-1' }), { status: 201 })
      }),
    )
    const { user, form } = await openLogDialog()
    const target = within(form).getByLabelText(tl.target)
    await within(form).findByRole('option', { name: tl.targetSubtask('Viết handler đăng nhập') })
    await user.selectOptions(target, 's-1')
    await user.type(within(form).getByLabelText(tl.hours), '2')
    await user.type(within(form).getByLabelText(tl.note), 'Xong handler')
    await user.click(within(form).getByRole('button', { name: tl.submit }))
    await waitFor(() => {
      expect(hit).toBe(true)
    })
  })

  it('việc đã hoàn thành quá 24 giờ: thay form bằng khối khóa', async () => {
    mockAll()
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/time-logs`, () =>
        HttpResponse.json(
          { error: { code: 'TIME_LOG_CLOSED', message: 'Công việc đã đóng.' } },
          { status: 409 },
        ),
      ),
    )
    const { user, form } = await openLogDialog()
    await user.type(within(form).getByLabelText(tl.hours), '1')
    await user.type(within(form).getByLabelText(tl.note), 'Bổ sung')
    await user.click(within(form).getByRole('button', { name: tl.submit }))
    expect(await within(form).findByText(tl.closedTitle)).toBeInTheDocument()
    expect(within(form).queryByLabelText(tl.hours)).not.toBeInTheDocument()
    // Không còn gì để hủy: nút chân hộp là "Đóng", không còn nút gửi.
    expect(within(form).getByRole('button', { name: messages.common.close })).toBeInTheDocument()
    expect(within(form).queryByRole('button', { name: tl.cancelDialog })).not.toBeInTheDocument()
    expect(within(form).queryByRole('button', { name: tl.submit })).not.toBeInTheDocument()
  })
})

describe('Lịch sử Log giờ (CF-08)', () => {
  it('liệt kê log, log của việc con có ghi chú tên việc con', async () => {
    mockAll({
      logs: [
        makeTimeLog(),
        makeTimeLog({
          id: 'tl-2',
          taskId: 's-1',
          taskTitle: 'Viết handler đăng nhập',
          parentId: 't-1',
          minutes: 120,
          note: 'Test handler',
        }),
      ],
    })
    const { dialog } = await openDetail()
    const list = await within(dialog).findByRole('list', { name: tl.listLabel })
    expect(within(list).getByText('Viết handler và test.')).toBeInTheDocument()
    expect(within(list).getByText('1,5h')).toBeInTheDocument()
    expect(within(list).getByText(tl.onSubtask('Viết handler đăng nhập'))).toBeInTheDocument()
  })

  it('trạng thái rỗng khi chưa có log', async () => {
    mockAll()
    const { dialog } = await openDetail()
    expect(await within(dialog).findByText(tl.emptyTitle)).toBeInTheDocument()
    expect(within(dialog).getByText(tl.emptyHint)).toBeInTheDocument()
  })

  it('trạng thái rỗng với người chỉ xem: không mời log giờ', async () => {
    mockAll({ task: makeTask({ ...parent, assignee: { id: 'u-x', name: 'Lê Minh' } }) })
    const { dialog } = await openDetail('ceo')
    expect(await within(dialog).findByText(tl.emptyTitle)).toBeInTheDocument()
    expect(within(dialog).getByText(tl.emptyHintReadOnly)).toBeInTheDocument()
    expect(within(dialog).queryByText(tl.emptyHint)).not.toBeInTheDocument()
  })

  it('chỉ xóa được log của chính mình, có xác nhận', async () => {
    mockAll({
      logs: [
        makeTimeLog(),
        makeTimeLog({ id: 'tl-2', user: { id: 'u-manager', name: 'Trần Bình' }, note: 'Review' }),
      ],
    })
    let deleted = ''
    server.use(
      mock.delete(`${API}/api/v1/time-logs/:id`, ({ params }) => {
        deleted = String(params.id)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, dialog } = await openDetail()
    const list = await within(dialog).findByRole('list', { name: tl.listLabel })
    const buttons = within(list).getAllByRole('button', { name: /^Xóa log giờ/ })
    expect(buttons).toHaveLength(1)
    await user.click(within(list).getByRole('button', { name: /^Xóa log giờ/ }))
    await user.click(within(list).getByRole('button', { name: tl.confirm }))
    await waitFor(() => {
      expect(deleted).toBe('tl-1')
    })
    expect(await screen.findByText(tl.deleted)).toBeInTheDocument()
  })
})

// QA bổ sung — lỗi server khác 409, ghi chú HTML, Member không nhận việc [CF-08].
describe('Log giờ — ca âm và đoán lỗi (QA) [CF-08]', () => {
  it.each([
    [403, 'TIME_LOG_NOT_ALLOWED', 'Bạn không được log giờ cho công việc này.'],
    [422, 'TIME_LOG_DATE_INVALID', 'Ngày làm không hợp lệ.'],
  ])(
    'server trả %i %s: hiện thông báo lỗi trong form, giữ dữ liệu đã nhập [TC_LOG_211]',
    async (status, code, message) => {
      mockAll()
      server.use(
        mock.post(`${API}/api/v1/tasks/t-1/time-logs`, () =>
          HttpResponse.json({ error: { code, message } }, { status }),
        ),
      )
      const { user, form } = await openLogDialog()
      await user.type(within(form).getByLabelText(tl.hours), '1')
      await user.type(within(form).getByLabelText(tl.note), 'Bổ sung')
      await user.click(within(form).getByRole('button', { name: tl.submit }))
      expect(await within(form).findByText(message)).toBeInTheDocument()
      // Không phải khối khóa: form vẫn còn để người dùng sửa lại.
      expect(within(form).queryByText(tl.closedTitle)).not.toBeInTheDocument()
      expect(within(form).getByLabelText(tl.hours)).toHaveValue('1')
      expect(within(form).getByLabelText(tl.note)).toHaveValue('Bổ sung')
    },
  )

  it('ghi chú 501 ký tự: báo lỗi, không gửi [TC_LOG_212]', async () => {
    mockAll()
    let posted = false
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/time-logs`, () => {
        posted = true
        return HttpResponse.json(makeTimeLog(), { status: 201 })
      }),
    )
    const { user, form } = await openLogDialog()
    await user.type(within(form).getByLabelText(tl.hours), '1')
    // Dán thay vì gõ từng phím cho nhanh.
    await user.click(within(form).getByLabelText(tl.note))
    await user.paste('a'.repeat(501))
    await user.click(within(form).getByRole('button', { name: tl.submit }))
    expect(await within(form).findByText(tl.noteTooLong('500'))).toBeInTheDocument()
    expect(posted).toBe(false)
  })

  it('ghi chú chứa HTML hiển thị nguyên văn, không thành thẻ [TC_LOG_213]', async () => {
    const html = '<img src=x onerror="alert(1)"><b>đậm</b>'
    mockAll({ logs: [makeTimeLog({ note: html })] })
    const { dialog } = await openDetail()
    const list = await within(dialog).findByRole('list', { name: tl.listLabel })
    expect(within(list).getByText(html)).toBeInTheDocument()
    expect(list.querySelector('img, b')).toBeNull()
  })

  it('Member không phải người nhận việc: không có nút Log giờ, rỗng dạng chỉ xem [TC_LOG_214]', async () => {
    mockAll({ task: makeTask({ ...parent, assignee: { id: 'u-x', name: 'Lê Minh' } }) })
    const { dialog } = await openDetail('member')
    expect(await within(dialog).findByText(tl.emptyTitle)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: tl.log })).not.toBeInTheDocument()
    expect(within(dialog).getByText(tl.emptyHintReadOnly)).toBeInTheDocument()
  })
})

// Vòng R3 — UI báo trước thay vì đợi server chặn [CF-08].
describe('Log giờ — báo trước khi không ghi được (R3) [CF-08]', () => {
  it('việc đã hoàn thành quá 24 giờ: nút Log giờ và Xóa bị vô hiệu kèm lý do', async () => {
    mockAll({ closed: true, logs: [makeTimeLog()] })
    const { dialog } = await openDetail()
    expect(await within(dialog).findByText(tl.closedReason)).toBeInTheDocument()
    const logButton = within(dialog).getByRole('button', { name: tl.log })
    expect(logButton).toBeDisabled()
    expect(logButton).toHaveAccessibleDescription(tl.closedReason)
    const list = await within(dialog).findByRole('list', { name: tl.listLabel })
    expect(within(list).getByRole('button', { name: /^Xóa log giờ/ })).toBeDisabled()
  })

  it('K1/H6: mở từ Công việc của tôi, dự án đã hoàn thành → ghi chú dự án đóng, Log giờ và Xóa bị khóa kèm lý do', async () => {
    const task = { ...parent, projectStatus: 'completed' as const }
    mockAll({ task, logs: [makeTimeLog()] })
    const { dialog } = await openDetail()
    const status = messages.projects.status.completed
    expect(await within(dialog).findByText(t.detail.projectClosed(status))).toBeInTheDocument()
    const reason = tl.projectClosedReason(status)
    const logButton = within(dialog).getByRole('button', { name: tl.log })
    expect(logButton).toBeDisabled()
    expect(logButton).toHaveAccessibleDescription(reason)
    const list = await within(dialog).findByRole('list', { name: tl.listLabel })
    expect(within(list).getByRole('button', { name: /^Xóa log giờ/ })).toBeDisabled()
  })

  it('việc còn mở: nút Log giờ dùng được, không hiện lý do khóa', async () => {
    mockAll()
    const { dialog } = await openDetail()
    expect(await within(dialog).findByRole('button', { name: tl.log })).toBeEnabled()
    expect(within(dialog).queryByText(tl.closedReason)).not.toBeInTheDocument()
  })

  it('ngày làm trước ngày tạo việc: báo lỗi ngay, không gửi', async () => {
    mockAll()
    let posted = false
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/time-logs`, () => {
        posted = true
        return HttpResponse.json(makeTimeLog(), { status: 201 })
      }),
    )
    const { user, form } = await openLogDialog()
    // parent tạo lúc 2026-11-20T02:00Z → ngày 20/11/2026 giờ Việt Nam.
    const date = within(form).getByLabelText(tl.workDate)
    expect(date).toHaveAttribute('min', '2026-11-20')
    expect(within(form).getByText(tl.dateRangeHint('20/11/2026'))).toBeInTheDocument()
    fireEvent.change(date, { target: { value: '2026-11-19' } })
    await user.type(within(form).getByLabelText(tl.hours), '1')
    await user.type(within(form).getByLabelText(tl.note), 'Bổ sung')
    await user.click(within(form).getByRole('button', { name: tl.submit }))
    expect(await within(form).findByText(tl.dateBeforeCreated('20/11/2026'))).toBeInTheDocument()
    expect(posted).toBe(false)
  })

  it('form chưa nhập gì: Hủy đóng ngay, về chi tiết và focus nút Log giờ', async () => {
    mockAll()
    const { user, form } = await openLogDialog()
    await user.click(within(form).getByRole('button', { name: tl.cancelDialog }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: tl.dialogTitle })).not.toBeInTheDocument()
    })
    const detail = await screen.findByRole('dialog', { name: parent.title })
    expect(within(detail).getByRole('button', { name: tl.log })).toHaveFocus()
  })

  it('form đã nhập: Hủy hỏi bỏ thay đổi, Tiếp tục sửa giữ dữ liệu', async () => {
    mockAll()
    const { user, form } = await openLogDialog()
    await user.type(within(form).getByLabelText(tl.hours), '2')
    await user.click(within(form).getByRole('button', { name: tl.cancelDialog }))
    const asking = await screen.findByRole('dialog', { name: messages.common.discardTitle })
    await user.click(within(asking).getByRole('button', { name: messages.common.keepEditing }))
    const again = await screen.findByRole('dialog', { name: tl.dialogTitle })
    expect(within(again).getByLabelText(tl.hours)).toHaveValue('2')
    await user.click(within(again).getByRole('button', { name: tl.cancelDialog }))
    const asking2 = await screen.findByRole('dialog', { name: messages.common.discardTitle })
    await user.click(within(asking2).getByRole('button', { name: messages.common.discard }))
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: messages.common.discardTitle }),
      ).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('dialog', { name: tl.dialogTitle })).not.toBeInTheDocument()
  })
})

// Sidebar "Giờ của tôi tuần này" nằm ở features/reports: ghi/xóa log mà không làm mới thì số giờ
// đứng yên cho tới khi tải lại trang.
describe('Log giờ làm mới giờ tuần ở sidebar (CF-08, CF-10)', () => {
  function mockWeek() {
    const week = { minutes: 60 }
    server.use(
      mock.get(`${API}/api/v1/me/week-hours`, () =>
        HttpResponse.json({
          from: '2026-12-21',
          to: '2026-12-27',
          loggedMinutes: week.minutes,
          targetMinutes: 2400,
        }),
      ),
    )
    return week
  }
  const tw = messages.reports.week

  it('ghi giờ xong, số giờ tuần đổi mà không tải lại trang', async () => {
    mockAll()
    const week = mockWeek()
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/time-logs`, () => {
        week.minutes = 150
        return HttpResponse.json(makeTimeLog(), { status: 201 })
      }),
    )
    const { user, form } = await openLogDialog()
    expect(screen.getByText(tw.value('1h', '40h'))).toBeInTheDocument()
    await user.type(within(form).getByLabelText(tl.hours), '1,5')
    await user.type(within(form).getByLabelText(tl.note), 'Viết test')
    await user.click(within(form).getByRole('button', { name: tl.submit }))
    expect(await screen.findByText(tw.value('2,5h', '40h'))).toBeInTheDocument()
  })

  it('xóa log xong, số giờ tuần đổi mà không tải lại trang', async () => {
    mockAll({ logs: [makeTimeLog()] })
    const week = mockWeek()
    server.use(
      mock.delete(`${API}/api/v1/time-logs/tl-1`, () => {
        week.minutes = 0
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, dialog } = await openDetail()
    expect(await screen.findByText(tw.value('1h', '40h'))).toBeInTheDocument()
    await user.click(
      await within(dialog).findByRole('button', { name: tl.deleteLabel(ME.name, '26/11/2026') }),
    )
    await user.click(within(dialog).getByRole('button', { name: tl.confirm }))
    expect(await screen.findByText(tw.value('0h', '40h'))).toBeInTheDocument()
  })
})

describe('Log giờ ngay trên dòng việc con (CF-07, CF-08)', () => {
  const ts = t.subtasks
  const SUBS = [
    makeSubtask({ assignee: ME, loggedMinutes: 30 }),
    makeSubtask({ id: 's-2', title: 'Viết test đăng nhập', assignee: ME, loggedMinutes: 0 }),
  ]
  const task = makeTask({ ...parent, subtaskCount: 2 })

  it('mở hộp với việc con chọn sẵn, gửi đúng id; giờ việc con và tổng việc cha đều đổi, focus về nút', async () => {
    mockAll({ task })
    let logged = false
    let body: unknown
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1`, () =>
        HttpResponse.json(logged ? { ...task, actualMinutes: 960 } : task),
      ),
      mock.get(`${API}/api/v1/tasks/t-1/subtasks`, () =>
        HttpResponse.json({
          items: SUBS.map((s) => (s.id === 's-2' && logged ? { ...s, loggedMinutes: 90 } : s)),
        }),
      ),
      mock.post(`${API}/api/v1/tasks/:id/time-logs`, async ({ request, params }) => {
        body = { id: params.id, ...((await request.json()) as object) }
        logged = true
        return HttpResponse.json(makeTimeLog({ taskId: 's-2' }), { status: 201 })
      }),
    )
    const { user, dialog } = await openDetail()
    await user.click(
      await within(dialog).findByRole('button', { name: ts.logTime('Viết test đăng nhập') }),
    )
    const form = await screen.findByRole('dialog', { name: tl.dialogTitle })
    expect(within(form).getByLabelText(tl.target)).toHaveValue('s-2')
    await user.type(within(form).getByLabelText(tl.hours), '1,5')
    await user.type(within(form).getByLabelText(tl.note), 'Viết test')
    await user.click(within(form).getByRole('button', { name: tl.submit }))

    const back = await screen.findByRole('dialog', { name: task.title })
    expect(body).toMatchObject({ id: 's-2', minutes: 90 })
    expect(await within(back).findByText(ts.logged('1,5h'))).toBeInTheDocument()
    expect(within(back).getByText(ts.logged('0,5h'))).toBeInTheDocument()
    expect(await within(back).findByText('16/16h')).toBeInTheDocument()
    expect(
      within(back).getByRole('button', { name: ts.logTime('Viết test đăng nhập') }),
    ).toHaveFocus()
  })

  it('mở rồi Hủy: không hỏi bỏ thay đổi (việc chọn sẵn không tính là đã sửa), focus về đúng nút', async () => {
    mockAll({ task, subtasks: SUBS })
    const { user, dialog } = await openDetail()
    const name = ts.logTime(SUBS[0]?.title ?? '')
    await user.click(await within(dialog).findByRole('button', { name }))
    const form = await screen.findByRole('dialog', { name: tl.dialogTitle })
    await user.click(within(form).getByRole('button', { name: tl.cancelDialog }))
    expect(await screen.findByRole('button', { name })).toHaveFocus()
  })

  const DONE = { id: 'c-3', name: 'Hoàn thành', statusGroup: 'done' as const }

  it('việc con đã xong quá 24 giờ khóa riêng: ẩn nút ở đúng dòng đó, dòng khác vẫn có', async () => {
    const subs = SUBS.map((s) => (s.id === 's-2' ? { ...s, column: DONE } : s))
    mockAll({ task, subtasks: subs })
    let asked = false
    server.use(
      mock.get(`${API}/api/v1/tasks/s-2/time-log-window`, () => {
        asked = true
        return HttpResponse.json({ closed: true })
      }),
    )
    const { dialog } = await openDetail()
    expect(
      await within(dialog).findByRole('button', { name: ts.logTime(SUBS[0]?.title ?? '') }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(asked).toBe(true)
    })
    expect(
      within(dialog).queryByRole('button', { name: ts.logTime('Viết test đăng nhập') }),
    ).not.toBeInTheDocument()
  })

  it('hộp Log giờ: chọn việc con đã khóa thì báo ngay và khóa nút gửi; chọn lại việc cha thì gửi được', async () => {
    const subs = SUBS.map((s) => (s.id === 's-2' ? { ...s, column: DONE } : s))
    mockAll({ task, subtasks: subs })
    server.use(
      mock.get(`${API}/api/v1/tasks/s-2/time-log-window`, () =>
        HttpResponse.json({ closed: true }),
      ),
    )
    const { user, form } = await openLogDialog()
    await within(form).findByRole('option', { name: tl.targetSubtask('Viết test đăng nhập') })
    await user.type(within(form).getByLabelText(tl.hours), '1')
    await user.selectOptions(within(form).getByLabelText(tl.target), 's-2')
    expect(await within(form).findByText(tl.targetClosed)).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: tl.submit })).toBeDisabled()
    // Dữ liệu đã nhập không mất.
    expect(within(form).getByLabelText(tl.hours)).toHaveValue('1')
    await user.selectOptions(within(form).getByLabelText(tl.target), task.id)
    expect(within(form).getByRole('button', { name: tl.submit })).toBeEnabled()
  })

  it('không được log giờ, hoặc việc đã khóa: không thấy nút đồng hồ', async () => {
    const logButtons = (el: HTMLElement) =>
      within(el).queryAllByRole('button', { name: /^Log giờ cho / })
    const other = { id: 'u-x', name: 'Lê Minh' }
    mockAll({ task: { ...task, assignee: other }, subtasks: SUBS })
    const first = await openDetail()
    await within(first.dialog).findByText('Viết test đăng nhập')
    await within(first.dialog).findByText(tl.emptyTitle)
    expect(logButtons(first.dialog)).toHaveLength(0)
    current?.dispose()
    cleanup()

    mockAll({ task, subtasks: SUBS, closed: true })
    const second = await openDetail()
    await within(second.dialog).findByText('Viết test đăng nhập')
    await within(second.dialog).findByText(tl.closedReason)
    expect(logButtons(second.dialog)).toHaveLength(0)
  })
})
