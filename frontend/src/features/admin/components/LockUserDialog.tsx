import { Lock, LockOpen } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { Button, Dialog, FormAlert, useToast } from '@/shared/ui'
import { useSetUserLocked } from '../api/queries'
import type { AdminUser } from '../model/types'

const t = messages.admin.users

/** Đổi mã lỗi nghiệp vụ sang câu tiếng Việt; mã khác dùng câu server trả về. */
function lockErrorMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return messages.errors.unknown
  return t.lockErrors[err.code] ?? err.message
}

/**
 * Xác nhận khóa/mở khóa tài khoản (CF-01). Tài khoản đang khóa (`disabled`) → mở khóa,
 * còn lại → khóa. Lỗi hiện ngay trong hộp thoại để người dùng đọc kỹ (không dùng toast).
 */
export function LockUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const toast = useToast()
  const setLocked = useSetUserLocked()
  const [error, setError] = useState<string | null>(null)
  const lock = user.status !== 'disabled'

  const confirm = async () => {
    setError(null)
    try {
      await setLocked.mutateAsync({ id: user.id, lock })
      toast.show(lock ? t.locked : t.unlocked)
      onClose()
    } catch (err) {
      setError(lockErrorMessage(err))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={lock ? t.lockTitle(user.fullName) : t.unlockTitle(user.fullName)}
      description={lock ? t.lockHint : t.unlockHint}
      icon={
        lock ? (
          <Lock size={16} strokeWidth={2} aria-hidden className="text-bad" />
        ) : (
          <LockOpen size={16} strokeWidth={2} aria-hidden className="text-ink-muted" />
        )
      }
      body={error ? <FormAlert message={error} /> : undefined}
    >
      <Button variant="secondary" onClick={onClose}>
        {messages.common.cancel}
      </Button>
      <Button
        variant={lock ? 'danger' : 'primary'}
        loading={setLocked.isPending}
        onClick={() => void confirm()}
      >
        {lock ? t.lock : t.unlock}
      </Button>
    </Dialog>
  )
}
