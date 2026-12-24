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

// C1 (thử trên trình duyệt 24/12/2026): Chấp nhận gợi ý không được ghi đè thay đổi của người khác.
const t = messages.tasks
const ts = messages.ai.suggest
const TRANG = { id: 'u-2', name: 'Phạm Thu Trang' }
const HUY = { id: 'u-3', name: 'Đặng Quốc Huy' }

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

async function openSuggestions(initial: Partial<Task> = {}) {
  const db = { task: makeTask({ assignee: null, ...initial }) }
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
    mock.post(`${API}/api/v1/tasks/t-1/ai/suggest-assignees`, () =>
      HttpResponse.json({
        items: [
          { userId: HUY.id, fullName: HUY.name, reason: 'Hợp', activeTasks: 1, weekMinutes: 60 },
        ],
      }),
    ),
    mock.put(`${API}/api/v1/tasks/t-1`, async ({ request }) => {
      const body = (await request.json()) as TaskInput
      puts.push(body)
      db.task = { ...db.task, assignee: HUY, version: db.task.version + 1 }
      return HttpResponse.json(db.task)
    }),
  )
  current = renderApp('/projects/p-1?tab=tasks', 'manager').session
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
  )
  const dialog = await screen.findByRole('dialog')
  await user.click(await within(dialog).findByRole('button', { name: ts.open }))
  const accept = await within(dialog).findByRole('button', { name: ts.acceptFor(HUY.name) })
  const other = (patch: Partial<Task>) => {
    db.task = { ...db.task, ...patch, version: db.task.version + 1 }
  }
  return { db, puts, user, dialog, accept, other }
}

describe('Chấp nhận gợi ý người nhận khi việc vừa có người đổi (CF-12, C1)', () => {
  it('đã có người nhận việc: không ghi đè, báo rõ người nhận mới, giao lại phải mở gợi ý mới', async () => {
    const { puts, user, dialog, accept, other } = await openSuggestions()
    other({ assignee: TRANG })
    await user.click(accept)
    const alert = await within(dialog).findByRole('alert')
    expect(alert).toHaveTextContent(ts.conflict.title)
    const changes = within(alert).getByRole('list', { name: t.form.conflict.listLabel })
    expect(within(changes).getAllByRole('listitem')).toHaveLength(1)
    expect(within(changes).getByText(TRANG.name)).toBeInTheDocument()
    expect(puts).toHaveLength(0)
    expect(screen.queryByText(ts.assigned(HUY.name))).not.toBeInTheDocument()

    // Quản lý đã xem dữ liệu mới và vẫn muốn đổi người: được, vì mốc so sánh là bản mới.
    await user.click(within(dialog).getByRole('button', { name: ts.open }))
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument()
    await user.click(await within(dialog).findByRole('button', { name: ts.acceptFor(HUY.name) }))
    await waitFor(() => {
      expect(puts).toHaveLength(1)
    })
  })

  it('mô tả và Story Point vừa đổi: không ghi, chi tiết hiện bản mới', async () => {
    const { puts, user, dialog, accept, other } = await openSuggestions()
    other({ description: 'Mô tả mới', storyPoint: 8 })
    await user.click(accept)
    const alert = await within(dialog).findByRole('alert')
    expect(within(alert).getByText('Mô tả mới')).toBeInTheDocument()
    expect(within(dialog).getAllByText('Mô tả mới')).toHaveLength(2)
    expect(within(dialog).getByText(t.sp('8'))).toBeInTheDocument()
    expect(puts).toHaveLength(0)
  })

  it('việc vừa hoàn thành: không ghi và nói rõ không đổi được người nhận', async () => {
    const { puts, user, dialog, accept, other } = await openSuggestions()
    other({ column: { id: 'c-4', name: 'Done', statusGroup: 'done' } })
    await user.click(accept)
    expect(await within(dialog).findByText(ts.conflict.done)).toBeInTheDocument()
    expect(puts).toHaveLength(0)
  })

  it('chỉ đổi cột: vẫn giao, chỉ người nhận khác bản trên server', async () => {
    const { db, puts, user, accept, other } = await openSuggestions()
    other({ column: { id: 'c-2', name: 'In Progress', statusGroup: 'in_progress' } })
    const { title, description, storyPoint, dueDate, labels } = db.task
    await user.click(accept)
    expect(await screen.findByText(ts.assigned(HUY.name))).toBeInTheDocument()
    expect(puts).toEqual([
      {
        title,
        description,
        storyPoint,
        dueDate,
        labelIds: labels.map((l) => l.id),
        assigneeId: HUY.id,
      },
    ])
  })

  it('không tải lại được việc: không ghi, báo lỗi, giữ danh sách gợi ý', async () => {
    const { puts, user, dialog, accept } = await openSuggestions()
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'Lỗi máy chủ' } }, { status: 500 }),
      ),
    )
    await user.click(accept)
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    expect(within(dialog).getByRole('list', { name: ts.listLabel })).toBeInTheDocument()
    expect(puts).toHaveLength(0)
  })
})
