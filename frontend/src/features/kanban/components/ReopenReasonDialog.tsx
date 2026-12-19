import { useId, useState } from 'react'

import { cn } from '@/shared/lib/cn'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Button, Dialog, DiscardButtons, useDiscardGuard } from '@/shared/ui'

const t = messages.kanban.move

/** Khớp domain.ReopenReasonMaxLen ở server. */
export const REOPEN_REASON_MAX = 500

export interface ReopenReasonDialogProps {
  taskTitle: string
  columnName: string
  onConfirm: (reason: string) => void
  onCancel: () => void
}

/** Kiểm sớm ở client; server kiểm lại (ValidateReopenReason: cắt khoảng trắng, 1–500 ký tự). */
function validateReason(reason: string): string | undefined {
  const trimmed = reason.trim()
  if (trimmed === '') return t.reopenRequired
  if (Array.from(trimmed).length > REOPEN_REASON_MAX)
    return t.reopenTooLong(formatNumber(REOPEN_REASON_MAX))
  return undefined
}

/**
 * Hỏi lý do khi đưa việc đã hoàn thành về cột đang làm (CF-04).
 * Vì sao bắt buộc: việc đã xong bị làm lại ảnh hưởng báo cáo, nên cần biết lý do trong nhật ký hoạt động.
 */
export function ReopenReasonDialog({
  taskTitle,
  columnName,
  onConfirm,
  onCancel,
}: ReopenReasonDialogProps) {
  const formId = useId()
  const reasonId = useId()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | undefined>()
  // Nguyên tắc 5: đã gõ lý do mà bấm Hủy/Esc thì hỏi trước, tránh mất đoạn đã viết.
  // Bỏ thay đổi = hủy việc chuyển cột như trước (onCancel đưa thẻ về chỗ cũ).
  const guard = useDiscardGuard(reason.trim() !== '', onCancel)

  const body = (
    <form
      id={formId}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const invalid = validateReason(reason)
        setError(invalid)
        if (!invalid) onConfirm(reason.trim())
      }}
      className="flex flex-col gap-1"
    >
      <label htmlFor={reasonId} className="text-sm font-semibold text-ink-muted">
        {t.reopenReason}
      </label>
      <textarea
        id={reasonId}
        rows={4}
        value={reason}
        placeholder={t.reopenPlaceholder}
        aria-required
        aria-invalid={error ? true : false}
        aria-describedby={`${reasonId}-hint`}
        onChange={(e) => {
          setReason(e.target.value)
        }}
        className={cn(
          'rounded-md border bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-faint',
          'focus:ring-1 focus:outline-none',
          error
            ? 'border-bad focus:border-bad focus:ring-bad'
            : 'border-line-strong focus:border-accent focus:ring-accent',
        )}
      />
      <div id={`${reasonId}-hint`} className="flex items-center gap-2 text-sm">
        {error && <span className="text-bad">{error}</span>}
        <span className="num ml-auto text-ink-faint">
          {formatNumber(Array.from(reason).length)}/{formatNumber(REOPEN_REASON_MAX)}
        </span>
      </div>
    </form>
  )

  return (
    <Dialog
      open
      onClose={guard.requestClose}
      size="lg"
      title={guard.asking ? messages.common.discardTitle : t.reopenTitle}
      description={
        guard.asking ? messages.common.discardHint : t.reopenDescription(taskTitle, columnName)
      }
      body={body}
    >
      {guard.asking ? (
        <DiscardButtons onKeep={guard.keepEditing} onDiscard={guard.discard} />
      ) : (
        <>
          <Button variant="secondary" onClick={guard.requestClose}>
            {t.reopenCancel}
          </Button>
          <Button type="submit" form={formId}>
            {t.reopenConfirm}
          </Button>
        </>
      )}
    </Dialog>
  )
}
