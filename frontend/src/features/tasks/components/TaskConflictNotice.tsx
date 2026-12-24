import { messages } from '@/shared/lib/messages'
import { fieldLabel, fieldText, type TaskConflict } from '../model/taskConflict'

const t = messages.tasks.form.conflict

/** Liệt kê trường đã bị đổi kèm giá trị mới, để người dùng so trước khi chọn. */
export function TaskConflictNotice({ conflict }: { conflict: TaskConflict }) {
  const { latest, changed, alsoEdited, locked } = conflict
  return (
    <div className="flex flex-col gap-3">
      {changed.length > 0 && (
        <ul
          aria-label={t.listLabel}
          className="flex flex-col divide-y divide-line rounded-md border border-line"
        >
          {changed.map((f) => (
            <li key={f} className="flex flex-col gap-0.5 px-3 py-2">
              <span className="text-sm font-semibold text-ink-muted">{fieldLabel(f)}</span>
              <span className="max-h-40 overflow-y-auto text-base wrap-anywhere whitespace-pre-wrap text-ink">
                {fieldText(latest, f)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {locked.length > 0 && (
        <p className="rounded-md border border-warn-border bg-warn-bg px-3 py-2 text-sm text-warn">
          {t.locked(locked.map(fieldLabel).join(', '))}
        </p>
      )}
      {alsoEdited.length > 0 && (
        <p className="rounded-md border border-warn-border bg-warn-bg px-3 py-2 text-sm text-warn">
          {t.alsoEdited(alsoEdited.map(fieldLabel).join(', '))}
        </p>
      )}
    </div>
  )
}
