import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import { vi } from 'vitest'

import type { Role, Session } from '@/features/auth'
import type { Project } from '@/features/projects'
import type { Task } from '@/features/tasks'
import { makeBoard, makeProject, MEMBERS } from '@/features/projects/test-data'
import { messages } from '@/shared/lib/messages'
import * as startTourModule from '@/shared/lib/startTour'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'
import { guideStorageKey } from '@/shared/ui'

import { CARDS_PER_PAGE } from '../model/boardState'
import { boardTasks, FakeSocket, manyBacklogTasks } from '../test-data'

// "Xem từng bước": giả lập driver.js, chỉ ghi lại các bước được truyền vào.
const driverMock = vi.hoisted(() =>
  vi.fn(() => ({ drive: vi.fn(), destroy: vi.fn(), isActive: () => true })),
)
vi.mock('driver.js', () => ({ driver: driverMock }))
vi.mock('driver.js/dist/driver.css', () => ({}))
const tourTargets = () =>
  (
    driverMock.mock.calls.at(-1) as unknown as [{ steps: { element: string }[] }] | undefined
  )?.[0].steps.map((s) => s.element) ?? []

const t = messages.kanban
const P = `${API}/api/v1/projects/p-1`
const PATH = '/projects/p-1?tab=board'

let current: Session | undefined
function setup(
  role: Role,
  tasks: Task[] = boardTasks(),
  project: Partial<Project> = {},
  opts: { strict?: boolean } = {},
) {
  vi.stubGlobal('WebSocket', FakeSocket)
  FakeSocket.reset()
  server.use(
    mock.get(P, () => HttpResponse.json(makeProject(project))),
    mock.get(`${P}/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${P}/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${P}/board/tasks`, () => HttpResponse.json({ items: tasks })),
  )
  const r = renderApp(PATH, role, undefined, opts)
  current = r.session
  return r
}
const seenKey = (role: Role) => guideStorageKey('kanban', `u-${role}`)
/** Đã xem hướng dẫn rồi → vào bảng không tự chạy tour. */
const markSeen = (role: Role) => {
  window.localStorage.setItem(seenKey(role), '1')
}
beforeEach(() => {
  window.localStorage.clear()
  driverMock.mockReset()
  driverMock.mockImplementation(() => ({ drive: vi.fn(), destroy: vi.fn(), isActive: () => true }))
})
afterEach(() => {
  current?.dispose()
  current = undefined
})

async function column(name: string) {
  const heading = await screen.findByRole('heading', { name })
  const section = heading.closest('section')
  if (!section) throw new Error(`không thấy cột ${name}`)
  return section
}

describe('Bảng Kanban (CF-04, CF-05, UC05)', () => {
  it('Manager phụ trách: thấy cột, số thẻ, nút "+" ở cột đầu và ô giới hạn WIP', async () => {
    setup('manager')
    const backlog = await column('Backlog')
    expect(within(backlog).getByLabelText(t.columnCount(2))).toBeInTheDocument()
    expect(within(backlog).getByText('Thiết kế API đăng nhập')).toBeInTheDocument()
    expect(within(backlog).getByRole('button', { name: t.addTask('Backlog') })).toBeInTheDocument()
    // Việc mới chỉ vào cột đầu nên cột khác không có "+".
    const doing = await column('In Progress')
    expect(
      within(doing).queryByRole('button', { name: t.addTask('In Progress') }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText(t.wip.limitLabel)).toHaveValue(5)
    expect(screen.queryByText(t.memberHint)).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: t.dragHandle('Viết trang hồ sơ') }),
    ).toBeInTheDocument()
  })

  it('dự án đã Hoàn thành: báo lý do, không "+", không thẻ nào kéo được', async () => {
    setup('manager', boardTasks(), { status: 'completed' })
    const backlog = await column('Backlog')
    expect(
      screen.getByText(messages.tasks.detail.projectClosed(messages.projects.status.completed)),
    ).toBeInTheDocument()
    expect(within(backlog).getByText('Thiết kế API đăng nhập')).toBeInTheDocument()
    expect(
      within(backlog).queryByRole('button', { name: t.addTask('Backlog') }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: t.dragHandle('Viết trang hồ sơ') }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(t.memberHint)).not.toBeInTheDocument()
    // H5: backend khóa cả WIP khi dự án đóng → ô WIP khóa, lý do hiện ngay cạnh nút.
    expect(screen.getByLabelText(t.wip.limitLabel)).toBeDisabled()
    const save = screen.getByRole('button', { name: t.wip.save })
    expect(save).toBeDisabled()
    expect(save).toHaveAccessibleDescription(t.wip.lockedClosed(messages.projects.status.completed))
  })

  it('Member: có gợi ý quyền, chip WIP của mình, lọc "Việc của tôi"; không có "+" và ô WIP', async () => {
    setup('member')
    await column('Backlog')
    expect(screen.getByText(t.memberHint)).toBeInTheDocument()
    expect(screen.getByText(t.wip.chip(1, 5))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: t.addTask('Backlog') })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(t.wip.limitLabel)).not.toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: t.filters.mine }))
    const backlog = await column('Backlog')
    expect(within(backlog).queryByText('Viết trang hồ sơ')).not.toBeInTheDocument()
    expect(within(backlog).getByText('Thiết kế API đăng nhập')).toBeInTheDocument()
  })

  it('CEO chỉ xem: có câu chỉ xem, không thẻ nào kéo được', async () => {
    setup('ceo')
    await column('Backlog')
    expect(screen.getByText(t.readOnly)).toBeInTheDocument()
    // Thẻ không kéo được: nhãn chỉ là tên việc (không có "Kéo thẻ…") và dnd-kit đánh dấu aria-disabled.
    const card = screen.getByRole('button', { name: 'Thiết kế API đăng nhập' })
    expect(card).toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.queryByRole('button', { name: t.dragHandle('Thiết kế API đăng nhập') }),
    ).not.toBeInTheDocument()
  })

  it('Member: chữ trên bảng không bị bôi chọn; con trỏ thẻ kéo được khác thẻ không kéo được', async () => {
    setup('member')
    await column('Backlog')
    expect(screen.getByRole('region', { name: t.boardLabel })).toHaveClass('select-none')
    // Thẻ của mình kéo được, thẻ của người khác chỉ bấm mở chi tiết.
    expect(
      screen.getByRole('button', { name: t.dragHandle('Thiết kế API đăng nhập') }),
    ).toHaveClass('cursor-grab')
    const other = screen.getByRole('button', { name: 'Viết trang hồ sơ' })
    expect(other).toHaveClass('cursor-pointer')
    expect(other).not.toHaveClass('cursor-grab')
  })

  it('cột nhiều thẻ: hiện 20 thẻ đầu, "Xem thêm" hiện tiếp, "Thu gọn" về lại 20', async () => {
    setup('manager', manyBacklogTasks(25))
    const backlog = await column('Backlog')
    // Số đếm của cột vẫn là tổng số thẻ, không phải số đang hiện.
    expect(within(backlog).getByLabelText(t.columnCount(25))).toBeInTheDocument()
    expect(within(backlog).getByText('Việc 20')).toBeInTheDocument()
    expect(within(backlog).queryByText('Việc 21')).not.toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(within(backlog).getByRole('button', { name: t.showMore(5, 5) }))
    expect(within(backlog).getByText('Việc 25')).toBeInTheDocument()
    expect(
      within(backlog).queryByRole('button', { name: t.showMore(5, 5) }),
    ).not.toBeInTheDocument()

    await user.click(within(backlog).getByRole('button', { name: t.showLess }))
    expect(within(backlog).queryByText('Việc 21')).not.toBeInTheDocument()
    expect(CARDS_PER_PAGE).toBe(20)
  })

  it('lọc theo nhãn ẩn thẻ không khớp và cập nhật số thẻ cột', async () => {
    setup('manager')
    await column('Backlog')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Frontend' }))
    const backlog = await column('Backlog')
    expect(within(backlog).getByLabelText(t.columnCount(1))).toBeInTheDocument()
    expect(within(backlog).queryByText('Thiết kế API đăng nhập')).not.toBeInTheDocument()
  })

  it('bảng rỗng: trạng thái rỗng theo vai trò, có nút hành động', async () => {
    setup('member', [])
    expect(await screen.findByText(t.emptyMember)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.viewMine })).toBeInTheDocument()
  })

  it('bảng rỗng của Manager có nút Tạo công việc', async () => {
    setup('manager', [])
    expect(await screen.findByText(t.emptyManager)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.createTask })).toBeInTheDocument()
  })

  it('hướng dẫn kéo thả cho trình đọc màn hình là tiếng Việt', async () => {
    setup('manager')
    await column('Backlog')
    expect(screen.getByText(t.a11y.instructions)).toBeInTheDocument()
  })

  it('lỗi tải hiện ErrorState', async () => {
    setup('manager')
    server.use(
      mock.get(`${P}/board/tasks`, () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
    )
    expect(await screen.findByText(t.loadError)).toBeInTheDocument()
  })

  it('mất kết nối realtime hiện dải cảnh báo; nối lại thì ẩn', async () => {
    setup('manager')
    await column('Backlog')
    await waitFor(() => {
      expect(FakeSocket.instances.length).toBe(1)
    })
    FakeSocket.last().open()
    expect(await screen.findByText(t.realtime.live)).toBeInTheDocument()
    FakeSocket.last().drop()
    expect(await screen.findByText(t.realtime.lost)).toBeInTheDocument()
  })

  it('sự kiện task.moved từ người khác dời thẻ ngay, không tải lại', async () => {
    setup('manager')
    await column('Backlog')
    await waitFor(() => {
      expect(FakeSocket.instances.length).toBe(1)
    })
    FakeSocket.last().open()
    FakeSocket.last().emit({
      type: 'task.moved',
      projectId: 'p-1',
      taskId: 't-2',
      fromColumnId: 'c-1',
      toColumnId: 'c-2',
      position: 0,
      version: 2,
      sentAt: '2026-11-21T00:00:00Z',
    })
    const doing = await column('In Progress')
    expect(await within(doing).findByText('Viết trang hồ sơ')).toBeInTheDocument()
    expect(within(doing).getByLabelText(t.columnCount(2))).toBeInTheDocument()
  })

  it('presence hiện tên người đang xem', async () => {
    setup('manager')
    await column('Backlog')
    await waitFor(() => {
      expect(FakeSocket.instances.length).toBe(1)
    })
    FakeSocket.last().open()
    FakeSocket.last().emit({
      type: 'presence',
      projectId: 'p-1',
      userIds: ['u-manager', 'u-2'],
      sentAt: '',
    })
    expect(await screen.findByLabelText(t.realtime.presence(2))).toBeInTheDocument()
  })

  it('người xem không phải thành viên: hiện tên của chính họ, không hiện "Chưa giao"', async () => {
    setup('ceo')
    await column('Backlog')
    await waitFor(() => {
      expect(FakeSocket.instances.length).toBe(1)
    })
    FakeSocket.last().open()
    FakeSocket.last().emit({
      type: 'presence',
      projectId: 'p-1',
      userIds: ['u-ceo', 'u-manager', 'u-2', 'u-la'],
      sentAt: '',
    })
    const faces = await screen.findByRole('group', { name: t.realtime.presence(4) })
    // CEO lấy tên từ người đăng nhập; Manager và thành viên lấy từ dự án.
    for (const name of ['Phạm Quốc Hùng', 'Trần Bình', 'Đỗ Thu Hà']) {
      expect(within(faces).getByRole('img', { name })).toBeInTheDocument()
      expect(within(faces).getByTitle(name)).toBeInTheDocument()
    }
    expect(within(faces).queryByRole('img', { name: t.unassigned })).not.toBeInTheDocument()
    // Không tra được tên: hình trung tính, không có chữ cái viết tắt gây hiểu nhầm.
    const outsider = within(faces).getByRole('img', { name: t.realtime.outsider })
    expect(outsider).toHaveTextContent('')
    expect(within(faces).getByTitle(t.realtime.outsider)).toBeInTheDocument()
  })
})

// 19/12: người nhận gom vào một nút mở danh sách tích chọn thay cho hàng chip tên.
describe('Bộ lọc người nhận dạng danh sách (19/12)', () => {
  it('Manager: mở "Người nhận", tích một người thì chỉ còn thẻ của người đó, nút hiện số đang lọc', async () => {
    setup('manager')
    await column('Backlog')
    const user = userEvent.setup()
    // Tên người không còn là chip trên hàng lọc.
    expect(screen.queryByRole('button', { name: 'Lê Mạnh' })).not.toBeInTheDocument()
    const btn = screen.getByRole('button', { name: t.filters.assignees })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    await user.click(btn)
    const panel = await screen.findByRole('dialog', { name: t.filters.assignees })
    await user.click(within(panel).getByRole('checkbox', { name: 'Lê Mạnh' }))
    const backlog = await column('Backlog')
    expect(within(backlog).getByText('Viết trang hồ sơ')).toBeInTheDocument()
    expect(within(backlog).queryByText('Thiết kế API đăng nhập')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: t.filters.assigneesCount(1) })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: t.filters.assignees })).not.toBeInTheDocument()
  })

  describe('Hướng dẫn trên bảng', () => {
    const toggle = () => screen.getByRole('button', { name: messages.guide.open })
    /** Chờ qua nhịp hẹn giờ của lần tự chạy, để khẳng định "không chạy" có nghĩa. */
    const settle = () => act(() => new Promise((r) => setTimeout(r, 30)))

    // Bảng mẫu không có cột Chờ nghiệm thu (chỉ 1 cột in_progress)
    // → bước review-column của Manager và Member phải bị lọc bỏ thay vì chỉ vào chỗ trống.
    const CASES = [
      ['manager', t.guide.manager, ['add-task', 'wip-limit']],
      ['member', t.guide.member, ['my-card', 'column-next']],
      ['ceo', t.guide.viewer, ['role-note', 'card', 'overdue']],
    ] as const

    it.each(CASES)(
      '%s lần đầu vào bảng: tự chạy từng bước theo vai trò, không hiện panel chữ; lần hai không chạy',
      async (role, guide, targets) => {
        const first = setup(role)
        await column('Backlog')
        await waitFor(() => {
          expect(driverMock).toHaveBeenCalledOnce()
        })
        expect(tourTargets()).toEqual(targets.map((x) => `[data-tour="${x}"]`))
        expect(screen.queryByRole('region', { name: guide.title })).not.toBeInTheDocument()
        await waitFor(() => {
          expect(window.localStorage.getItem(seenKey(role))).toBe('1')
        })

        first.unmount()
        current?.dispose()
        setup(role)
        await column('Backlog')
        await settle()
        expect(driverMock).toHaveBeenCalledOnce()
        expect(screen.queryByRole('region', { name: guide.title })).not.toBeInTheDocument()
      },
    )

    it('StrictMode: lần đầu chỉ chạy một lần', async () => {
      setup('member', boardTasks(), {}, { strict: true })
      await column('Backlog')
      await waitFor(() => {
        expect(driverMock).toHaveBeenCalled()
      })
      await settle()
      expect(driverMock).toHaveBeenCalledOnce()
    })

    it('tour không chạy được: mở panel chữ, Đã hiểu chỉ tắt panel, tour vẫn để dành', async () => {
      // Bảng trống của Member: không có thẻ, cột nào để tô.
      setup('member', [])
      const panel = await screen.findByRole('region', { name: t.guide.member.title })
      expect(driverMock).not.toHaveBeenCalled()
      expect(window.localStorage.getItem(seenKey('member'))).toBeNull()
      await userEvent
        .setup()
        .click(within(panel).getByRole('button', { name: messages.guide.dismiss }))
      expect(panel).not.toBeInTheDocument()
      expect(window.localStorage.getItem(seenKey('member'))).toBeNull()
    })

    it('dự án mới: bấm Đã hiểu lúc bảng trống, có việc rồi vào lại thì tour vẫn tự chạy', async () => {
      const first = setup('manager', [])
      const name = t.guide.manager.title
      const panel = await screen.findByRole('region', { name })
      await userEvent
        .setup()
        .click(within(panel).getByRole('button', { name: messages.guide.dismiss }))
      first.unmount()
      current?.dispose()

      // Vẫn trống: panel đã đọc thì không tự mở lại.
      const second = setup('manager', [])
      await screen.findByRole('button', { name: messages.guide.open })
      await settle()
      expect(screen.queryByRole('region', { name })).not.toBeInTheDocument()
      second.unmount()
      current?.dispose()

      setup('manager')
      await column('Backlog')
      await waitFor(() => {
        expect(driverMock).toHaveBeenCalledOnce()
      })
    })

    it('tải driver.js lỗi: mở panel chữ, chưa ghi khóa', async () => {
      const spy = vi.spyOn(startTourModule, 'startTour').mockResolvedValue({ status: 'failed' })
      setup('manager')
      expect(await screen.findByRole('region', { name: t.guide.manager.title })).toBeInTheDocument()
      expect(window.localStorage.getItem(seenKey('manager'))).toBeNull()
      spy.mockRestore()
    })

    it('bảng chưa có việc: Manager thấy panel chữ, không chạy tour cụt một bước, chưa ghi khóa', async () => {
      setup('manager', [])
      expect(await screen.findByRole('region', { name: t.guide.manager.title })).toBeInTheDocument()
      await settle()
      expect(driverMock).not.toHaveBeenCalled()
      expect(window.localStorage.getItem(seenKey('manager'))).toBeNull()
    })

    it('đang mở bảng thông báo thật: không tự chạy đè lên, chưa ghi khóa', async () => {
      let release: () => void = () => {}
      const gate = new Promise<void>((r) => {
        release = r
      })
      setup('member')
      server.use(
        mock.get(`${API}/api/v1/me/notifications`, () =>
          HttpResponse.json({ items: [], page: 1, pageSize: 10, total: 0 }),
        ),
        mock.get(`${API}/api/v1/projects/p-1/board`, async () => {
          await gate
          return HttpResponse.json(makeBoard())
        }),
      )
      await userEvent.setup().click(await screen.findByRole('button', { name: /^Thông báo/ }))
      expect(await screen.findByRole('region', { name: 'Thông báo' })).toBeInTheDocument()
      release()
      await column('Backlog')
      await settle()
      expect(driverMock).not.toHaveBeenCalled()
      expect(window.localStorage.getItem(seenKey('member'))).toBeNull()
    })

    it('đang mở hộp thoại: không tự chạy, chưa ghi khóa', async () => {
      const dialog = document.createElement('div')
      dialog.setAttribute('role', 'dialog')
      document.body.append(dialog)
      setup('member')
      await column('Backlog')
      await settle()
      expect(driverMock).not.toHaveBeenCalled()
      expect(screen.queryByRole('region', { name: t.guide.member.title })).not.toBeInTheDocument()
      expect(window.localStorage.getItem(seenKey('member'))).toBeNull()
      dialog.remove()
    })

    it('localStorage lỗi: bảng vẫn chạy, nút "?" vẫn mở và đóng được panel', async () => {
      const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked')
      })
      const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked')
      })
      setup('member')
      await column('Backlog')
      const user = userEvent.setup()
      await user.click(toggle())
      expect(screen.getByRole('region', { name: t.guide.member.title })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: messages.guide.dismiss }))
      expect(screen.queryByRole('region', { name: t.guide.member.title })).not.toBeInTheDocument()
      get.mockRestore()
      set.mockRestore()
    })

    it.each(CASES)('%s: "?" mở panel đúng nội dung vai trò', async (role, guide) => {
      markSeen(role)
      setup(role)
      await column('Backlog')
      await userEvent.setup().click(toggle())
      const panel = screen.getByRole('region', { name: guide.title })
      for (const step of guide.steps) expect(within(panel).getByText(step)).toBeInTheDocument()
    })

    it('nút "?" có aria-expanded, mở bằng bàn phím và đóng được', async () => {
      markSeen('manager')
      const user = userEvent.setup()
      setup('manager')
      await column('Backlog')
      expect(toggle()).toHaveAttribute('aria-expanded', 'false')
      toggle().focus()
      await user.keyboard('{Enter}')
      expect(toggle()).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('region', { name: t.guide.manager.title })).toBeInTheDocument()
      await user.click(toggle())
      expect(toggle()).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByRole('region', { name: t.guide.manager.title })).not.toBeInTheDocument()
      // Chỉ còn một nút hướng dẫn trên bảng (không để hai nút cùng việc).
      expect(screen.getAllByRole('button', { name: messages.guide.open })).toHaveLength(1)
    })

    it.each(CASES)(
      '%s: "Xem từng bước" trong panel đóng panel rồi chạy đúng bước theo vai trò',
      async (role, guide, targets) => {
        markSeen(role)
        const user = userEvent.setup()
        setup(role)
        await column('Backlog')
        await user.click(toggle())
        await user.click(screen.getByRole('button', { name: messages.guide.showOnScreen }))
        await waitFor(() => {
          expect(driverMock).toHaveBeenCalledOnce()
        })
        expect(tourTargets()).toEqual(targets.map((x) => `[data-tour="${x}"]`))
        expect(screen.queryByRole('region', { name: guide.title })).not.toBeInTheDocument()
      },
    )
  })
})

describe('Người đang xem và bề ngang bảng (24/12, L1, L5, L11)', () => {
  it('người ngoài dự án: hiện tên máy chủ gửi kèm; ảnh đại diện không chồng lên nhau', async () => {
    setup('member')
    await column('Backlog')
    await waitFor(() => {
      expect(FakeSocket.instances.length).toBe(1)
    })
    FakeSocket.last().open()
    FakeSocket.last().emit({
      type: 'presence',
      projectId: 'p-1',
      userIds: ['u-manager', 'u-ceo'],
      users: [
        { id: 'u-manager', name: 'Trần Bình' },
        { id: 'u-ceo', name: 'Phạm Quốc Hùng' },
      ],
      sentAt: '',
    })
    const faces = await screen.findByRole('group', { name: t.realtime.presence(2) })
    expect(within(faces).getByTitle('Phạm Quốc Hùng')).toBeInTheDocument()
    expect(within(faces).queryByTitle(t.realtime.outsider)).not.toBeInTheDocument()
    for (const face of faces.children) expect(face.className).not.toMatch(/-ml-/)
  })

  it('cột trải hết bề ngang, không bị giới hạn chiều rộng tối đa', async () => {
    setup('manager')
    expect((await column('Backlog')).className).not.toMatch(/max-w-/)
  })
})
