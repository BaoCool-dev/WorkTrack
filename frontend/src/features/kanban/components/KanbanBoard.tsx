import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
} from '@dnd-kit/core'
import { Eye } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useAuth } from '@/features/auth'
import {
  isProjectClosed,
  useBoard,
  useProjectMembers,
  type Board,
  type Project,
} from '@/features/projects'
import {
  ProjectClosedNote,
  reviewColumnId,
  TaskDetailDialog,
  TaskFormDialog,
  useCreateTask,
  useLabelTones,
  type Task,
} from '@/features/tasks'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import type { TourStep } from '@/shared/lib/startTour'
import {
  Button,
  EmptyState,
  ErrorState,
  GuideButton,
  GuidePanel,
  Skeleton,
  useGuide,
  useGuideTour,
} from '@/shared/ui'

import { useBoardTasks } from '../api/queries'
import { useBoardDrag } from '../hooks/useBoardDrag'
import { useProjectSocket } from '../hooks/useProjectSocket'
import { boardAnnouncements, screenReaderInstructions } from '../model/a11y'
import {
  BOARD_MAX_TASKS,
  CARDS_PER_PAGE,
  columnTasks,
  filterTasks,
  wipByAssignee,
  type BoardFilters,
} from '../model/boardState'
import { boardRoleOf, canDragTask, type BoardRole } from '../model/dropRules'
import { BoardCappedBanner, DisconnectBanner, SaveErrorBanner } from './Banners'
import { FilterBar, HoursLegend, LiveIndicator, WipChip } from './BoardToolbar'
import { KanbanColumn } from './KanbanColumn'
import { DraggableTaskCard, TaskCardView } from './TaskCard'
import { ReopenReasonDialog } from './ReopenReasonDialog'
import { WipFullDialog } from './WipFullDialog'
import { WipLimitControl } from './WipLimitControl'

const t = messages.kanban

const NO_FILTERS: BoardFilters = { labelIds: [], assigneeIds: [] }

/**
 * Ưu tiên thẻ nằm dưới con trỏ (để chèn đúng chỗ), không có thì lấy cột; con trỏ ra ngoài mọi cột
 * (kéo bằng bàn phím) thì dùng phần giao nhau của khung thẻ.
 */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const cards = hits.filter((h) => String(h.id).startsWith('task:'))
  if (cards.length > 0) return cards
  return hits.length > 0 ? hits : rectIntersection(args)
}

export interface KanbanBoardProps {
  project: Project
  /** Người xem là Manager phụ trách dự án. */
  canManage: boolean
}

/** Bảng Kanban của dự án (CF-04, CF-05, UC05): tải dữ liệu rồi giao cho BoardCanvas. */
export function KanbanBoard({ project, canManage }: KanbanBoardProps) {
  const board = useBoard(project.id)
  const tasks = useBoardTasks(project.id)

  if (board.isPending || tasks.isPending) return <BoardSkeleton />
  if (board.isError || tasks.isError) {
    const err = board.error ?? tasks.error
    return (
      <ErrorState
        title={t.loadError}
        errorRef={err instanceof ApiError ? err.code : undefined}
        onRetry={() => {
          void board.refetch()
          void tasks.refetch()
        }}
      />
    )
  }
  return (
    <BoardCanvas project={project} canManage={canManage} board={board.data} tasks={tasks.data} />
  )
}

interface CanvasProps extends KanbanBoardProps {
  board: Board
  tasks: Task[]
}

function BoardCanvas({ project, canManage: canManagePerm, board, tasks }: CanvasProps) {
  const { user } = useAuth()
  const viewerId = user?.id ?? ''
  // Dự án đã hoàn thành/hủy: server chặn tạo/sửa/kéo việc (EnsureOpen) → bảng chỉ còn xem.
  const closed = isProjectClosed(project.status)
  const canManage = canManagePerm && !closed
  const boardRole: BoardRole = user ? boardRoleOf(user, project.manager.id) : null
  const members = useProjectMembers(project.id)
  const socket = useProjectSocket(project.id)
  const tones = useLabelTones(project.id)
  const create = useCreateTask(project.id)
  const navigate = useNavigate()
  const guide = useGuide('kanban', viewerId, { firstRun: 'tour' })
  const guideText = t.guide[boardRole ?? 'viewer']
  const guideButtonRef = useRef<HTMLButtonElement>(null)
  const runTour = useGuideTour(guideButtonRef)
  const tourSteps = t.tour[boardRole ?? 'viewer']
  const showOnScreen = () => {
    // Đóng panel rồi mới tô sáng; tải lỗi hoặc không còn bước nào → mở lại panel.
    guide.hide()
    void runTour(tourSteps, guide.show, { onStarted: guide.markSeen })
  }
  useFirstVisitTour({ guide, steps: tourSteps, runTour, boardEmpty: tasks.length === 0 })

  const [filters, setFilters] = useState<BoardFilters>(NO_FILTERS)
  const [wipPerson, setWipPerson] = useState<{ id: string; name: string } | null>(null)
  const [opened, setOpened] = useState<Task | null>(null)
  const [creating, setCreating] = useState(false)
  // Số thẻ đang hiện ở từng cột (mặc định CARDS_PER_PAGE). Dữ liệu đã tải đủ; chỉ giới hạn số thẻ
  // vẽ ra để cột Done dài hàng trăm thẻ không làm bảng nặng và khó nhìn.
  const [shown, setShown] = useState<Record<string, number>>({})

  const columns = [...board.columns].sort((a, b) => a.position - b.position)
  const reviewColumn = reviewColumnId(columns)
  const drag = useBoardDrag({
    projectId: project.id,
    tasks,
    columns,
    transitions: board.transitions,
    boardRole,
    viewerId,
    wipLimit: project.wipLimit,
    onWipFull: setWipPerson,
  })
  const sensors = useSensors(
    // Phải di chuột ≥ 5px mới tính là kéo → nhấp chuột vẫn mở chi tiết thẻ.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  )

  const announcements = boardAnnouncements(tasks, columns, drag.blockedReason)
  const visible = filterTasks(tasks, filters)
  // Ưu tiên tên trong danh sách thành viên, rồi quản lý dự án, rồi người đăng nhập, cuối cùng là tên
  // máy chủ gửi kèm (người ngoài danh sách thành viên, vd. CEO đang xem bảng). Mục sau trong Map đè mục trước nên xếp ngược thứ tự ưu tiên.
  const nameOf = new Map([
    ...socket.presenceNames,
    ...(user ? [[user.id, user.fullName] as const] : []),
    [project.manager.id, project.manager.name] as const,
    ...(members.data ?? []).map((m) => [m.userId, m.fullName] as const),
  ])
  const viewers = socket.presence.map((id) => nameOf.get(id) ?? null)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <FilterBar
          tasks={tasks}
          filters={filters}
          onChange={setFilters}
          mineId={boardRole === 'member' ? viewerId : undefined}
          tones={tones}
        />
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <HoursLegend />
          {boardRole === 'member' && (
            <WipChip current={wipByAssignee(tasks).get(viewerId) ?? 0} limit={project.wipLimit} />
          )}
          {/* H5: dự án đã đóng thì server khóa cả WIP (PROJECT_CLOSED) → khóa ô, nêu lý do cạnh ô. */}
          {canManagePerm && (
            <div data-tour="wip-limit" className="flex">
              <WipLimitControl
                key={project.wipLimit}
                project={project}
                lockedReason={
                  closed ? t.wip.lockedClosed(messages.projects.status[project.status]) : undefined
                }
              />
            </div>
          )}
          <LiveIndicator status={socket.status} viewers={viewers} />
          <GuideButton
            ref={guideButtonRef}
            open={guide.open}
            panelId={guide.panelId}
            onToggle={guide.toggle}
          />
        </div>
      </div>

      {guide.open && (
        <GuidePanel
          id={guide.panelId}
          title={guideText.title}
          steps={guideText.steps}
          onDismiss={guide.dismiss}
          onShowOnScreen={showOnScreen}
        />
      )}

      {socket.status === 'lost' && <DisconnectBanner />}
      {drag.saveError && <SaveErrorBanner message={drag.saveError} onDismiss={drag.dismissError} />}
      {closed ? (
        <ProjectClosedNote status={project.status} />
      ) : (
        !guide.open && <RoleNote boardRole={boardRole} />
      )}
      {tasks.length >= BOARD_MAX_TASKS && <BoardCappedBanner max={BOARD_MAX_TASKS} />}

      {tasks.length === 0 ? (
        <EmptyState
          title={canManagePerm ? t.emptyManager : t.emptyMember}
          description={canManagePerm ? t.emptyManagerHint : t.emptyMemberHint}
          actions={
            canManage ? (
              <Button
                onClick={() => {
                  setCreating(true)
                }}
              >
                {t.createTask}
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  void navigate('/my-tasks')
                }}
              >
                {t.viewMine}
              </Button>
            )
          }
        />
      ) : (
        <>
          {visible.length === 0 && <p className="text-sm text-ink-muted">{t.filters.noMatch}</p>}
          <DndContext
            sensors={sensors}
            collisionDetection={collision}
            onDragStart={drag.onDragStart}
            onDragEnd={drag.onDragEnd}
            onDragCancel={drag.onDragCancel}
            accessibility={{ announcements, screenReaderInstructions }}
          >
            <div
              role="region"
              aria-label={t.boardLabel}
              // select-none: kéo trên thẻ không được phép kéo thì trình duyệt không bôi chọn chữ cả bảng.
              className="flex min-h-[calc(100vh-16rem)] items-stretch select-none gap-3 overflow-x-auto pb-3"
            >
              {columns.map((col, i) => {
                const cards = columnTasks(visible, col.id)
                const limit = shown[col.id] ?? CARDS_PER_PAGE
                const rest = cards.length - limit
                return (
                  <KanbanColumn
                    key={col.id}
                    column={col}
                    count={cards.length}
                    dropState={drag.dropStateFor(col.id)}
                    tour={
                      col.id === reviewColumn
                        ? 'review-column'
                        : i === 1
                          ? 'column-next'
                          : undefined
                    }
                    // Việc mới luôn vào cột đầu (Backlog) nên chỉ cột đầu có nút "+".
                    onAdd={
                      canManage && i === 0
                        ? () => {
                            setCreating(true)
                          }
                        : undefined
                    }
                  >
                    {cards.slice(0, limit).map((task) => (
                      <DraggableTaskCard
                        key={task.id}
                        task={task}
                        draggable={!closed && canDragTask(boardRole, viewerId, task)}
                        onOpen={setOpened}
                        tones={tones}
                        tour={task.assignee?.id === viewerId ? 'my-card' : 'card'}
                      />
                    ))}
                    {cards.length === 0 && (
                      <p className="px-0.5 py-2 text-sm text-ink-faint">{t.columnEmpty}</p>
                    )}
                    {(rest > 0 || limit > CARDS_PER_PAGE) && (
                      <div className="flex gap-1">
                        {rest > 0 && (
                          <Button
                            variant="secondary"

                            className="flex-1"
                            onClick={() => {
                              setShown((s) => ({ ...s, [col.id]: limit + CARDS_PER_PAGE }))
                            }}
                          >
                            {t.showMore(Math.min(CARDS_PER_PAGE, rest), rest)}
                          </Button>
                        )}
                        {limit > CARDS_PER_PAGE && (
                          <Button
                            variant="secondary"

                            onClick={() => {
                              setShown((s) => ({ ...s, [col.id]: CARDS_PER_PAGE }))
                            }}
                          >
                            {t.showLess}
                          </Button>
                        )}
                      </div>
                    )}
                  </KanbanColumn>
                )
              })}
            </div>
            <DragOverlay>
              {drag.active && <TaskCardView task={drag.active} lifted tones={tones} />}
            </DragOverlay>
          </DndContext>
        </>
      )}

      {drag.reopen && (
        <ReopenReasonDialog
          taskTitle={drag.reopen.task.title}
          columnName={drag.reopen.to.name}
          onConfirm={drag.confirmReopen}
          onCancel={drag.cancelReopen}
        />
      )}
      <WipFullDialog
        person={wipPerson}
        wipLimit={project.wipLimit}
        onClose={() => {
          setWipPerson(null)
        }}
        onViewDoing={(id) => {
          setFilters({ labelIds: [], assigneeIds: [id] })
          setWipPerson(null)
        }}
      />
      {creating && (
        <TaskFormDialog
          projectId={project.id}
          save={(body) => create.mutateAsync(body)}
          onClose={() => {
            setCreating(false)
          }}
        />
      )}
      {opened && (
        <TaskDetailDialog
          initial={opened}
          canEdit={canManagePerm}
          projectStatus={project.status}
          onClose={() => {
            setOpened(null)
          }}
        />
      )}
    </div>
  )
}

/** Đang mở hộp thoại hoặc bảng nổi (chi tiết việc, chuông thông báo…) thì không tô sáng đè lên. */
const hasOpenDialog = () =>
  document.querySelector('[role="dialog"], [data-floating-panel]') !== null

/**
 * Lần đầu vào bảng Kanban: tự chạy "Xem từng bước" thay cho panel chữ. Bảng đã vẽ xong (BoardCanvas
 * chỉ gắn khi có dữ liệu) nên các phần tử cần tô đã có mặt. Đang mở hộp thoại thì bỏ qua, lần vào
 * sau mới chạy. Chỉ ghi khóa "đã xem" khi tour hiện được; lỗi thì mở panel chữ. Bảng chưa có việc
 * thì chưa vẽ cột và thẻ, tour sẽ cụt gần hết bước → cũng mở panel chữ, để dành tour cho lần sau.
 * Panel chữ đã bấm "Đã hiểu" thì không tự mở lại.
 */
function useFirstVisitTour({
  guide,
  steps,
  runTour,
  boardEmpty,
}: {
  guide: ReturnType<typeof useGuide>
  steps: readonly TourStep[]
  runTour: ReturnType<typeof useGuideTour>
  boardEmpty: boolean
}) {
  const { isFirstVisit, isTextUnread, markSeen, panelId, show } = guide
  const attempted = useRef(false)
  useEffect(() => {
    if (attempted.current) return
    // Hẹn sang nhịp sau rồi mới chạy: StrictMode gắn–gỡ–gắn thì lần hẹn đầu bị hủy, tour chạy một lần.
    const timer = window.setTimeout(() => {
      attempted.current = true
      if (!isFirstVisit() || hasOpenDialog()) return
      const showText = () => {
        if (isTextUnread()) show()
      }
      if (boardEmpty) {
        showText()
        return
      }
      void runTour(steps, showText, {
        onStarted: markSeen,
        // Trong lúc tải driver.js người dùng có thể đã mở hộp thoại hoặc tự bấm "?".
        canStart: () => !hasOpenDialog() && document.getElementById(panelId) === null,
      })
    }, 0)
    return () => {
      window.clearTimeout(timer)
    }
  }, [boardEmpty, isFirstVisit, isTextUnread, markSeen, panelId, runTour, show, steps])
}

/** Câu giải thích quyền ngay trên bảng: Member biết mình kéo được gì, CEO/Admin biết mình chỉ xem. */
function RoleNote({ boardRole }: { boardRole: BoardRole }) {
  if (boardRole === 'manager') return null
  return (
    <p data-tour="role-note" className="flex items-center gap-1.5 text-sm text-ink-muted">
      <Eye size={14} strokeWidth={2} aria-hidden />
      {boardRole === 'member' ? t.memberHint : t.readOnly}
    </p>
  )
}

/** Skeleton gần đúng kích thước thật: 4 cột, thẻ cao ~72px (ba hàng của TaskCardView). */
function BoardSkeleton() {
  return (
    <div aria-busy="true" aria-label={t.boardLabel} className="flex gap-2">
      {[0, 1, 2, 3].map((c) => (
        <div
          key={c}
          className="flex w-65 shrink-0 flex-col gap-1.5 rounded-md border border-line bg-subtle p-2"
        >
          <Skeleton className="h-5 w-24 bg-line" />
          {[0, 1, 2].map((r) => (
            <Skeleton key={r} className="h-18 w-full bg-surface" />
          ))}
        </div>
      ))}
    </div>
  )
}
