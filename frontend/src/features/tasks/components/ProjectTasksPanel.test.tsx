import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import type { Project } from '@/features/projects'
import { formatDate, formatNumber, overdueDays } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeBoard, makeProject, MEMBERS } from '../../projects/test-data'
import { todayValue } from '../model/timeLogForm'
import type { Task, TaskInput } from '../model/types'
import { LABELS, makeTask, page, PROJECT_LABELS } from '../test-data'

const t = messages.tasks
const PATH = '/projects/p-1?tab=tasks'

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

function mockProject(
  tasks: Task[],
  queries: URLSearchParams[] = [],
  project: Partial<Project> = {},
) {
  server.use(
    mock.get(`${API}/api/v1/projects/p-1`, () => HttpResponse.json(makeProject(project))),
    mock.get(`${API}/api/v1/projects/p-1/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${API}/api/v1/projects/p-1/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${API}/api/v1/projects/p-1/tasks`, ({ request }) => {
      queries.push(new URL(request.url).searchParams)
      return HttpResponse.json(page(tasks))
    }),
    mock.get(`${API}/api/v1/projects/p-1/labels`, () =>
      HttpResponse.json({ items: PROJECT_LABELS }),
    ),
    mock.get(`${API}/api/v1/settings`, () =>
      HttpResponse.json({ storyPointHours: 4, updatedAt: '2026-11-20T02:00:00Z' }),
    ),
  )
  return queries
}

describe('Tab Công việc của dự án (CF-06)', () => {
  it('hiện bảng công việc: cột, Story Point, giờ ước tính, hạn chót, nhãn', async () => {
    mockProject([makeTask()])
    setup('manager')
    const table = await screen.findByRole('table', { name: t.list.tableLabel })
    expect(
      within(table).getByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
    ).toBeInTheDocument()
    expect(within(table).getByText('Backlog')).toBeInTheDocument()
    expect(within(table).getByText('5 SP')).toBeInTheDocument()
    expect(within(table).getByText('20h')).toBeInTheDocument()
    expect(within(table).getByText('15/12/2026')).toBeInTheDocument()
    expect(within(table).getByText('Backend')).toBeInTheDocument()
    expect(within(table).getByText(t.detail.unassigned)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.list.add })).toBeInTheDocument()
  })

  it.each<Role>(['member', 'ceo'])('%s không thấy nút Tạo công việc', async (role) => {
    mockProject([makeTask()])
    setup(role)
    await screen.findByRole('table', { name: t.list.tableLabel })
    expect(screen.queryByRole('button', { name: t.list.add })).not.toBeInTheDocument()
  })

  it('lọc theo nhóm trạng thái, người nhận "Chưa giao" và nhãn gửi đúng query', async () => {
    const queries = mockProject([makeTask()])
    setup('member')
    await screen.findByRole('table', { name: t.list.tableLabel })
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText(t.list.filterGroup), 'todo')
    await user.selectOptions(screen.getByLabelText(t.list.filterAssignee), 'none')
    await user.selectOptions(screen.getByLabelText(t.list.filterLabel), 'l-1')
    await waitFor(() => {
      const q = queries.at(-1)
      expect(q?.get('statusGroup')).toBe('todo')
      expect(q?.get('unassigned')).toBe('true')
      expect(q?.get('labelId')).toBe('l-1')
      expect(q?.get('page')).toBe('1')
    })
  })

  it('rỗng: Manager thấy hướng dẫn tạo việc', async () => {
    mockProject([])
    setup('manager')
    expect(await screen.findByText(t.list.emptyTitle)).toBeInTheDocument()
    expect(screen.getByText(t.list.emptyHintManager)).toBeInTheDocument()
  })

  it('rỗng: Member thấy "Dự án chưa có công việc" và liên kết Xem công việc của tôi', async () => {
    mockProject([])
    setup('member')
    expect(await screen.findByText(t.list.emptyTitle)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: t.list.viewMine })).toHaveAttribute('href', '/my-tasks')
    expect(screen.queryByRole('button', { name: t.list.add })).not.toBeInTheDocument()
  })

  it('form tạo việc: danh mục nhãn lỗi tải thì báo rõ, vẫn gửi được form', async () => {
    mockProject([])
    server.use(
      mock.get(`${API}/api/v1/projects/p-1/labels`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    setup('manager')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: t.list.add }))
    const dialog = await screen.findByRole('dialog', { name: t.form.createTitle })
    expect(await within(dialog).findByText(t.form.labelsError)).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: t.form.create })).toBeEnabled()
  })

  it('form tạo việc: ô chọn nhãn chia 2 nhóm — nhãn chung và nhãn dự án', async () => {
    mockProject([])
    setup('manager')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: t.list.add }))
    const dialog = await screen.findByRole('dialog', { name: t.form.createTitle })
    const company = await within(dialog).findByRole('group', { name: t.labels.groupCompany })
    const own = within(dialog).getByRole('group', { name: t.labels.groupProject })
    expect(within(company).getByRole('checkbox', { name: 'Backend' })).toBeInTheDocument()
    expect(within(company).getByRole('checkbox', { name: 'Frontend' })).toBeInTheDocument()
    expect(within(company).queryByRole('checkbox', { name: 'VNPay' })).not.toBeInTheDocument()
    expect(within(own).getByRole('checkbox', { name: 'VNPay' })).toBeInTheDocument()
    expect(within(own).queryByRole('checkbox', { name: 'Backend' })).not.toBeInTheDocument()
  })

  it('form tạo việc: dự án chưa có nhãn riêng thì không hiện nhóm Nhãn dự án', async () => {
    mockProject([])
    server.use(
      mock.get(`${API}/api/v1/projects/p-1/labels`, () => HttpResponse.json({ items: LABELS })),
    )
    setup('manager')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: t.list.add }))
    const dialog = await screen.findByRole('dialog', { name: t.form.createTitle })
    expect(
      await within(dialog).findByRole('group', { name: t.labels.groupCompany }),
    ).toBeInTheDocument()
    expect(
      within(dialog).queryByRole('group', { name: t.labels.groupProject }),
    ).not.toBeInTheDocument()
  })

  it('lọc theo nhãn riêng của dự án gửi đúng labelId', async () => {
    const queries = mockProject([makeTask()])
    setup('manager')
    await screen.findByRole('table', { name: t.list.tableLabel })
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText(t.list.filterLabel), 'l-3')
    await waitFor(() => {
      expect(queries.at(-1)?.get('labelId')).toBe('l-3')
    })
  })

  it('lỗi tải hiện mã lỗi và nút Thử lại', async () => {
    mockProject([])
    server.use(
      mock.get(`${API}/api/v1/projects/p-1/tasks`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    setup('manager')
    expect(await screen.findByText(t.list.loadError)).toBeInTheDocument()
    expect(screen.getByText('INTERNAL', { exact: false })).toBeInTheDocument()
  })

  it('Manager tạo công việc: gửi đúng body và hiện toast', async () => {
    mockProject([])
    let body: TaskInput | undefined
    server.use(
      mock.post(`${API}/api/v1/projects/p-1/tasks`, async ({ request }) => {
        body = (await request.json()) as TaskInput
        return HttpResponse.json(makeTask({ id: 't-9', title: body.title }), { status: 201 })
      }),
    )
    setup('manager')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: t.list.add }))
    const dialog = await screen.findByRole('dialog', { name: t.form.createTitle })
    await user.type(within(dialog).getByLabelText(t.form.title), '  Viết API nhận việc  ')
    await user.selectOptions(within(dialog).getByLabelText(t.form.storyPoint), '8')
    expect(within(dialog).getByText(t.form.estimateHint('32h', '4h'))).toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText(t.form.assignee), 'u-2')
    await user.click(within(dialog).getByRole('checkbox', { name: 'Frontend' }))
    await user.click(within(dialog).getByRole('button', { name: t.form.create }))
    await waitFor(() => {
      expect(body).toEqual({
        title: 'Viết API nhận việc',
        description: '',
        storyPoint: 8,
        assigneeId: 'u-2',
        dueDate: null,
        labelIds: ['l-2'],
      })
    })
    expect(await screen.findByText(t.form.created)).toBeInTheDocument()
  })

  it('tên trống báo lỗi ngay, không gửi request', async () => {
    mockProject([])
    let called = false
    server.use(
      mock.post(`${API}/api/v1/projects/p-1/tasks`, () => {
        called = true
        return HttpResponse.json(makeTask())
      }),
    )
    setup('manager')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: t.list.add }))
    const dialog = await screen.findByRole('dialog', { name: t.form.createTitle })
    await user.click(within(dialog).getByRole('button', { name: t.form.create }))
    expect(await within(dialog).findByText(t.form.titleRequired)).toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('lỗi người nhận từ server gắn vào ô Người nhận', async () => {
    mockProject([])
    server.use(
      mock.post(`${API}/api/v1/projects/p-1/tasks`, () =>
        HttpResponse.json(
          { error: { code: 'TASK_ASSIGNEE_INVALID', message: 'Người nhận không thuộc dự án.' } },
          { status: 422 },
        ),
      ),
    )
    setup('manager')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: t.list.add }))
    const dialog = await screen.findByRole('dialog', { name: t.form.createTitle })
    await user.type(within(dialog).getByLabelText(t.form.title), 'Việc A')
    await user.click(within(dialog).getByRole('button', { name: t.form.create }))
    expect(await within(dialog).findByText('Người nhận không thuộc dự án.')).toBeInTheDocument()
    expect(within(dialog).getByLabelText(t.form.assignee)).toHaveAttribute('aria-invalid', 'true')
  })

  it('tên việc được cắt và gộp khoảng trắng trước khi gửi', async () => {
    mockProject([])
    let body: TaskInput | undefined
    server.use(
      mock.post(`${API}/api/v1/projects/p-1/tasks`, async ({ request }) => {
        body = (await request.json()) as TaskInput
        return HttpResponse.json(makeTask({ id: 't-9', title: body.title }), { status: 201 })
      }),
    )
    setup('manager')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: t.list.add }))
    const dialog = await screen.findByRole('dialog', { name: t.form.createTitle })
    await user.type(within(dialog).getByLabelText(t.form.title), '  Viết   API    nhận việc ')
    await user.click(within(dialog).getByRole('button', { name: t.form.create }))
    await waitFor(() => {
      expect(body?.title).toBe('Viết API nhận việc')
    })
  })

  it('form tạo việc nhập dở mà Hủy thì hỏi "Bỏ thay đổi chưa lưu?"', async () => {
    mockProject([makeTask()])
    setup('manager')
    const user = userEvent.setup()
    const common = messages.common
    await screen.findByRole('table', { name: t.list.tableLabel })

    // Chưa nhập gì: đóng luôn, không hỏi.
    await user.click(screen.getByRole('button', { name: t.list.add }))
    let dialog = within(await screen.findByRole('dialog', { name: t.form.createTitle }))
    await user.click(dialog.getByRole('button', { name: common.cancel }))
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(screen.getByRole('button', { name: t.list.add }))
    dialog = within(await screen.findByRole('dialog', { name: t.form.createTitle }))
    await user.type(dialog.getByLabelText(t.form.title), 'Việc dở')
    await user.click(dialog.getByRole('button', { name: common.cancel }))
    const ask = within(await screen.findByRole('dialog', { name: common.discardTitle }))
    await user.click(ask.getByRole('button', { name: common.keepEditing }))
    dialog = within(await screen.findByRole('dialog', { name: t.form.createTitle }))
    expect(dialog.getByLabelText(t.form.title)).toHaveValue('Việc dở')

    await user.click(dialog.getByRole('button', { name: common.cancel }))
    const again = within(await screen.findByRole('dialog', { name: common.discardTitle }))
    await user.click(again.getByRole('button', { name: common.discard }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('việc chưa xong quá hạn hiện "Quá hạn N ngày"; việc đã ở nhóm hoàn thành thì không', async () => {
    const past = '2026-01-05'
    mockProject([
      makeTask({ id: 't-1', title: 'Việc trễ', dueDate: past }),
      makeTask({
        id: 't-2',
        title: 'Việc đã xong',
        dueDate: past,
        column: { id: 'c-9', name: 'Done', statusGroup: 'done' },
      }),
    ])
    setup('manager')
    const table = await screen.findByRole('table', { name: t.list.tableLabel })
    const text = messages.kanban.overdue(formatNumber(overdueDays(past)))
    expect(within(table).getAllByText(text)).toHaveLength(1)
    const lateRow = within(table).getByRole('button', { name: t.list.open('Việc trễ') })
    expect(lateRow.closest('tr')).toHaveTextContent(text)
  })
})

describe('Dự án đã đóng (Hoàn thành / Đã hủy)', () => {
  it.each(['completed', 'cancelled'] as const)(
    '%s: Manager không thấy Tạo công việc, có dòng giải thích; chi tiết không có nút Sửa',
    async (status) => {
      const task = makeTask()
      mockProject([task], [], { status })
      server.use(mock.get(`${API}/api/v1/tasks/${task.id}`, () => HttpResponse.json(task)))
      setup('manager')
      const note = t.detail.projectClosed(messages.projects.status[status])
      const table = await screen.findByRole('table', { name: t.list.tableLabel })
      expect(screen.getByText(note)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: t.list.add })).not.toBeInTheDocument()

      const user = userEvent.setup()
      await user.click(within(table).getByRole('button', { name: t.list.open(task.title) }))
      const dialog = await screen.findByRole('dialog', { name: task.title })
      expect(await within(dialog).findByText(note)).toBeInTheDocument()
      expect(within(dialog).queryByRole('button', { name: t.detail.edit })).not.toBeInTheDocument()
      // H6: log giờ bị khóa kèm lý do nêu trạng thái dự án (không đợi server trả PROJECT_CLOSED).
      const reason = t.timeLog.projectClosedReason(messages.projects.status[status])
      const logButton = within(dialog).getByRole('button', { name: t.timeLog.log })
      expect(logButton).toBeDisabled()
      expect(logButton).toHaveAccessibleDescription(reason)
    },
  )
})

describe('Chi tiết công việc (CF-06)', () => {
  function mockDetail(task: Task) {
    server.use(mock.get(`${API}/api/v1/tasks/${task.id}`, () => HttpResponse.json(task)))
  }

  it('mở chi tiết từ bảng: hiện thông tin và mục giờ làm thực tế', async () => {
    const task = makeTask({ description: 'Đăng nhập bằng email + mật khẩu.' })
    mockProject([task])
    mockDetail(task)
    setup('ceo')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    expect(await within(dialog).findByText('Đăng nhập bằng email + mật khẩu.')).toBeInTheDocument()
    expect(within(dialog).getByText('Trần Bình')).toBeInTheDocument()
    expect(within(dialog).getByText(t.timeLog.title)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: t.detail.edit })).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: t.detail.claim })).not.toBeInTheDocument()
  })

  it('Member nhận việc chưa giao ở nhóm Chưa làm', async () => {
    const task = makeTask()
    mockProject([task])
    mockDetail(task)
    let claimed = false
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/claim`, () => {
        claimed = true
        return HttpResponse.json(makeTask({ assignee: { id: 'u-member', name: 'Đỗ Thu Hà' } }))
      }),
    )
    setup('member')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    await user.click(await within(dialog).findByRole('button', { name: t.detail.claim }))
    await waitFor(() => {
      expect(claimed).toBe(true)
    })
    expect(await screen.findByText(t.detail.claimed)).toBeInTheDocument()
    expect(await within(dialog).findByText('Đỗ Thu Hà')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: t.detail.claim })).not.toBeInTheDocument()
  })

  it('không hiện Nhận việc khi việc đã có người nhận hoặc không ở nhóm Chưa làm', async () => {
    const task = makeTask({
      column: { id: 'c-2', name: 'In Progress', statusGroup: 'in_progress' },
    })
    mockProject([task])
    mockDetail(task)
    setup('member')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    await within(dialog).findByText(t.timeLog.title)
    expect(within(dialog).queryByRole('button', { name: t.detail.claim })).not.toBeInTheDocument()
  })

  it('nhận việc bị người khác nhận trước: hiện lỗi trong hộp thoại', async () => {
    const task = makeTask()
    mockProject([task])
    mockDetail(task)
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/claim`, () =>
        HttpResponse.json(
          { error: { code: 'TASK_ALREADY_ASSIGNED', message: 'Công việc đã có người nhận.' } },
          { status: 409 },
        ),
      ),
    )
    setup('member')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
    )
    const dialog = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    await user.click(await within(dialog).findByRole('button', { name: t.detail.claim }))
    expect(await within(dialog).findByText('Công việc đã có người nhận.')).toBeInTheDocument()
  })

  it('Manager phụ trách sửa công việc: điền sẵn giá trị và gửi PUT', async () => {
    const task = makeTask()
    mockProject([task])
    mockDetail(task)
    let body: TaskInput | undefined
    server.use(
      mock.put(`${API}/api/v1/tasks/t-1`, async ({ request }) => {
        body = (await request.json()) as TaskInput
        return HttpResponse.json(makeTask({ title: body.title }))
      }),
    )
    setup('manager')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
    )
    const detail = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    await user.click(await within(detail).findByRole('button', { name: t.detail.edit }))
    const form = await screen.findByRole('dialog', { name: t.form.editTitle })
    const title = within(form).getByLabelText(t.form.title)
    expect(title).toHaveValue('Thiết kế API đăng nhập')
    expect(within(form).getByLabelText(t.form.storyPoint)).toHaveValue('5')
    expect(within(form).getByRole('checkbox', { name: 'Backend' })).toBeChecked()
    await user.clear(title)
    await user.type(title, 'Thiết kế API đăng nhập v2')
    await user.click(within(form).getByRole('button', { name: t.form.save }))
    await waitFor(() => {
      expect(body).toEqual({
        title: 'Thiết kế API đăng nhập v2',
        description: 'Endpoint đăng nhập + refresh token.',
        storyPoint: 5,
        assigneeId: null,
        dueDate: '2026-12-15',
        labelIds: ['l-1'],
      })
    })
    expect(await screen.findByText(t.form.updated)).toBeInTheDocument()
  })

  it.each([
    ['todo', 'Backlog', false],
    ['in_progress', 'Chờ nghiệm thu', false],
    ['done', 'Done', true],
  ] as const)(
    'Story Point sửa được trước Done, khóa khi đã hoàn thành (nhóm %s)',
    async (statusGroup, name, locked) => {
      const task = makeTask({ column: { id: 'c-x', name, statusGroup } })
      mockProject([task])
      mockDetail(task)
      setup('manager')
      const user = userEvent.setup()
      await user.click(
        await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
      )
      const detail = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
      await user.click(await within(detail).findByRole('button', { name: t.detail.edit }))
      const form = await screen.findByRole('dialog', { name: t.form.editTitle })
      const sp = within(form).getByLabelText(t.form.storyPoint)
      const assignee = within(form).getByLabelText(t.form.assignee)
      const due = within(form).getByLabelText(t.form.dueDate)
      if (locked) {
        expect(sp).toBeDisabled()
        expect(within(form).getByText(t.form.storyPointLocked)).toBeInTheDocument()
        // GV7/GV8: người nhận và hạn chót khóa kèm lý do.
        expect(assignee).toBeDisabled()
        expect(assignee).toHaveAccessibleDescription(t.form.assigneeLocked)
        expect(due).toHaveAttribute('readonly')
        expect(due).toHaveAccessibleDescription(t.form.dueDateLocked)
      } else {
        expect(sp).toBeEnabled()
        expect(within(form).queryByText(t.form.storyPointLocked)).not.toBeInTheDocument()
        expect(assignee).toBeEnabled()
        expect(due).not.toHaveAttribute('readonly')
        expect(within(form).queryByText(t.form.assigneeLocked)).not.toBeInTheDocument()
        expect(within(form).queryByText(t.form.dueDateLocked)).not.toBeInTheDocument()
      }
    },
  )

  it('server trả TASK_ASSIGNEE_LOCKED thì lỗi hiện dưới ô người nhận', async () => {
    const task = makeTask()
    mockProject([task])
    mockDetail(task)
    server.use(
      mock.put(`${API}/api/v1/tasks/t-1`, () =>
        HttpResponse.json(
          { error: { code: 'TASK_ASSIGNEE_LOCKED', message: 'Không đổi được người nhận.' } },
          { status: 409 },
        ),
      ),
    )
    setup('manager')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
    )
    const detail = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
    await user.click(await within(detail).findByRole('button', { name: t.detail.edit }))
    const form = await screen.findByRole('dialog', { name: t.form.editTitle })
    await user.click(within(form).getByRole('button', { name: t.form.save }))
    expect(await within(form).findByText('Không đổi được người nhận.')).toBeInTheDocument()
    expect(within(form).getByLabelText(t.form.assignee)).toHaveAttribute('aria-invalid', 'true')
  })

  describe('Cảnh báo hạn bất thường, không chặn (H2/H3)', () => {
    async function openEdit(project: Partial<Project>, onPut: (b: TaskInput) => void) {
      const task = makeTask()
      mockProject([task], [], project)
      mockDetail(task)
      server.use(
        mock.put(`${API}/api/v1/tasks/t-1`, async ({ request }) => {
          onPut((await request.json()) as TaskInput)
          return HttpResponse.json(task)
        }),
      )
      setup('manager')
      const user = userEvent.setup()
      await user.click(
        await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
      )
      const detail = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
      await user.click(await within(detail).findByRole('button', { name: t.detail.edit }))
      const form = await screen.findByRole('dialog', { name: t.form.editTitle })
      return { user, form, due: within(form).getByLabelText(t.form.dueDate) }
    }

    it('hạn đã qua: hiện cảnh báo nêu hôm nay, vẫn lưu được', async () => {
      let body: TaskInput | undefined
      const { user, form, due } = await openEdit({ endDate: null }, (b) => {
        body = b
      })
      await user.clear(due)
      await user.type(due, '2020-01-06')
      const today = formatDate(todayValue()) ?? ''
      expect(due).toHaveAccessibleDescription(t.form.duePast(today))
      await user.click(within(form).getByRole('button', { name: t.form.save }))
      await waitFor(() => {
        expect(body?.dueDate).toBe('2020-01-06')
      })
    })

    it('hạn sau ngày kết thúc dự án: cảnh báo nêu ngày kết thúc', async () => {
      const { user, due } = await openEdit({ endDate: '2099-01-31' }, () => {})
      await user.clear(due)
      await user.type(due, '2099-02-15')
      expect(due).toHaveAccessibleDescription(t.form.dueAfterProjectEnd('31/01/2099'))
    })

    it('không đổi hạn thì không cảnh báo', async () => {
      const { form } = await openEdit({ endDate: '2000-01-01' }, () => {})
      expect(within(form).queryByText(/Hạn chót sau ngày kết thúc/)).not.toBeInTheDocument()
    })
  })

  describe('Gia hạn bắt buộc lý do (CF-06)', () => {
    async function openEdit(onPut: (b: TaskInput) => Response) {
      const task = makeTask()
      mockProject([task])
      mockDetail(task)
      server.use(
        mock.put(`${API}/api/v1/tasks/t-1`, async ({ request }) =>
          onPut((await request.json()) as TaskInput),
        ),
      )
      setup('manager')
      const user = userEvent.setup()
      await user.click(
        await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
      )
      const detail = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
      await user.click(await within(detail).findByRole('button', { name: t.detail.edit }))
      const form = await screen.findByRole('dialog', { name: t.form.editTitle })
      const due = within(form).getByLabelText(t.form.dueDate)
      return { user, form, due }
    }

    it('lùi hạn mà chưa nhập lý do thì chặn, nhập rồi gửi kèm dueDateReason', async () => {
      let body: TaskInput | undefined
      const { user, form, due } = await openEdit((b) => {
        body = b
        return HttpResponse.json(makeTask())
      })
      expect(within(form).queryByLabelText(t.form.dueDateReason)).not.toBeInTheDocument()
      await user.clear(due)
      await user.type(due, '2026-12-20')
      const reason = within(form).getByLabelText(t.form.dueDateReason)
      await user.click(within(form).getByRole('button', { name: t.form.save }))
      expect(await within(form).findByText(t.form.dueDateReasonRequired)).toBeInTheDocument()
      expect(body).toBeUndefined()
      await user.type(reason, 'Khách hàng đổi yêu cầu')
      await user.click(within(form).getByRole('button', { name: t.form.save }))
      await waitFor(() => {
        expect(body?.dueDate).toBe('2026-12-20')
        expect(body?.dueDateReason).toBe('Khách hàng đổi yêu cầu')
      })
    })

    it('kéo hạn sớm lên thì không cần lý do', async () => {
      let body: TaskInput | undefined
      const { user, form, due } = await openEdit((b) => {
        body = b
        return HttpResponse.json(makeTask())
      })
      await user.clear(due)
      await user.type(due, '2026-12-10')
      expect(within(form).queryByLabelText(t.form.dueDateReason)).not.toBeInTheDocument()
      await user.click(within(form).getByRole('button', { name: t.form.save }))
      await waitFor(() => {
        expect(body?.dueDate).toBe('2026-12-10')
      })
      expect(body).not.toHaveProperty('dueDateReason')
    })

    it('lỗi 422 TASK_DUE_DATE_REASON_REQUIRED gắn vào ô lý do', async () => {
      const { user, form, due } = await openEdit(() =>
        HttpResponse.json(
          { error: { code: 'TASK_DUE_DATE_REASON_REQUIRED', message: 'Gia hạn cần lý do.' } },
          { status: 422 },
        ),
      )
      await user.clear(due)
      await user.type(due, '2026-12-31')
      await user.type(within(form).getByLabelText(t.form.dueDateReason), '   x')
      await user.click(within(form).getByRole('button', { name: t.form.save }))
      expect(await within(form).findByText('Gia hạn cần lý do.')).toBeInTheDocument()
    })
  })
})
