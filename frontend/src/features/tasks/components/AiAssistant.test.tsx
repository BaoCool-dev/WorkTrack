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
  {
    title: 'API đăng nhập',
    description: 'Xác thực email + mật khẩu',
    storyPoint: 3,
    storyPointReason: 'Phải khóa tài khoản khi nhập sai nhiều lần.',
  },
  // AI không nêu lý do: server trả chuỗi rỗng.
  {
    title: 'Màn hình đăng nhập',
    description: 'Form và thông báo lỗi',
    storyPoint: 2,
    storyPointReason: '',
  },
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
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('hướng dẫn tự hiện lần đầu, Đã hiểu thì đóng, nút Hướng dẫn mở lại', async () => {
    mockProject()
    const { user, dialog } = await openDecompose()
    const panel = within(dialog).getByRole('region', { name: td.guide.title })
    for (const step of td.guide.steps) expect(within(panel).getByText(step)).toBeInTheDocument()
    expect(within(panel).getByText(td.guide.note)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: messages.guide.dismiss }))
    expect(within(dialog).queryByRole('region', { name: td.guide.title })).not.toBeInTheDocument()
    const toggle = within(dialog).getByRole('button', { name: messages.guide.open })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(within(dialog).getByRole('region', { name: td.guide.title })).toBeInTheDocument()
  })

  it('Dùng ví dụ mẫu: ô trống thì điền luôn; ô có chữ thì hỏi, Giữ không ghi đè, Thay mới ghi', async () => {
    mockProject()
    const { user, dialog } = await openDecompose()
    const input = within(dialog).getByLabelText(td.requirement)
    await user.click(within(dialog).getByRole('button', { name: td.useSample }))
    expect(input).toHaveValue(td.sample)

    await user.clear(input)
    await user.type(input, 'Chữ của tôi')
    await user.click(within(dialog).getByRole('button', { name: td.useSample }))
    const ask = within(dialog).getByRole('group', { name: td.replaceAsk })
    await user.click(within(ask).getByRole('button', { name: td.keep }))
    expect(input).toHaveValue('Chữ của tôi')
    expect(within(dialog).queryByRole('group', { name: td.replaceAsk })).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: td.useSample }))
    await user.click(
      within(within(dialog).getByRole('group', { name: td.replaceAsk })).getByRole('button', {
        name: td.replace,
      }),
    )
    expect(input).toHaveValue(td.sample)
  })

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

  // BVA độ dài yêu cầu (đếm sau khi cắt khoảng trắng): 9 | 10 ở biên dưới, 5001 ở biên trên.
  it('yêu cầu đúng 10 ký tự sau khi cắt khoảng trắng: gửi AI (biên dưới) [QA]', async () => {
    mockProject()
    const bodies = mockDecompose()
    const { user, dialog } = await openDecompose()
    await user.type(within(dialog).getByLabelText(td.requirement), '  1234567890  ')
    await user.click(within(dialog).getByRole('button', { name: td.submit }))
    await within(dialog).findByRole('region', { name: td.previewTitle('2') })
    expect(bodies).toEqual([{ requirement: '1234567890' }])
  })

  it('yêu cầu 9 ký tự kèm khoảng trắng: chặn, không gọi AI (ngay dưới biên) [QA]', async () => {
    mockProject()
    const bodies = mockDecompose()
    const { user, dialog } = await openDecompose()
    await user.type(within(dialog).getByLabelText(td.requirement), '   123456789   ')
    await user.click(within(dialog).getByRole('button', { name: td.submit }))
    expect(await within(dialog).findByText(td.tooShort)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('yêu cầu 5001 ký tự: báo quá dài, không gọi AI (ngay trên biên) [QA]', async () => {
    mockProject()
    const bodies = mockDecompose()
    const { user, dialog } = await openDecompose()
    await user.click(within(dialog).getByLabelText(td.requirement))
    await user.paste('a'.repeat(5001))
    await user.click(within(dialog).getByRole('button', { name: td.submit }))
    expect(await within(dialog).findByText(td.tooLong)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('tạo lỗi giữa chừng: báo số đã tạo, giữ việc còn lại, bấm lại không tạo trùng [QA]', async () => {
    mockProject()
    mockDecompose()
    const titles: string[] = []
    let failNext = true
    server.use(
      mock.post(`${API}/api/v1/projects/p-1/tasks`, async ({ request }) => {
        const body = (await request.json()) as TaskInput
        titles.push(body.title)
        if (titles.length === 2 && failNext) {
          failNext = false
          return HttpResponse.json(
            { error: { code: 'INTERNAL', message: 'Lỗi máy chủ' } },
            { status: 500 },
          )
        }
        return HttpResponse.json(
          makeTask({ id: `t-new-${String(titles.length)}`, title: body.title }),
          {
            status: 201,
          },
        )
      }),
    )
    const { user, dialog } = await runDecompose()
    await user.click(within(dialog).getByRole('button', { name: ai.accept }))

    expect(
      await within(dialog).findByText(`${td.partial('1', '2')} Lỗi máy chủ`),
    ).toBeInTheDocument()
    const rest = within(dialog).getByRole('region', { name: td.previewTitle('1') })
    expect(within(rest).getByText('Màn hình đăng nhập')).toBeInTheDocument()
    expect(within(rest).queryByText('API đăng nhập')).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: ai.accept }))
    expect(await screen.findByText(td.created('1'))).toBeInTheDocument()
    expect(titles).toEqual(['API đăng nhập', 'Màn hình đăng nhập', 'Màn hình đăng nhập'])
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

  it('có kết quả: hàng nút Chấp nhận luôn dính ở đáy phần cuộn (L8)', async () => {
    mockProject()
    mockDecompose()
    const { dialog } = await runDecompose()
    const accept = within(dialog).getByRole('button', { name: ai.accept })
    expect(accept.closest('[data-sticky-actions]')).toHaveClass('sticky', '-bottom-px')
    // Phần thân tự cuộn, hàng nút Đóng của hộp thoại đứng yên.
    expect(dialog).toHaveClass('overflow-hidden')
  })

  it('Sửa: đổi tên, mô tả, Story Point và bỏ một đề xuất trước khi chấp nhận', async () => {
    mockProject()
    mockDecompose()
    const created = mockCreate()
    const { user, dialog } = await runDecompose()

    await user.click(within(dialog).getByRole('button', { name: ai.edit }))
    const title = within(dialog).getByLabelText(td.itemTitle('1'))
    await user.clear(title)
    await user.type(title, 'API đăng nhập bằng email')
    const desc = within(dialog).getByLabelText(td.itemDescription('1'))
    await user.clear(desc)
    await user.type(desc, 'Trả JWT khi đúng mật khẩu')
    await user.selectOptions(within(dialog).getByLabelText(td.itemStoryPoint('1')), '5')
    await user.click(
      within(dialog).getByRole('button', { name: td.removeItem('Màn hình đăng nhập') }),
    )
    await user.click(within(dialog).getByRole('button', { name: ai.accept }))

    expect(await screen.findByText(td.created('1'))).toBeInTheDocument()
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({
      title: 'API đăng nhập bằng email',
      description: 'Trả JWT khi đúng mật khẩu',
      storyPoint: 5,
    })
  })

  it('mỗi việc hiện giờ quy đổi và lý do Story Point; thiếu lý do thì chỉ hiện giờ', async () => {
    mockProject()
    mockDecompose()
    const { preview } = await runDecompose()
    const [first, second] = within(preview).getAllByRole('listitem')
    if (!first || !second) throw new Error('thiếu dòng xem trước')
    // Hệ số trong cấu hình là 4 giờ một Story Point.
    expect(await within(first).findByText(td.estimate('12h'))).toBeInTheDocument()
    expect(
      within(first).getByText(td.reason('Phải khóa tài khoản khi nhập sai nhiều lần.')),
    ).toBeInTheDocument()
    expect(within(second).getByText(td.estimate('8h'))).toBeInTheDocument()
    expect(second).not.toHaveTextContent(td.reason('').trim())
    expect(within(preview).getByText(td.reviewNote)).toBeInTheDocument()
  })

  it('không tải được cấu hình: vẫn hiện lý do, không hiện giờ', async () => {
    mockProject()
    mockDecompose()
    server.use(
      mock.get(`${API}/api/v1/settings`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    const { preview } = await runDecompose()
    expect(
      within(preview).getByText(td.reason('Phải khóa tài khoản khi nhập sai nhiều lần.')),
    ).toBeInTheDocument()
    expect(within(preview).queryByText(/Ước tính/)).not.toBeInTheDocument()
  })

  it('tự đổi Story Point: giờ tính lại, lý do ghi rõ là của mức AI đề xuất ban đầu', async () => {
    mockProject()
    mockDecompose()
    const { user, dialog } = await runDecompose()
    await user.click(within(dialog).getByRole('button', { name: ai.edit }))
    const select = within(dialog).getByLabelText(td.itemStoryPoint('1'))
    await user.selectOptions(select, '8')
    const original = td.reasonOriginal('3', 'Phải khóa tài khoản khi nhập sai nhiều lần.')
    expect(within(dialog).getByText(original)).toBeInTheDocument()
    expect(within(dialog).getByText(td.estimate('32h'))).toBeInTheDocument()
    // Chọn lại đúng mức ban đầu thì lý do lại là của mức đang chọn.
    await user.selectOptions(select, '3')
    expect(within(dialog).queryByText(original)).not.toBeInTheDocument()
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

  it('Trợ lý AI đang tắt (409): nút vẫn hiện, bấm thì báo liên hệ Quản trị viên', async () => {
    mockProject()
    server.use(
      mock.post(`${API}/api/v1/projects/p-1/ai/decompose`, () =>
        HttpResponse.json({ error: { code: 'AI_DISABLED', message: 'disabled' } }, { status: 409 }),
      ),
    )
    const { user, dialog } = await openDecompose()
    await user.type(within(dialog).getByLabelText(td.requirement), REQUIREMENT)
    await user.click(within(dialog).getByRole('button', { name: td.submit }))
    expect(
      await within(dialog).findByText('Trợ lý AI đang tắt. Liên hệ Quản trị viên để bật lại.'),
    ).toBeInTheDocument()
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
    expect(within(dialog).getByText(ts.basis)).toBeInTheDocument()
    expect(puts).toHaveLength(0)

    await user.click(within(list).getByRole('button', { name: ts.acceptFor('Phạm Minh Khoa') }))
    expect(await screen.findByText(ts.assigned('Phạm Minh Khoa'))).toBeInTheDocument()
    expect(puts).toHaveLength(1)
    expect(puts[0]).toMatchObject({ assigneeId: 'u-3', title: 'Thiết kế API đăng nhập' })
  })

  it('Gemini không phản hồi → mỗi người hiện lý do "Xếp hạng tự động…", vẫn giao được', async () => {
    mockProject()
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/ai/suggest-assignees`, () =>
        HttpResponse.json({
          items: SUGGESTIONS.map((s) => ({ ...s, reason: ts.fallbackReason })),
        }),
      ),
    )
    const { user, dialog } = await openDetail('manager')
    await user.click(await within(dialog).findByRole('button', { name: ts.open }))
    const list = await within(dialog).findByRole('list', { name: ts.listLabel })
    expect(within(list).getAllByText(ts.fallbackReason)).toHaveLength(3)
    expect(within(list).getByRole('button', { name: ts.acceptFor('Phạm Minh Khoa') })).toBeEnabled()
  })

  it.each<Role>(['member', 'ceo'])('%s không thấy nút Gợi ý người nhận', async (role) => {
    mockProject()
    const { dialog } = await openDetail(role)
    await within(dialog).findByText('Thiết kế API đăng nhập')
    expect(within(dialog).queryByRole('button', { name: ts.open })).not.toBeInTheDocument()
  })

  it('Trợ lý AI đang tắt (409): nút gợi ý vẫn hiện, bấm thì báo liên hệ Quản trị viên', async () => {
    mockProject()
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/ai/suggest-assignees`, () =>
        HttpResponse.json({ error: { code: 'AI_DISABLED', message: 'disabled' } }, { status: 409 }),
      ),
    )
    const { user, dialog } = await openDetail('manager')
    await user.click(await within(dialog).findByRole('button', { name: ts.open }))
    expect(
      await within(dialog).findByText('Trợ lý AI đang tắt. Liên hệ Quản trị viên để bật lại.'),
    ).toBeInTheDocument()
  })

  it('dự án không có ứng viên (409): báo lỗi tiếng Việt, không giao việc [QA]', async () => {
    mockProject()
    const puts: unknown[] = []
    server.use(
      mock.post(`${API}/api/v1/tasks/t-1/ai/suggest-assignees`, () =>
        HttpResponse.json(
          { error: { code: 'AI_NO_CANDIDATES', message: 'no candidates' } },
          { status: 409 },
        ),
      ),
      mock.put(`${API}/api/v1/tasks/t-1`, async ({ request }) => {
        puts.push(await request.json())
        return HttpResponse.json(makeTask())
      }),
    )
    const { user, dialog } = await openDetail('manager')
    await user.click(await within(dialog).findByRole('button', { name: ts.open }))
    expect(await within(dialog).findByText(ai.errors.AI_NO_CANDIDATES)).toBeInTheDocument()
    expect(within(dialog).queryByRole('list', { name: ts.listLabel })).not.toBeInTheDocument()
    expect(puts).toHaveLength(0)
  })
})
