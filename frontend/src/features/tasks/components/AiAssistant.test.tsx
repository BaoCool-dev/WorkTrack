import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http as mock, HttpResponse } from 'msw'
import type { Role, Session } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { makeBoard, makeProject, MEMBERS } from '../../projects/test-data'
import type { Task, TaskInput } from '../model/types'
import { LABELS, makeTask, page } from '../test-data'

// CF-12 — Trợ lý AI: kết quả luôn là bản xem trước, chỉ ghi khi người dùng bấm Chấp nhận.

const t = messages.tasks
const ai = messages.ai
const td = ai.decompose
const ts = ai.suggest
const PATH = '/projects/p-1?tab=tasks'
const REQUIREMENT = 'Người dùng đăng nhập bằng email và đặt lại mật khẩu qua email.'

const ITEMS = [
  { title: 'API đăng nhập', description: 'Xác thực email + mật khẩu', storyPoint: 3 },
  { title: 'Màn hình đăng nhập', description: 'Form và thông báo lỗi', storyPoint: 2 },
]

let current: Session | undefined
afterEach(() => {
  current?.dispose()
  current = undefined
})

function mockProject(task: Task = makeTask()) {
  server.use(
    mock.get(`${API}/api/v1/projects/p-1`, () => HttpResponse.json(makeProject())),
    mock.get(`${API}/api/v1/projects/p-1/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${API}/api/v1/projects/p-1/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${API}/api/v1/projects/p-1/tasks`, () => HttpResponse.json(page([task]))),
    mock.get(`${API}/api/v1/labels`, () => HttpResponse.json({ items: LABELS })),
    mock.get(`${API}/api/v1/settings`, () =>
      HttpResponse.json({ storyPointHours: 4, updatedAt: '2026-11-20T02:00:00Z' }),
    ),
    mock.get(`${API}/api/v1/tasks/${task.id}`, () => HttpResponse.json(task)),
    mock.get(`${API}/api/v1/tasks/${task.id}/subtasks`, () => HttpResponse.json({ items: [] })),
    mock.get(`${API}/api/v1/tasks/${task.id}/comments`, () => HttpResponse.json(page([]))),
    mock.get(`${API}/api/v1/tasks/${task.id}/time-logs`, () => HttpResponse.json(page([]))),
    mock.get(`${API}/api/v1/tasks/${task.id}/reviews`, () => HttpResponse.json({ items: [] })),
  )
}

function mockDecompose(items = ITEMS) {
  const bodies: unknown[] = []
  server.use(
    mock.post(`${API}/api/v1/projects/p-1/ai/decompose`, async ({ request }) => {
      bodies.push(await request.json())
      return HttpResponse.json({ items })
    }),
  )
  return bodies
}

function mockCreate() {
  const bodies: TaskInput[] = []
  server.use(
    mock.post(`${API}/api/v1/projects/p-1/tasks`, async ({ request }) => {
      const body = (await request.json()) as TaskInput
      bodies.push(body)
      return HttpResponse.json(
        makeTask({ id: `t-new-${String(bodies.length)}`, title: body.title }),
        {
          status: 201,
        },
      )
    }),
  )
  return bodies
}

async function openDecompose(role: Role = 'manager') {
  const r = renderApp(PATH, role)
  current = r.session
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: td.open }))
  const dialog = await screen.findByRole('dialog', { name: td.title })
  return { user, dialog }
}

async function runDecompose() {
  const ctx = await openDecompose()
  await ctx.user.type(within(ctx.dialog).getByLabelText(td.requirement), REQUIREMENT)
  await ctx.user.click(within(ctx.dialog).getByRole('button', { name: td.submit }))
  const preview = await within(ctx.dialog).findByRole('region', { name: td.previewTitle('2') })
  return { ...ctx, preview }
}

describe('Phân rã yêu cầu bằng AI (CF-12)', () => {
  it.each<Role>(['member', 'ceo'])('%s không thấy nút Phân rã bằng AI', async (role) => {
    mockProject()
    current = renderApp(PATH, role).session
    await screen.findByRole('table', { name: t.list.tableLabel })
    expect(screen.queryByRole('button', { name: td.open })).not.toBeInTheDocument()
  })

  it('yêu cầu quá ngắn: báo lỗi và không gọi AI', async () => {
    mockProject()
    const bodies = mockDecompose()
    const { user, dialog } = await openDecompose()
    await user.type(within(dialog).getByLabelText(td.requirement), 'ngắn')
    await user.click(within(dialog).getByRole('button', { name: td.submit }))
    expect(await within(dialog).findByText(td.tooShort)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('hiện bản xem trước, chưa ghi gì; Chấp nhận tạo từng công việc rồi báo thành công', async () => {
    mockProject()
    const requests = mockDecompose()
    const created = mockCreate()
    const { user, dialog, preview } = await runDecompose()

    expect(requests).toEqual([{ requirement: REQUIREMENT }])
    expect(within(preview).getByText('API đăng nhập')).toBeInTheDocument()
    expect(within(preview).getByText('3 SP')).toBeInTheDocument()
    expect(within(dialog).getByText(ai.previewNote)).toBeInTheDocument()
    expect(created).toHaveLength(0)

    await user.click(within(dialog).getByRole('button', { name: ai.accept }))
    expect(await screen.findByText(td.created('2'))).toBeInTheDocument()
    expect(created).toEqual([
      {
        title: 'API đăng nhập',
        description: 'Xác thực email + mật khẩu',
        storyPoint: 3,
        assigneeId: null,
        dueDate: null,
        labelIds: [],
      },
      {
        title: 'Màn hình đăng nhập',
        description: 'Form và thông báo lỗi',
        storyPoint: 2,
        assigneeId: null,
        dueDate: null,
        labelIds: [],
      },
    ])
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: td.title })).not.toBeInTheDocument()
    })
  })

  it('Sửa: đổi tên, Story Point và bỏ một đề xuất trước khi chấp nhận', async () => {
    mockProject()
    mockDecompose()
    const created = mockCreate()
    const { user, dialog } = await runDecompose()

    await user.click(within(dialog).getByRole('button', { name: ai.edit }))
    const title = within(dialog).getByLabelText(td.itemTitle('1'))
    await user.clear(title)
    await user.type(title, 'API đăng nhập bằng email')
    await user.selectOptions(within(dialog).getByLabelText(td.itemStoryPoint('1')), '5')
    await user.click(
      within(dialog).getByRole('button', { name: td.removeItem('Màn hình đăng nhập') }),
    )
    await user.click(within(dialog).getByRole('button', { name: ai.accept }))

    expect(await screen.findByText(td.created('1'))).toBeInTheDocument()
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ title: 'API đăng nhập bằng email', storyPoint: 5 })
  })

  it('Sửa để trống tên: báo lỗi, không tạo công việc', async () => {
    mockProject()
    mockDecompose()
    const created = mockCreate()
    const { user, dialog } = await runDecompose()
    await user.click(within(dialog).getByRole('button', { name: ai.edit }))
    await user.clear(within(dialog).getByLabelText(td.itemTitle('1')))
    await user.click(within(dialog).getByRole('button', { name: ai.accept }))
    expect(await within(dialog).findByText(td.titleRequired)).toBeInTheDocument()
    expect(created).toHaveLength(0)
  })

  it('Bỏ qua: quay lại ô nhập, giữ nguyên yêu cầu', async () => {
    mockProject()
    mockDecompose()
    const { user, dialog } = await runDecompose()
    await user.click(within(dialog).getByRole('button', { name: ai.dismiss }))
    expect(within(dialog).getByLabelText(td.requirement)).toHaveValue(REQUIREMENT)
  })

  it('AI quá thời gian (504): hiện thông báo tiếng Việt', async () => {
    mockProject()
    server.use(
      mock.post(`${API}/api/v1/projects/p-1/ai/decompose`, () =>
        HttpResponse.json({ error: { code: 'AI_TIMEOUT', message: 'timeout' } }, { status: 504 }),
      ),
    )
    const { user, dialog } = await openDecompose()
    await user.type(within(dialog).getByLabelText(td.requirement), REQUIREMENT)
    await user.click(within(dialog).getByRole('button', { name: td.submit }))
    expect(await within(dialog).findByText(ai.errors.AI_TIMEOUT)).toBeInTheDocument()
  })

  it('Dừng khi đang chờ AI: quay lại ô nhập', async () => {
    mockProject()
    server.use(
      mock.post(`${API}/api/v1/projects/p-1/ai/decompose`, async () => {
        await delay('infinite')
        return HttpResponse.json({ items: ITEMS })
      }),
    )
    const { user, dialog } = await openDecompose()
    await user.type(within(dialog).getByLabelText(td.requirement), REQUIREMENT)
    await user.click(within(dialog).getByRole('button', { name: td.submit }))
    expect(await within(dialog).findByRole('status')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: ai.stop }))
    expect(await within(dialog).findByLabelText(td.requirement)).toHaveValue(REQUIREMENT)
  })
})

describe('Gợi ý người nhận bằng AI (CF-12)', () => {
  const SUGGESTIONS = [
    {
      userId: 'u-2',
      fullName: 'Đỗ Thu Hà',
      reason: 'Đã làm nhiều việc backend',
      activeTasks: 1,
      weekMinutes: 600,
    },
    {
      userId: 'u-3',
      fullName: 'Phạm Minh Khoa',
      reason: 'Đang ít việc',
      activeTasks: 0,
      weekMinutes: 120,
    },
    {
      userId: 'u-4',
      fullName: 'Lý Gia Bảo',
      reason: 'Có kinh nghiệm API',
      activeTasks: 2,
      weekMinutes: 900,
    },
  ]

  async function openDetail(role: Role) {
    current = renderApp(PATH, role).session
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', { name: t.list.open('Thiết kế API đăng nhập') }),
    )
    const dialog = await screen.findByRole('dialog')
    return { user, dialog }
  }

  it('Manager xem 3 người kèm lý do, Chấp nhận giao việc cho người được chọn', async () => {
    mockProject()
    const puts: TaskInput[] = []
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/ai/suggest-assignees`, () =>
        HttpResponse.json({ items: SUGGESTIONS }),
      ),
      mock.put(`${API}/api/v1/tasks/t-1`, async ({ request }) => {
        const body = (await request.json()) as TaskInput
        puts.push(body)
        return HttpResponse.json(makeTask({ assignee: { id: 'u-3', name: 'Phạm Minh Khoa' } }))
      }),
    )
    const { user, dialog } = await openDetail('manager')
    await user.click(await within(dialog).findByRole('button', { name: ts.open }))
    const list = await within(dialog).findByRole('list', { name: ts.listLabel })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(within(list).getByText('Đang ít việc')).toBeInTheDocument()
    expect(puts).toHaveLength(0)

    await user.click(within(list).getByRole('button', { name: ts.acceptFor('Phạm Minh Khoa') }))
    expect(await screen.findByText(ts.assigned('Phạm Minh Khoa'))).toBeInTheDocument()
    expect(puts).toHaveLength(1)
    expect(puts[0]).toMatchObject({ assigneeId: 'u-3', title: 'Thiết kế API đăng nhập' })
  })

  it('Member không thấy nút Gợi ý người nhận', async () => {
    mockProject()
    const { dialog } = await openDetail('member')
    await within(dialog).findByText('Thiết kế API đăng nhập')
    expect(within(dialog).queryByRole('button', { name: ts.open })).not.toBeInTheDocument()
  })
})
