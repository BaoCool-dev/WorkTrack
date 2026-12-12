import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Button, Dialog, FormAlert, useToast } from '@/shared/ui'
import type { Label } from '../model/types'

const t = messages.tasks.labels

export interface DeleteLabelDialogProps {
  label: Label
  /** Hàm xóa: nhãn chung và nhãn dự án gọi hai endpoint khác nhau nên truyền từ ngoài vào. */
  remove: (labelId: string) => Promise<unknown>
  pending: boolean
  onClose: () => void
}

/** Xác nhận xóa; nhãn đang dùng thì khóa nút kèm lý do, lỗi LABEL_IN_USE từ server (dữ liệu cũ) hiện ngay trong hộp thoại. */
export function DeleteLabelDialog({ label, remove, pending, onClose }: DeleteLabelDialogProps) {
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const inUse = label.taskCount > 0
  const confirm = async () => {
    setError(null)
    try {
      await remove(label.id)
      toast.show(t.removed)
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : messages.errors.unknown)
    }
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={t.removeTitle(label.name)}
      description={inUse ? t.removeInUse(formatNumber(label.taskCount)) : t.removeHint}
      icon={<Trash2 size={16} strokeWidth={2} aria-hidden className="text-bad" />}
      body={
        error ? (
          <FormAlert message={error} />
        ) : inUse ? (
          <p className="text-sm text-ink-muted">{t.removeBlocked}</p>
        ) : undefined
      }
    >
      <Button variant="secondary" onClick={onClose}>
        {messages.common.cancel}
      </Button>
      <Button variant="danger" disabled={inUse} loading={pending} onClick={() => void confirm()}>
        {t.remove}
      </Button>
    </Dialog>
  )
}
