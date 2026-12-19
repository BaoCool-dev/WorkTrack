import { Lock, LockOpen } from 'lucide-react'
import { useState } from 'react'
import { ApiError } from '@/shared/api/http'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Button, Dialog, FormAlert, useToast } from '@/shared/ui'
import { useSetUserLocked, useUserImpact } from '../api/queries'
import { openManagedProjects } from '../model/managedProjects'
import type { AdminUser, UserImpact } from '../model/types'
import { ManagedProjectsNotice } from './ManagedProjectsNotice'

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
  // Chỉ khóa mới cần biết ảnh hưởng; mở khóa không hỏi số liệu.
  const impact = useUserImpact(user.id, lock)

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
      description={lock ? <LockDetails impact={impact.data} /> : t.unlockHint}
      icon={
        lock ? (
          <Lock size={16} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-bad" />
        ) : (
          <LockOpen
            size={16}
            strokeWidth={2}
            aria-hidden
            className="mt-0.5 shrink-0 text-ink-muted"
          />
        )
      }
      body={error ? <FormAlert message={error} /> : undefined}
    >
      <Button variant="secondary" onClick={onClose}>
        {messages.common.cancel}
      </Button>
      <Button
        variant={lock ? 'danger' : 'primary'}
        loading={setLocked.isPending || impact.isLoading}
        onClick={() => void confirm()}
      >
        {lock ? t.lock : t.unlock}
      </Button>
    </Dialog>
  )
}

/**
 * Mô tả khi khóa: câu mặc định + số việc chưa xong + khung dự án đang phụ trách (nguyên tắc 16/12/2026:
 * vẫn cho khóa nhưng nói rõ ảnh hưởng). Chưa có số liệu (đang tải/lỗi) → chỉ câu mặc định.
 */
function LockDetails({ impact }: { impact: UserImpact | undefined }) {
  return (
    <>
      <span className="block">{t.lockHint}</span>
      {impact && impact.openTaskCount > 0 && (
        <span className="block">{t.lockOpenTasks(formatNumber(impact.openTaskCount))}</span>
      )}
      {impact && (
        <ManagedProjectsNotice
          projects={openManagedProjects(impact)}
          action={t.lockManagedAction}
        />
      )}
    </>
  )
}
