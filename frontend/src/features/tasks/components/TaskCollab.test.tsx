import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { makeBoard } from '@/features/projects/test-data'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import type { Comment, Task } from '../model/types'
import { makeComment, makeSubtask, makeTask, page } from '../test-data'

// CF-07 — việc con và bình luận trong hộp chi tiết công việc (mở từ "Công việc của tôi").
const t = messages.tasks
const ts = t.subtasks
const tc = t.comments

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

const ME = { id: 'u-member', name: 'Đỗ Thu Hà' }
const parent = makeTask({
  assignee: ME,
  column: { id: 'c-2', name: 'In Progress', statusGroup: 'in_progress' },
})

interface Mocks {
  task?: Task
  subtasks?: Task[]
  comments?: Comment[]
}

function mockAll({ task = parent, subtasks = [], comments = [] }: Mocks = {}) {
  server.use(
    mock.get(`${API}/api/v1/me/tasks`, () => HttpResponse.json(page([task]))),
    mock.get(`${API}/api/v1/me/wip`, () => HttpResponse.json({ count: 1 })),
    mock.get(`${API}/api/v1/tasks/${task.id}`, () => HttpResponse.json(task)),
    mock.get(`${API}/api/v1/projects/p-1/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${API}/api/v1/tasks/${task.id}/subtasks`, () =>
      HttpResponse.json({ items: subtasks }),
    ),
    mock.get(`${API}/api/v1/tasks/${task.id}/comments`, () => HttpResponse.json(page(comments))),
  )
}

async function openDetail(role: Role = 'member', title = parent.title) {
  const r = renderApp('/my-tasks', role)
  current = r.session
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: t.list.open(title) }))
  const dialog = await screen.findByRole('dialog')
  return { user, dialog }
}

describe('Công việc con trong chi tiết công việc (CF-07)', () => {
  it('hiện danh sách con và tiến độ số con đã xong', async () => {
    mockAll({
      subtasks: [
        makeSubtask({ assignee: ME }),
        makeSubtask({
          id: 's-2',
          title: 'Viết test đăng nhập',
          assignee: ME,
          column: { id: 'c-3', name: 'Done', statusGroup: 'done' },
        }),
      ],
    })
    const { dialog } = await openDetail()
    const list = await within(dialog).findByRole('list', { name: ts.listLabel })
    expect(within(list).getByText('Viết handler đăng nhập')).toBeInTheDocument()
    expect(within(list).getByText('Viết test đăng nhập')).toBeInTheDocument()
    expect(within(dialog).getByText(ts.progress('1', '2'))).toBeInTheDocument()
  })

  it('trạng thái rỗng khi chưa có việc con', async () => {
    mockAll()
    const { dialog } = await openDetail()
    expect(await within(dialog).findByText(ts.emptyTitle)).toBeInTheDocument()
  })

  it('người nhận việc cha thêm việc con — gửi POST, báo toast, không có Story Point', async () => {
    mockAll()
    let body: unknown
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/subtasks`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(makeSubtask({ title: 'Viết migration' }), { status: 201 })
      }),
    )
    const { user, dialog } = await openDetail()
    await user.click(await within(dialog).findByRole('button', { name: ts.add }))
    await user.click(within(dialog).getByRole('button', { name: ts.save }))
    expect(await within(dialog).findByText(ts.titleRequired)).toBeInTheDocument()

    // Tên được cắt và gộp khoảng trắng như backend.
    await user.type(within(dialog).getByLabelText(ts.addTitle), '  Viết    migration  ')
    await user.click(within(dialog).getByRole('button', { name: ts.save }))
    expect(await screen.findByText(ts.created)).toBeInTheDocument()
    expect(body).toEqual({ title: 'Viết migration', description: '' })
  })

  it('chuyển cột việc con của mình qua ô chọn', async () => {
    mockAll({ subtasks: [makeSubtask({ assignee: ME })] })
    let body: unknown
    server.use(
      mock.post(`${API}/api/v1/subtasks/s-1/move`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(makeSubtask({ assignee: ME }))
      }),
    )
    const { user, dialog } = await openDetail()
    const select = await within(dialog).findByLabelText(ts.column('Viết handler đăng nhập'))
    await user.selectOptions(select, 'c-3')
    expect(await screen.findByText(ts.moved)).toBeInTheDocument()
    expect(body).toEqual({ columnId: 'c-3' })
  })

  describe('Checklist việc con', () => {
    const DONE = { id: 'c-3', name: 'Done', statusGroup: 'done' as const }

    function captureMove(reply: Task) {
      const sent: { body: unknown } = { body: undefined }
      server.use(
        mock.post(`${API}/api/v1/subtasks/s-1/move`, async ({ request }) => {
          sent.body = await request.json()
          return HttpResponse.json(reply)
        }),
      )
      return sent
    }

    it('tick chuyển việc con sang cột hoàn thành đầu tiên', async () => {
      mockAll({ subtasks: [makeSubtask({ assignee: ME })] })
      const sent = captureMove(makeSubtask({ assignee: ME, column: DONE }))
      const { user, dialog } = await openDetail()
      const box = await within(dialog).findByRole('checkbox', {
        name: ts.check('Viết handler đăng nhập'),
      })
      expect(box).not.toBeChecked()
      await user.click(box)
      expect(await screen.findByText(ts.moved)).toBeInTheDocument()
      expect(sent.body).toEqual({ columnId: 'c-3' })
    })

    it('bỏ tick đưa việc con đã xong về cột đang làm đầu tiên', async () => {
      mockAll({ subtasks: [makeSubtask({ assignee: ME, column: DONE })] })
      const sent = captureMove(makeSubtask({ assignee: ME }))
      const { user, dialog } = await openDetail()
      const box = await within(dialog).findByRole('checkbox', {
        name: ts.check('Viết handler đăng nhập'),
      })
      expect(box).toBeChecked()
      await user.click(box)
      await waitFor(() => {
        expect(sent.body).toEqual({ columnId: 'c-2' })
      })
    })

    it('vẫn hiện người nhận và giờ đã log của việc con', async () => {
      mockAll({ subtasks: [makeSubtask({ assignee: ME, loggedMinutes: 90 })] })
      const { dialog } = await openDetail()
      const list = await within(dialog).findByRole('list', { name: ts.listLabel })
      expect(within(list).getByRole('img', { name: ME.name })).toBeInTheDocument()
      expect(within(list).getByText(ts.logged('1,5h'))).toBeInTheDocument()
    })

    it('không có quyền chuyển việc con: checkbox bị vô hiệu', async () => {
      const other = { id: 'u-other', name: 'Lê Minh Khoa' }
      mockAll({ task: makeTask({ assignee: other }), subtasks: [makeSubtask({ assignee: other })] })
      const { dialog } = await openDetail()
      const box = await within(dialog).findByRole('checkbox', {
        name: ts.check('Viết handler đăng nhập'),
      })
      expect(box).toBeDisabled()
    })
  })

  it('xóa việc con có bước xác nhận ngay trong danh sách', async () => {
    mockAll({ subtasks: [makeSubtask({ assignee: ME })] })
    let deleted = false
    server.use(
      mock.delete(`${API}/api/v1/subtasks/s-1`, () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, dialog } = await openDetail()
    await user.click(
      await within(dialog).findByRole('button', { name: ts.remove('Viết handler đăng nhập') }),
    )
    expect(within(dialog).getByText(ts.removeTitle('Viết handler đăng nhập'))).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: ts.removeConfirm }))
    expect(await screen.findByText(ts.removed)).toBeInTheDocument()
    expect(deleted).toBe(true)
  })

  it('Esc ở bước xác nhận xóa chỉ hủy xác nhận, không đóng hộp thoại công việc', async () => {
    mockAll({ subtasks: [makeSubtask({ assignee: ME })] })
    const { user, dialog } = await openDetail()
    await user.click(
      await within(dialog).findByRole('button', { name: ts.remove('Viết handler đăng nhập') }),
    )
    const group = within(dialog).getByRole('group', {
      name: ts.removeTitle('Viết handler đăng nhập'),
    })
    expect(within(group).getByRole('button', { name: ts.cancel })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(within(dialog).queryByText(ts.removeTitle('Viết handler đăng nhập'))).toBeNull()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('lỗi server khi thêm việc con hiện ngay trong khối', async () => {
    mockAll()
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/subtasks`, () =>
        HttpResponse.json(
          { error: { code: 'SUBTASK_NOT_ALLOWED', message: 'Bạn không được thêm việc con.' } },
          { status: 403 },
        ),
      ),
    )
    const { user, dialog } = await openDetail()
    await user.click(await within(dialog).findByRole('button', { name: ts.add }))
    await user.type(within(dialog).getByLabelText(ts.addTitle), 'Viết migration')
    await user.click(within(dialog).getByRole('button', { name: ts.save }))
    expect(await within(dialog).findByText('Bạn không được thêm việc con.')).toBeInTheDocument()
  })

  it('không phải người nhận: ẩn nút thêm, việc con chỉ hiện cột', async () => {
    const other = { id: 'u-other', name: 'Lê Minh Khoa' }
    const task = makeTask({ assignee: other })
    mockAll({ task, subtasks: [makeSubtask({ assignee: other })] })
    const { dialog } = await openDetail()
    const list = await within(dialog).findByRole('list', { name: ts.listLabel })
    expect(within(list).getByText('Backlog')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: ts.add })).not.toBeInTheDocument()
    expect(within(dialog).queryByLabelText(ts.column('Viết handler đăng nhập'))).toBeNull()
    expect(within(dialog).getByText(ts.readOnly)).toBeInTheDocument()
  })

  it('quyền chuyển việc con theo người nhận việc cha, không theo người nhận ghi trên con', async () => {
    const other = { id: 'u-other', name: 'Lê Minh Khoa' }
    // Việc cha vừa được giao lại cho tôi; con vẫn còn người nhận cũ.
    mockAll({ subtasks: [makeSubtask({ assignee: other })] })
    const { dialog } = await openDetail()
    await within(dialog).findByRole('list', { name: ts.listLabel })
    expect(within(dialog).getByLabelText(ts.column('Viết handler đăng nhập'))).toBeInTheDocument()
  })

  it('chi tiết của một việc con không có khối việc con (chỉ 1 cấp)', async () => {
    const sub = makeSubtask({ assignee: ME })
    mockAll({ task: sub })
    const { dialog } = await openDetail('member', sub.title)
    expect(await within(dialog).findByRole('heading', { name: tc.title })).toBeInTheDocument()
    expect(within(dialog).queryByRole('heading', { name: ts.title })).not.toBeInTheDocument()
  })
})

describe('Bình luận trong chi tiết công việc (CF-07)', () => {
  it('hiện bình luận cũ nhất trước, kèm tác giả', async () => {
    mockAll({
      comments: [
        makeComment(),
        makeComment({ id: 'cm-2', author: ME, body: 'Đã thêm, anh xem giúp.' }),
      ],
    })
    const { dialog } = await openDetail()
    const list = await within(dialog).findByRole('list', { name: tc.listLabel })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Nhớ thêm rate limit.')
    expect(items[0]).toHaveTextContent('Nguyễn Văn An')
    expect(items[1]).toHaveTextContent('Đã thêm, anh xem giúp.')
  })

  it('trạng thái rỗng khi chưa có bình luận', async () => {
    mockAll()
    const { dialog } = await openDetail()
    expect(await within(dialog).findByText(tc.emptyTitle)).toBeInTheDocument()
  })

  it('gửi bình luận: chặn rỗng, gửi POST, xóa ô nhập và báo toast', async () => {
    mockAll()
    let body: unknown
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/comments`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(makeComment({ author: ME, body: 'Xong phần API' }), {
          status: 201,
        })
      }),
    )
    const { user, dialog } = await openDetail()
    const box = await within(dialog).findByLabelText(tc.label)
    await user.click(within(dialog).getByRole('button', { name: tc.send }))
    expect(await within(dialog).findByText(tc.required)).toBeInTheDocument()

    await user.type(box, 'Xong phần API')
    expect(within(dialog).getByText(tc.counter('13', '2.000'))).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: tc.send }))
    expect(await screen.findByText(tc.sent)).toBeInTheDocument()
    expect(body).toEqual({ body: 'Xong phần API' })
    await waitFor(() => {
      expect(box).toHaveValue('')
    })
  })

  // L5: danh sách xếp cũ nhất trước, 20 bình luận một trang → bình luận mới nằm ở trang cuối.
  it.each([
    ['31 bình luận, đang ở trang 1', 31, '2'],
    ['20 bình luận, bình luận mới mở trang 2', 20, '2'],
    ['45 bình luận, nhảy tới trang 3', 45, '3'],
  ])('gửi xong thấy ngay bình luận vừa gửi: %s', async (_name, count, lastPage) => {
    const all = Array.from({ length: count }, (_, i) =>
      makeComment({ id: `cm-${String(i)}`, body: `Ý kiến số ${String(i)}` }),
    )
    mockAll()
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1/comments`, ({ request }) => {
        const p = Number(new URL(request.url).searchParams.get('page'))
        return HttpResponse.json({
          items: all.slice((p - 1) * 20, p * 20),
          page: p,
          pageSize: 20,
          total: all.length,
        })
      }),
      mock.post(`${API}/api/v1/tasks/t-1/comments`, async ({ request }) => {
        const { body } = (await request.json()) as { body: string }
        const saved = makeComment({ id: 'cm-new', author: ME, body })
        all.push(saved)
        return HttpResponse.json(saved, { status: 201 })
      }),
    )
    const { user, dialog } = await openDetail()
    expect(await within(dialog).findByText('Ý kiến số 0')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(tc.label), 'Vừa gửi xong')
    await user.click(within(dialog).getByRole('button', { name: tc.send }))
    const list = await within(dialog).findByRole('list', { name: tc.listLabel })
    expect(await within(list).findByText('Vừa gửi xong')).toBeInTheDocument()
    expect(
      within(dialog).getByText(messages.pagination.page(lastPage, lastPage)),
    ).toBeInTheDocument()
  })

  it('bình luận chứa HTML hiển thị nguyên văn, không thành thẻ (đoán lỗi XSS)', async () => {
    const xss = '<img src=x onerror="alert(1)"><script>alert("xss")</script>'
    mockAll({ comments: [makeComment({ body: xss })] })
    const { dialog } = await openDetail()
    const list = await within(dialog).findByRole('list', { name: tc.listLabel })
    expect(within(list).getByRole('listitem')).toHaveTextContent(xss)
    expect(list.querySelector('img, script')).toBeNull()
  })

  it('lỗi tải bình luận hiện ErrorState', async () => {
    mockAll()
    server.use(
      mock.get(`${API}/api/v1/tasks/t-1/comments`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    const { dialog } = await openDetail()
    expect(await within(dialog).findByText(tc.loadError)).toBeInTheDocument()
  })
})

// Đợt chốt UI: hộp chi tiết chia 2 cột từ 1024px — chỉ đổi cách xếp, không mất khối nào.
describe('Bố cục hộp chi tiết công việc', () => {
  it.each<Role>(['member', 'manager'])(
    '%s: đủ khối nội dung và thuộc tính; Esc đóng, focus về nút mở',
    async (role) => {
      mockAll({ subtasks: [makeSubtask({ assignee: ME })], comments: [makeComment()] })
      const { user, dialog } = await openDetail(role)
      for (const heading of [t.detail.description, ts.title, tc.title, t.timeLog.title])
        expect(await within(dialog).findByRole('heading', { name: heading })).toBeInTheDocument()
      for (const label of [
        t.detail.column,
        t.detail.assignee,
        t.detail.storyPoint,
        t.detail.dueDate,
      ])
        expect(within(dialog).getByText(label)).toBeInTheDocument()
      expect(await within(dialog).findByText('Viết handler đăng nhập')).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: t.detail.close })).toBeInTheDocument()
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: t.list.open(parent.title) })).toHaveFocus()
    },
  )
})
