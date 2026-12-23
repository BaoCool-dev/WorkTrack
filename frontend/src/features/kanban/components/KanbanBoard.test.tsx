import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http as mock, HttpResponse } from 'msw'
import { vi } from 'vitest'

import type { Role, Session } from '@/features/auth'
import type { Project } from '@/features/projects'
import type { Task } from '@/features/tasks'
import { makeBoard, makeProject, MEMBERS } from '@/features/projects/test-data'
import { messages } from '@/shared/lib/messages'
import { renderApp } from '@/test/render'
import { API, server } from '@/test/server'

import { CARDS_PER_PAGE } from '../model/boardState'
import { boardTasks, FakeSocket, manyBacklogTasks } from '../test-data'

// "Chỉ trên màn hình": giả lập driver.js, chỉ ghi lại các bước được truyền vào.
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
function setup(role: Role, tasks: Task[] = boardTasks(), project: Partial<Project> = {}) {
  vi.stubGlobal('WebSocket', FakeSocket)
  FakeSocket.reset()
  server.use(
    mock.get(P, () => HttpResponse.json(makeProject(project))),
    mock.get(`${P}/members`, () => HttpResponse.json({ items: MEMBERS })),
    mock.get(`${P}/board`, () => HttpResponse.json(makeBoard())),
    mock.get(`${P}/board/tasks`, () => HttpResponse.json({ items: tasks })),
  )
  const r = renderApp(PATH, role)
  current = r.session
  return r
}
beforeEach(() => {
  window.localStorage.clear()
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
    // Lần đầu: panel hướng dẫn thay cho câu gợi ý quyền; đóng panel thì câu gợi ý hiện lại.
    expect(screen.getByText(t.guide.member.steps[1])).toBeInTheDocument()
    expect(screen.queryByText(t.memberHint)).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: messages.guide.dismiss }))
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
    expect(screen.getByText(t.guide.viewer.steps[0])).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: messages.guide.dismiss }))
    expect(screen.getByText(t.readOnly)).toBeInTheDocument()
    // Thẻ không kéo được: nhãn chỉ là tên việc (không có "Kéo thẻ…") và dnd-kit đánh dấu aria-disabled.
    const card = screen.getByRole('button', { name: 'Thiết kế API đăng nhập' })
    expect(card).toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.queryByRole('button', { name: t.dragHandle('Thiết kế API đăng nhập') }),
    ).not.toBeInTheDocument()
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

  describe('Hướng dẫn trên bảng (SUS vòng 1)', () => {
    it('tự hiện lần đầu; Đã hiểu thì đóng và không tự hiện lại; nút Hướng dẫn mở lại', async () => {
      const user = userEvent.setup()
      const first = setup('manager')
      await column('Backlog')
      const toggle = screen.getByRole('button', { name: messages.guide.open })
      expect(toggle).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('region', { name: t.guide.manager.title })).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: messages.guide.dismiss }))
      expect(screen.queryByRole('region', { name: t.guide.manager.title })).not.toBeInTheDocument()
      expect(toggle).toHaveAttribute('aria-expanded', 'false')

      // Tải lại trang (cùng người) → không tự hiện.
      first.unmount()
      current?.dispose()
      setup('manager')
      await column('Backlog')
      expect(screen.queryByRole('region', { name: t.guide.manager.title })).not.toBeInTheDocument()

      // Mở lại bằng bàn phím.
      screen.getByRole('button', { name: messages.guide.open }).focus()
      await user.keyboard('{Enter}')
      expect(screen.getByRole('region', { name: t.guide.manager.title })).toBeInTheDocument()
    })

    it('localStorage lỗi: bảng vẫn chạy, panel vẫn hiện và đóng được', async () => {
      const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('blocked')
      })
      const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('blocked')
      })
      setup('member')
      await column('Backlog')
      expect(screen.getByRole('region', { name: t.guide.member.title })).toBeInTheDocument()
      await userEvent.setup().click(screen.getByRole('button', { name: messages.guide.dismiss }))
      expect(screen.queryByRole('region', { name: t.guide.member.title })).not.toBeInTheDocument()
      get.mockRestore()
      set.mockRestore()
    })

    it.each([
      ['manager', t.guide.manager],
      ['member', t.guide.member],
      ['ceo', t.guide.viewer],
    ] as const)('%s: nội dung hướng dẫn đúng vai trò', async (role, guide) => {
      setup(role)
      await column('Backlog')
      const panel = screen.getByRole('region', { name: guide.title })
      for (const step of guide.steps) expect(within(panel).getByText(step)).toBeInTheDocument()
    })

    it('nút "?" có aria-expanded, bấm thì đóng/mở panel', async () => {
      const user = userEvent.setup()
      setup('manager')
      await column('Backlog')
      const toggle = screen.getByRole('button', { name: messages.guide.open })
      expect(toggle).toHaveAttribute('aria-expanded', 'true')
      await user.click(toggle)
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByRole('region', { name: t.guide.manager.title })).not.toBeInTheDocument()
      // Chỉ còn một nút hướng dẫn trên bảng (không để hai nút cùng việc).
      expect(screen.getAllByRole('button', { name: messages.guide.open })).toHaveLength(1)
    })

    // Bảng mẫu không có cột Chờ nghiệm thu (chỉ 1 cột in_progress)
    // → bước review-column của Manager và Member phải bị lọc bỏ thay vì chỉ vào chỗ trống.
    it.each([
      ['manager', t.guide.manager.title, ['add-task', 'wip-limit']],
      ['member', t.guide.member.title, ['my-card', 'column-next']],
      ['ceo', t.guide.viewer.title, ['role-note', 'card', 'overdue']],
    ] as const)(
      '%s: "Chỉ trên màn hình" đóng panel, chạy đúng bước theo vai trò, bỏ bước thiếu phần tử',
      async (role, title, targets) => {
        driverMock.mockClear()
        const user = userEvent.setup()
        setup(role)
        await column('Backlog')
        await user.click(screen.getByRole('button', { name: messages.guide.showOnScreen }))
        await waitFor(() => {
          expect(driverMock).toHaveBeenCalledOnce()
        })
        expect(tourTargets()).toEqual(targets.map((x) => `[data-tour="${x}"]`))
        expect(screen.queryByRole('region', { name: title })).not.toBeInTheDocument()
      },
    )

    it('không bao giờ tự chạy tour khi vào bảng', async () => {
      driverMock.mockClear()
      setup('member')
      await column('Backlog')
      expect(driverMock).not.toHaveBeenCalled()
    })
  })
})
