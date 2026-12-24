import { useDraggable, useDroppable } from '@dnd-kit/core'

import { TaskLabels, type Task } from '@/features/tasks'
import { cn } from '@/shared/lib/cn'
import { formatHours, formatHoursValue, formatNumber, overdueDays } from '@/shared/lib/format'
import { getHoursLevel } from '@/shared/lib/hoursLevel'
import { messages } from '@/shared/lib/messages'
import { Avatar, barClass, HoursLevelMark } from '@/shared/ui'

import { taskDndId } from '../model/dnd'

const t = messages.kanban

export interface CardDnd {
  task: Task
  draggable: boolean
  onOpen: (task: Task) => void
  /** Màu nhãn theo thứ tự nhãn của dự án (bảng tính một lần ở KanbanBoard). */
  tones?: ReadonlyMap<string, number>
  /** Giá trị data-tour cho "Xem từng bước" ('my-card' hoặc 'card'). */
  tour?: string
}

/**
 * Thẻ trên bảng. Vừa kéo được (nếu có quyền) vừa là đích thả: thả lên thẻ khác = chèn vào trước thẻ đó.
 * Khi đang kéo, chỗ cũ hiện khung nét đứt cùng chiều cao để cột không bị nhảy.
 */
export function DraggableTaskCard({ task, draggable, onOpen, tones, tour }: CardDnd) {
  const id = taskDndId(task.id)
  const drag = useDraggable({ id, data: { taskId: task.id }, disabled: !draggable })
  const drop = useDroppable({ id, data: { columnId: task.column.id, taskId: task.id } })

  const setRef = (el: HTMLElement | null) => {
    drag.setNodeRef(el)
    drop.setNodeRef(el)
  }

  if (drag.isDragging) {
    return (
      // Vẽ lại thẻ ở dạng ẩn bên trong khung nét đứt → chỗ trống cao đúng bằng thẻ thật.
      <div
        ref={setRef}
        className="rounded-md border border-dashed border-line-strong bg-page"
        aria-hidden
      >
        <div className="invisible">
          <TaskCardView task={task} tones={tones} />
        </div>
      </div>
    )
  }
  return (
    <div
      ref={setRef}
      data-tour={tour}
      {...drag.listeners}
      {...drag.attributes}
      aria-roledescription={draggable ? t.cardRole : undefined}
      aria-label={draggable ? t.dragHandle(task.title) : task.title}
      onClick={() => {
        onOpen(task)
      }}
      onKeyDown={(e) => {
        // Enter mở chi tiết; Space để dnd-kit bắt đầu kéo bằng bàn phím.
        if (e.key === 'Enter') onOpen(task)
        else drag.listeners?.onKeyDown?.(e)
      }}
      className={cn(
        'rounded-md focus-visible:outline-2 focus-visible:outline-accent',
        // Bàn tay nắm = kéo được; ngón trỏ = chỉ bấm mở chi tiết.
        draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
      )}
    >
      <TaskCardView task={task} tones={tones} />
    </div>
  )
}

/** Phần hiển thị thuần của thẻ — dùng lại cho bản nổi (DragOverlay) khi đang kéo. */
export function TaskCardView({
  task,
  lifted = false,
  tones,
}: {
  task: Task
  lifted?: boolean
  tones?: ReadonlyMap<string, number>
}) {
  // Giờ thực tế = giờ log trên chính việc + giờ log trên các việc con (server tính sẵn, R07).
  const actualHours = task.actualMinutes / 60
  const hasEstimate = task.estimatedMinutes !== null
  const estHours = (task.estimatedMinutes ?? 0) / 60
  const level = getHoursLevel(actualHours, estHours)
  const overdue = task.column.statusGroup === 'done' ? 0 : overdueDays(task.dueDate)
  const fill = estHours > 0 ? Math.min(100, (actualHours / estHours) * 100) : 0

  return (
    <article
      className={cn(
        'flex flex-col gap-1.5 rounded-md border border-line bg-surface p-2.5',
        lifted && 'border-accent',
      )}
    >
      <div className="flex items-start gap-2">
        {/* Tối đa 2 dòng: tên việc tiếng Việt thường dài, 1 dòng bị cắt mất nghĩa. Cột không còn cuộn riêng nên không cần ép mọi thẻ cao bằng nhau. */}
        <h3
          title={task.title}
          className="line-clamp-2 flex-1 text-base leading-snug font-semibold text-ink"
        >
          {task.title}
        </h3>
        {task.storyPoint !== null && (
          <span className="num shrink-0 rounded-sm bg-subtle px-1.5 py-px text-sm font-semibold text-ink-muted">
            {t.sp(task.storyPoint)}
          </span>
        )}
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-line" aria-hidden>
        <div
          data-testid="hours-fill"
          className={cn('h-full', barClass[level])}
          style={{ width: `${String(fill)}%` }}
        />
      </div>
      {/* Hàng meta: giờ · việc con · quá hạn bên trái, người nhận căn phải. Nhãn tách hàng riêng (19/12)
          để không tranh chỗ với avatar: trước đây chip bị bóp thành "Mo", "K t".
          Cột hẹp (1366px) thì "Quá hạn N ngày" xuống dòng trong nhóm bên trái thay vì bị cắt. */}
      <div className="flex min-w-0 items-center gap-1.5 text-sm text-ink-muted">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5">
          {hasEstimate ? (
            <span className="num inline-flex shrink-0 items-center gap-1">
              <HoursLevelMark level={level} labelled />
              {t.hours(formatHoursValue(actualHours), formatHoursValue(estHours))}
            </span>
          ) : (
            // Việc con (và việc cha chưa ước lượng) không có định mức → chỉ hiện giờ đã log, không xếp mức.
            actualHours > 0 && <span className="num shrink-0">{formatHours(actualHours)}</span>
          )}
          {task.subtaskCount > 0 && (
            <span className="num inline-flex shrink-0 gap-1.5">
              <span aria-hidden>·</span>
              <span>{t.subtasks(task.subtaskDoneCount, task.subtaskCount)}</span>
            </span>
          )}
          {overdue > 0 && (
            // Chỉ việc chưa hoàn thành mới "quá hạn": việc đã Done trễ hạn được tính ở báo cáo tuân thủ, không nhắc trên thẻ.
            // Không có dấu "·" phía trước: khi xuống dòng, dấu sẽ đứng một mình ở đầu dòng.
            <span data-tour="overdue" className="num shrink-0 font-semibold text-bad">
              {t.overdue(formatNumber(overdue))}
            </span>
          )}
        </div>
        <span className="ml-auto shrink-0">
          {task.assignee ? (
            <Avatar name={task.assignee.name} size={24} />
          ) : (
            <span className="text-ink-faint">{t.unassigned}</span>
          )}
        </span>
      </div>
      {task.labels.length > 0 && (
        <TaskLabels labels={task.labels} tones={tones} max={2} className="flex min-w-0 gap-1" />
      )}
    </article>
  )
}
