import { useState } from 'react'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { Button, Dialog, FormAlert, useToast } from '@/shared/ui'

const t = messages.admin.org

/**
 * Xác nhận xóa, theo mẫu DeleteLabelDialog.
 * Biết trước mục đang được dùng (blockedReason) thì khóa nút và nói lý do ngay trong mô tả,
 * vì backend chắc chắn sẽ chặn. Lỗi từ server (dữ liệu vừa đổi) vẫn hiện trong hộp thoại.
 */
export function ConfirmDeleteDialog({
  name,
  onConfirm,
  onClose,
  blockedReason,
}: {
  name: string
  onConfirm: () => Promise<unknown>
  onClose: () => void
  /** Có giá trị → không xóa được, nút Xóa bị khóa và câu này là mô tả. */
  blockedReason?: string
}) {
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const blocked = Boolean(blockedReason)
  const confirm = async () => {
    setPending(true)
    setError(null)
    try {
      await onConfirm()
      toast.show(t.deleted)
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : messages.errors.unknown)
      setPending(false)
    }
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={t.confirmDeleteTitle(name)}
      description={blockedReason ?? t.confirmDelete}
      body={error ? <FormAlert message={error} /> : undefined}
    >
      <Button variant="secondary" onClick={onClose}>
        {messages.common.cancel}
      </Button>
      <Button variant="danger" disabled={blocked} loading={pending} onClick={() => void confirm()}>
        {t.remove}
      </Button>
    </Dialog>
  )
}
