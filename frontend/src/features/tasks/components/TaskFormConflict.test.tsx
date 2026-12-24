import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeBoard, makeProject, MEMBERS } from '../../projects/test-data'
import type { Task, TaskInput } from '../model/types'
import { makeTask, page, PROJECT_LABELS } from '../test-data'

// L1 (rà soát 24/12/2026): form Sửa công việc không được ghi đè im lặng thay đổi của người khác.
const t = messages.tasks
const tc = t.form.conflict
const HA = { id: 'u-2', name: 'Đỗ Thu Hà' }

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

/** Máy chủ giả có trạng thái: db.task là bản trên server, puts là các lần ghi. */
function mockServer() {
  const db = { task: makeTask() }
  const puts: TaskInput[] = []
  server.use(
    mock.get(`${API}/api/v1/projects/p-1`, () => HttpResponse.json(makeProject())),
    mock.get(`${API}/api/v1/projects/p-1/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${API}/api/v1/projects/p-1/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${API}/api/v1/projects/p-1/tasks`, () => HttpResponse.json(page([db.task]))),
    mock.get(`${API}/api/v1/projects/p-1/labels`, () =>
      HttpResponse.json({ items: PROJECT_LABELS }),
    ),
    mock.get(`${API}/api/v1/tasks/t-1`, () => HttpResponse.json(db.task)),
    mock.get(`${API}/api/v1/tasks/t-1/subtasks`, () => HttpResponse.json({ items: [] })),
    mock.get(`${API}/api/v1/tasks/t-1/comments`, () => HttpResponse.json(page([]))),
    mock.get(`${API}/api/v1/tasks/t-1/time-logs`, () => HttpResponse.json(page([]))),
    mock.get(`${API}/api/v1/tasks/t-1/reviews`, () => HttpResponse.json({ items: [] })),
    mock.put(`${API}/api/v1/tasks/t-1`, async ({ request }) => {
      const body = (await request.json()) as TaskInput
      puts.push(body)
      db.task = {
        ...db.task,
        title: body.title,
        description: body.description,
        storyPoint: body.storyPoint,
        dueDate: body.dueDate,
        assignee: body.assigneeId === HA.id ? HA : null,
        version: db.task.version + 1,
      }
      return HttpResponse.json(db.task)
    }),
  )
  const other = (patch: Partial<Task>) => {
    db.task = { ...db.task, ...patch, version: db.task.version + 1 }
  }
  return { db, puts, other }
}

async function openEdit() {
  current = renderApp('/projects/p-1?tab=tasks', 'manager').session
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
  )
  const detail = await screen.findByRole('dialog', { name: 'Thiết kế API đăng nhập' })
  await user.click(await within(detail).findByRole('button', { name: t.detail.edit }))
  const form = await screen.findByRole('dialog', { name: t.form.editTitle })
  await within(form).findByRole('option', { name: HA.name })
  return { user, form }
}

const click = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole('button', { name }))

describe('Form Sửa công việc khi việc vừa có người đổi (CF-06, L1)', () => {
  it('Member nhận việc trong lúc Manager sửa tên: không ghi đè, tải mới rồi lưu thì người nhận vẫn còn', async () => {
    const { db, puts, other } = mockServer()
    const { user, form } = await openEdit()
    const title = within(form).getByLabelText(t.form.title)
    await user.clear(title)
    await user.type(title, 'Tên mới')
    other({ assignee: HA })
    await click(user, t.form.save)

    const box = await screen.findByRole('dialog', { name: tc.title })
    expect(puts).toHaveLength(0)
    const changes = within(box).getByRole('list', { name: tc.listLabel })
    expect(within(changes).getAllByRole('listitem')).toHaveLength(1)
    expect(within(changes).getByText(t.form.assignee)).toBeInTheDocument()
    expect(within(changes).getByText(HA.name)).toBeInTheDocument()

    await click(user, tc.reload)
    const again = await screen.findByRole('dialog', { name: t.form.editTitle })
    expect(within(again).getByLabelText(t.form.title)).toHaveValue('Tên mới')
    expect(within(again).getByLabelText(t.form.assignee)).toHaveValue(HA.id)
    await click(user, t.form.save)
    await waitFor(() => {
      expect(puts).toHaveLength(1)
    })
    expect(db.task).toMatchObject({ title: 'Tên mới', assignee: HA })
  })

  it('Quay lại: giữ chữ đang nhập, bấm Lưu lần nữa vẫn chặn', async () => {
    const { puts, other } = mockServer()
    const { user, form } = await openEdit()
    await user.type(within(form).getByLabelText(t.form.title), ' v2')
    other({ dueDate: '2027-01-05' })
    await click(user, t.form.save)
    await screen.findByRole('dialog', { name: tc.title })
    await click(user, tc.back)
    expect(screen.getByLabelText(t.form.title)).toHaveValue('Thiết kế API đăng nhập v2')
    expect(screen.getByLabelText(t.form.dueDate)).toHaveValue('2026-12-15')
    await click(user, t.form.save)
    await screen.findByRole('dialog', { name: tc.title })
    expect(puts).toHaveLength(0)
  })

  // Chrome thật: nút "Tải dữ liệu mới" bị React đổi tại chỗ thành nút Lưu (type=submit) giữa lúc bấm
  // nên form tự gửi. jsdom không gửi, vì vậy kiểm hai nút không dùng chung một phần tử DOM.
  it('bấm Tải dữ liệu mới không biến thành bấm Lưu', async () => {
    const { other } = mockServer()
    const { user, form } = await openEdit()
    await user.type(within(form).getByLabelText(t.form.title), ' v2')
    const save = screen.getByRole('button', { name: t.form.save })
    other({ assignee: HA })
    await user.click(save)
    const reload = await screen.findByRole('button', { name: tc.reload })
    expect(reload).not.toBe(save)
    await user.click(reload)
    expect(await screen.findByRole('button', { name: t.form.save })).not.toBe(reload)
  })

  it('cả hai cùng sửa mô tả: báo rõ, tải mới vẫn giữ chữ người dùng nhập và nhắc so lại', async () => {
    const { puts, other } = mockServer()
    const { user, form } = await openEdit()
    const desc = within(form).getByLabelText(t.form.description)
    await user.clear(desc)
    await user.type(desc, 'Mô tả của tôi')
    other({ description: 'Mô tả của người khác' })
    await click(user, t.form.save)
    const box = await screen.findByRole('dialog', { name: tc.title })
    expect(within(box).getByText('Mô tả của người khác')).toBeInTheDocument()
    expect(within(box).getByText(tc.alsoEdited(t.form.description))).toBeInTheDocument()
    await click(user, tc.reload)
    expect(await screen.findByText(tc.kept(t.form.description))).toBeInTheDocument()
    expect(screen.getByLabelText(t.form.description)).toHaveValue('Mô tả của tôi')
    expect(puts).toHaveLength(0)
  })

  it('chỉ đổi thứ không nằm trong form (kéo sang cột khác): lưu bình thường', async () => {
    const { puts, other } = mockServer()
    const { user, form } = await openEdit()
    await user.type(within(form).getByLabelText(t.form.title), ' v2')
    other({ column: { id: 'c-2', name: 'In Progress', statusGroup: 'in_progress' } })
    await click(user, t.form.save)
    await waitFor(() => {
      expect(puts).toHaveLength(1)
    })
  })

  it('việc vừa hoàn thành khi đang đổi hạn: báo rõ, tải mới thì bỏ phần bị khóa, vẫn lưu được tên', async () => {
    const { db, puts, other } = mockServer()
    const { user, form } = await openEdit()
    await user.type(within(form).getByLabelText(t.form.title), ' v2')
    const due = within(form).getByLabelText(t.form.dueDate)
    await user.clear(due)
    await user.type(due, '2026-12-10')
    other({ column: { id: 'c-4', name: 'Done', statusGroup: 'done' } })
    await click(user, t.form.save)
    const box = await screen.findByRole('dialog', { name: tc.title })
    expect(within(box).getByText(tc.locked(t.form.dueDate))).toBeInTheDocument()
    expect(within(box).queryByRole('list', { name: tc.listLabel })).not.toBeInTheDocument()
    expect(puts).toHaveLength(0)

    await click(user, tc.reload)
    expect(await screen.findByLabelText(t.form.dueDate)).toHaveAttribute('readonly')
    expect(screen.getByLabelText(t.form.dueDate)).toHaveValue('2026-12-15')
    await click(user, t.form.save)
    await waitFor(() => {
      expect(puts).toHaveLength(1)
    })
    expect(db.task).toMatchObject({ title: 'Thiết kế API đăng nhập v2', dueDate: '2026-12-15' })
  })

  it('không tải lại được việc: không ghi, báo lỗi, giữ chữ đang nhập', async () => {
    const { puts } = mockServer()
    const { user, form } = await openEdit()
    await user.type(within(form).getByLabelText(t.form.title), ' v2')
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'Lỗi máy chủ' } }, { status: 500 }),
      ),
    )
    await click(user, t.form.save)
    expect(await within(form).findByText('Lỗi máy chủ')).toBeInTheDocument()
    expect(within(form).getByLabelText(t.form.title)).toHaveValue('Thiết kế API đăng nhập v2')
    expect(puts).toHaveLength(0)
  })
})
