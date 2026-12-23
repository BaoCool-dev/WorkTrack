import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core'
import { useState } from 'react'

import type { BoardColumn, Transition } from '@/features/projects'
import { hasPendingSubtasks, reviewColumnId, type Task } from '@/features/tasks'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { useToast } from '@/shared/ui'

import { useMoveTask } from '../api/queries'
import { columnTasks, dropPosition, wipByAssignee } from '../model/boardState'
import { checkDrop, type BoardRole, type DropCheck } from '../model/dropRules'

const t = messages.kanban.move

interface Options {
  projectId: string
  tasks: readonly Task[]
  columns: readonly BoardColumn[]
  transitions: Transition[]
  boardRole: BoardRole
  viewerId: string
  wipLimit: number
  /** Mở hộp thoại "Không thể nhận thêm việc" cho người này. */
  onWipFull: (person: { id: string; name: string }) => void
}

/** Lần chuyển đang chờ người dùng nhập lý do mở lại (việc đã hoàn thành → cột chưa hoàn thành). */
export interface PendingReopen {
  task: Task
  to: BoardColumn
  position: number
  version: number
}

/** Đích thả đọc từ dữ liệu droppable: thẻ (chèn trước thẻ đó) hoặc khoảng trống của cột (cuối cột). */
function readTarget(e: DragEndEvent): { columnId: string; overTaskId: string | null } | null {
  const data = e.over?.data.current as { columnId?: string; taskId?: string } | undefined
  if (!data?.columnId) return null
  return { columnId: data.columnId, overTaskId: data.taskId ?? null }
}

/**
 * Toàn bộ logic kéo thả của bảng, tách khỏi phần vẽ để dễ đọc:
 * kiểm luật trước khi gửi (chặn có lý do) → gửi lạc quan → toast "Hoàn tác" hoặc dải lỗi.
 */
export function useBoardDrag(o: Options) {
  const move = useMoveTask(o.projectId)
  const toast = useToast()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [reopen, setReopen] = useState<PendingReopen | null>(null)

  const wip = wipByAssignee(o.tasks)
  const columnById = new Map(o.columns.map((c) => [c.id, c]))
  const active = o.tasks.find((x) => x.id === activeId) ?? null

  const check = (task: Task, toColumnId: string): DropCheck => {
    const from = columnById.get(task.column.id)
    const to = columnById.get(toColumnId)
    if (!from || !to) return { ok: false, code: 'no_rule', reason: messages.kanban.loadError }
    return checkDrop({
      task,
      from,
      to,
      transitions: o.transitions,
      boardRole: o.boardRole,
      viewerId: o.viewerId,
      wipCount: task.assignee ? (wip.get(task.assignee.id) ?? 0) : 0,
      wipLimit: o.wipLimit,
    })
  }

  /** Lỗi server: WIP → hộp thoại; thiếu Story Point (R02) → câu riêng; lỗi nghiệp vụ → câu của server; còn lại (mạng/5xx) → câu chuẩn. */
  const handleError = (task: Task, err: unknown) => {
    if (err instanceof ApiError && err.code === 'TASK_WIP_LIMIT' && task.assignee) {
      o.onWipFull(task.assignee)
      return
    }
    if (err instanceof ApiError && err.code === 'TASK_STORY_POINT_REQUIRED') {
      setSaveError(t.reverted(t.storyPointRequired)) // R02: câu cố định, không phụ thuộc câu của server
      return
    }
    const known = err instanceof ApiError && err.status > 0 && err.status < 500
    setSaveError(known ? t.reverted(err.message) : t.saveFailed)
  }

  const send = (
    task: Task,
    to: BoardColumn,
    position: number,
    version: number,
    undoable: boolean,
    reason?: string,
  ) => {
    setSaveError(null)
    const fromColumnId = task.column.id
    const fromPosition = task.position
    move.mutate(
      {
        taskId: task.id,
        columnId: to.id,
        position,
        version,
        reason,
        column: { id: to.id, name: to.name, statusGroup: to.statusGroup },
      },
      {
        onError: (err) => {
          handleError(task, err)
        },
        onSuccess: (saved) => {
          // Cảnh báo việc con chưa xong (CF-09) hiện cả khi thao tác là lần hoàn tác:
          // người dùng vẫn cần biết việc cha đang chờ nghiệm thu khi còn việc con dở.
          if (!undoable) {
            if (isReviewWarning(saved, fromColumnId, to, o.columns)) {
              toast.show(moveMessage(saved, fromColumnId, to, o.columns))
            }
            return
          }
          const msg = moveMessage(saved, fromColumnId, to, o.columns)
          // Chỉ cho hoàn tác khi đường quay lại cũng hợp lệ (vd. Member không kéo ngược ra khỏi Done).
          const back = columnById.get(fromColumnId)
          const canUndo = back !== undefined && check(saved, fromColumnId).ok
          toast.show(
            msg,
            canUndo
              ? {
                  label: t.undo,
                  onClick: () => {
                    // Hoàn tác một lần đưa vào Done cũng là mở lại → vẫn phải hỏi lý do.
                    if (isReopen(saved.column.statusGroup, back)) {
                      setReopen({
                        task: saved,
                        to: back,
                        position: fromPosition,
                        version: saved.version,
                      })
                      return
                    }
                    send(saved, back, fromPosition, saved.version, false)
                  },
                }
              : undefined,
          )
        },
      },
    )
  }

  const onDragStart = (e: DragStartEvent) => {
    const id = (e.active.data.current as { taskId?: string } | undefined)?.taskId
    setActiveId(id ?? null)
  }

  const onDragEnd = (e: DragEndEvent) => {
    const task = active
    setActiveId(null)
    const target = readTarget(e)
    if (!task || !target) return
    const to = columnById.get(target.columnId)
    if (!to) return

    const verdict = check(task, to.id)
    if (!verdict.ok) {
      // Không bao giờ chặn im lặng: WIP có hộp thoại riêng, các lý do khác báo bằng toast lỗi (không dùng ✓).
      if (verdict.code === 'wip' && task.assignee) o.onWipFull(task.assignee)
      else toast.error(verdict.reason)
      return
    }

    const position = dropPosition(o.tasks, task.id, to.id, target.overTaskId)
    const unchanged = to.id === task.column.id && position === indexInColumn(o.tasks, task)
    if (unchanged) return
    // Mở lại việc đã hoàn thành: server bắt buộc lý do (CF-04) → hỏi trước, chưa gửi gì.
    if (isReopen(task.column.statusGroup, to)) {
      setReopen({ task, to, position, version: task.version })
      return
    }
    send(task, to, position, task.version, true)
  }

  return {
    active,
    saveError,
    dismissError: () => {
      setSaveError(null)
    },
    /** Lý do không thả được thẻ vào cột (null = được thả) — cho câu đọc của trình đọc màn hình. */
    blockedReason: (taskId: string, columnId: string): string | null => {
      const task = o.tasks.find((x) => x.id === taskId)
      if (!task) return null
      const v = check(task, columnId)
      return v.ok ? null : v.reason
    },
    /** Trạng thái vùng thả của từng cột khi đang kéo — dùng để tô màu và ghi lý do bị chặn. */
    dropStateFor: (columnId: string) => {
      if (!active) return null
      const v = check(active, columnId)
      return v.ok ? { ok: true as const } : { ok: false as const, reason: v.reason }
    },
    /** Lần mở lại đang chờ lý do; null khi không có hộp thoại nào mở. */
    reopen,
    confirmReopen: (reason: string) => {
      if (!reopen) return
      setReopen(null)
      send(reopen.task, reopen.to, reopen.position, reopen.version, true, reason)
    },
    cancelReopen: () => {
      setReopen(null)
    },
    onDragStart,
    onDragEnd,
    onDragCancel: () => {
      setActiveId(null)
    },
  }
}

/**
 * Câu toast sau khi lưu. CF-09: đưa việc cha vào cột chờ nghiệm thu khi còn việc con chưa xong
 * thì vẫn cho chuyển (không chặn) nhưng nhắc rõ — Manager sẽ cân nhắc khi nghiệm thu.
 */
function moveMessage(
  saved: Task,
  fromColumnId: string,
  to: BoardColumn,
  columns: readonly BoardColumn[],
): string {
  if (fromColumnId === to.id) return t.reordered
  if (isReviewWarning(saved, fromColumnId, to, columns)) {
    return t.reviewSubtasksWarning(
      formatNumber(saved.subtaskDoneCount),
      formatNumber(saved.subtaskCount),
    )
  }
  return t.moved(to.name)
}

// Việc cha vừa vào cột "Chờ nghiệm thu" mà còn việc con chưa xong → cảnh báo, không chặn.
function isReviewWarning(
  saved: Task,
  fromColumnId: string,
  to: BoardColumn,
  columns: readonly BoardColumn[],
): boolean {
  return fromColumnId !== to.id && to.id === reviewColumnId(columns) && hasPendingSubtasks(saved)
}

// Rời nhóm done sang cột chưa hoàn thành = mở lại việc đã xong.
function isReopen(fromGroup: Task['column']['statusGroup'], to: BoardColumn): boolean {
  return fromGroup === 'done' && to.statusGroup !== 'done'
}

function indexInColumn(tasks: readonly Task[], task: Task): number {
  return columnTasks(tasks, task.column.id).findIndex((x) => x.id === task.id)
}
