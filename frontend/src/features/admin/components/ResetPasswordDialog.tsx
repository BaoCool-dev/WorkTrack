import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { Button, Dialog, FormAlert, useToast } from '@/shared/ui'
import { useSendPasswordReset } from '../api/queries'
import type { AdminUser } from '../model/types'

const t = messages.admin.users

/**
 * Xác nhận gửi link đặt lại mật khẩu (CF-01). Link chỉ đi qua email của người dùng, không hiện ở đây.
 * Lỗi hiện ngay trong hộp thoại để người dùng đọc kỹ (không dùng toast).
 */
export function ResetPasswordDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const toast = useToast()
  const send = useSendPasswordReset()
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setError(null)
    try {
      await send.mutateAsync(user.id)
      toast.show(t.resetSent)
      onClose()
    } catch (err) {
      setError(
        err instanceof ApiError
          ? (t.resetErrors[err.code] ?? err.message)
          : messages.errors.unknown,
      )
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={t.resetTitle(user.fullName)}
      description={t.resetHint(user.email)}
      icon={
        <KeyRound
          size={16}
          strokeWidth={2}
          aria-hidden
          className="mt-0.5 shrink-0 text-ink-muted"
        />
      }
      body={error ? <FormAlert message={error} /> : undefined}
    >
      <Button variant="secondary" onClick={onClose}>
        {messages.common.cancel}
      </Button>
      <Button loading={send.isPending} onClick={() => void confirm()}>
        {t.resetConfirm}
      </Button>
    </Dialog>
  )
}
