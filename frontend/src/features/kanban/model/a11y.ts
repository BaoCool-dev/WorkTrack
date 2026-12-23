import type { Announcements, ScreenReaderInstructions, UniqueIdentifier } from '@dnd-kit/core'

import type { BoardColumn } from '@/features/projects'
import type { Task } from '@/features/tasks'
import { messages } from '@/shared/lib/messages'

const t = messages.kanban.a11y

export const screenReaderInstructions: ScreenReaderInstructions = { draggable: t.instructions }

/**
 * Câu tiếng Việt cho vùng aria-live của dnd-kit (quy tắc 13: mọi chữ hiển thị/đọc lên là tiếng Việt).
 * Id kéo/thả có tiền tố `task:`/`col:` (xem dnd.ts) nên phải đổi id → tên thẻ, tên cột trước khi đọc.
 * `blockedReason` (tùy chọn): lý do cột bị chặn với thẻ đang kéo, null nếu được thả — để không đọc
 * "Đã thả thẻ vào cột …" khi thực tế thẻ giữ nguyên chỗ cũ.
 */
export function boardAnnouncements(
  tasks: Task[],
  columns: BoardColumn[],
  blockedReason?: (taskId: string, columnId: string) => string | null,
): Announcements {
  const taskById = new Map(tasks.map((x) => [x.id, x]))
  const colName = new Map(columns.map((c) => [c.id, c.name]))

  const taskIdOf = (id: UniqueIdentifier) => String(id).replace(/^task:/, '')
  const cardTitle = (id: UniqueIdentifier) => taskById.get(taskIdOf(id))?.title ?? ''

  // Thả lên một thẻ khác nghĩa là thả vào cột của thẻ đó.
  const columnIdOf = (id: UniqueIdentifier | undefined): string | undefined => {
    if (id === undefined) return undefined
    const raw = String(id)
    if (raw.startsWith('col:')) return colName.has(raw.slice(4)) ? raw.slice(4) : undefined
    return taskById.get(taskIdOf(raw))?.column.id
  }
  const reasonFor = (active: UniqueIdentifier, columnId: string) =>
    blockedReason?.(taskIdOf(active), columnId) ?? null

  return {
    onDragStart: ({ active }) => t.picked(cardTitle(active.id)),
    onDragOver: ({ active, over }) => {
      const colId = columnIdOf(over?.id)
      if (colId === undefined) return t.outside(cardTitle(active.id))
      const name = colName.get(colId) ?? ''
      const reason = reasonFor(active.id, colId)
      return reason
        ? t.overBlocked(cardTitle(active.id), name, reason)
        : t.over(cardTitle(active.id), name)
    },
    onDragEnd: ({ active, over }) => {
      const colId = columnIdOf(over?.id)
      if (colId === undefined) return t.droppedOutside(cardTitle(active.id))
      const name = colName.get(colId) ?? ''
      const reason = reasonFor(active.id, colId)
      return reason
        ? t.droppedBlocked(cardTitle(active.id), name, reason)
        : t.dropped(cardTitle(active.id), name)
    },
    onDragCancel: ({ active }) => t.cancelled(cardTitle(active.id)),
  }
}
