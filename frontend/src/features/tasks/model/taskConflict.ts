import { formatDate } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import type { TaskFormInput } from './schemas'
import type { Task } from './types'

const t = messages.tasks

/** Các trường PUT /tasks/{id} ghi đè. Cột, giờ… không nằm trong form nên không tính là xung đột. */
export const TASK_FIELDS = [
  'title',
  'description',
  'storyPoint',
  'assigneeId',
  'dueDate',
  'labelIds',
] as const
export type TaskField = (typeof TASK_FIELDS)[number]
export type TaskFieldValues = Pick<TaskFormInput, TaskField>

/** Khi việc đã hoàn thành, server khóa các trường này nên không giữ phần người dùng nhập. */
const LOCKED_WHEN_DONE: readonly TaskField[] = ['storyPoint', 'assigneeId', 'dueDate']
const isLocked = (task: Task, f: TaskField) =>
  task.column.statusGroup === 'done' && LOCKED_WHEN_DONE.includes(f)

export function taskFieldValues(task?: Task): TaskFieldValues {
  return {
    title: task?.title ?? '',
    description: task?.description ?? '',
    storyPoint: task?.storyPoint == null ? '' : String(task.storyPoint),
    assigneeId: task?.assignee?.id ?? '',
    dueDate: task?.dueDate ?? '',
    labelIds: task?.labels.map((l) => l.id) ?? [],
  }
}

function fieldKey(v: TaskFieldValues, f: TaskField): string {
  // Thứ tự nhãn không có nghĩa: gắn lại cùng bộ nhãn không phải là thay đổi.
  return f === 'labelIds'
    ? [...v.labelIds].sort((a, b) => a.localeCompare(b)).join(',')
    : v[f].trim()
}

export function changedFields(a: TaskFieldValues, b: TaskFieldValues): TaskField[] {
  return TASK_FIELDS.filter((f) => fieldKey(a, f) !== fieldKey(b, f))
}

export interface TaskConflict {
  latest: Task
  /** Trường đã bị đổi trên server và khác với phần người dùng đang nhập. */
  changed: TaskField[]
  /** Trong đó, những trường người dùng cũng đã sửa và còn giữ được. */
  alsoEdited: TaskField[]
  /** Việc vừa hoàn thành: những trường người dùng đã sửa nhưng server không cho đổi nữa. */
  locked: TaskField[]
}

/** So bản lúc mở form với bản mới nhất; null = lưu được, không đè lên thay đổi của ai. */
export function findConflict(base: Task, latest: Task, mine: TaskFieldValues): TaskConflict | null {
  const before = taskFieldValues(base)
  const now = taskFieldValues(latest)
  // Bản mới trùng với phần đang nhập (vd. lần lưu trước đã ghi nhưng mất phản hồi) thì không mất gì.
  const unlikeMine = changedFields(now, mine)
  const changed = changedFields(before, now).filter((f) => unlikeMine.includes(f))
  const edited = changedFields(before, mine)
  const locked = edited.filter((f) => isLocked(latest, f) && unlikeMine.includes(f))
  if (changed.length === 0 && locked.length === 0) return null
  const alsoEdited = changed.filter((f) => edited.includes(f) && !locked.includes(f))
  return { latest, changed, alsoEdited, locked }
}

/** Bản mới làm nền, giữ lại những trường người dùng đã tự sửa. */
export function mergeEdits(
  base: Task,
  latest: Task,
  mine: TaskFieldValues,
): { values: TaskFieldValues; kept: TaskField[] } {
  const kept = changedFields(taskFieldValues(base), mine).filter((f) => !isLocked(latest, f))
  const keptValues = Object.fromEntries(kept.map((f) => [f, mine[f]])) as Partial<TaskFieldValues>
  return { values: { ...taskFieldValues(latest), ...keptValues }, kept }
}

export function fieldLabel(f: TaskField): string {
  const names: Record<TaskField, string> = {
    title: t.form.title,
    description: t.form.description,
    storyPoint: t.form.storyPoint,
    assigneeId: t.form.assignee,
    dueDate: t.form.dueDate,
    labelIds: t.form.labels,
  }
  return names[f]
}

/** Giá trị mới của một trường, viết cho người đọc. */
export function fieldText(task: Task, f: TaskField): string {
  const texts: Record<TaskField, string | null> = {
    title: task.title,
    description: task.description,
    storyPoint: task.storyPoint === null ? t.form.noStoryPoint : String(task.storyPoint),
    assigneeId: task.assignee?.name ?? t.detail.unassigned,
    dueDate: formatDate(task.dueDate),
    labelIds: task.labels.map((l) => l.name).join(', '),
  }
  return texts[f] || t.form.conflict.empty
}
