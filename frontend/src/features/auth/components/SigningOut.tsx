import { WifiOff } from 'lucide-react'
import { useState } from 'react'
import { messages } from '@/shared/lib/messages'
import { Button } from '@/shared/ui'
import { useAuth, useSession } from '../hooks/useAuth'
import { AuthCard } from './AuthCard'

const t = messages.auth.signingOut

/** Chờ máy chủ xác nhận đăng xuất. Chưa xong thì không hiện form đăng nhập và không báo đã đăng xuất. */
export function SigningOut() {
  const session = useSession()
  const state = useAuth()
  const [retrying, setRetrying] = useState(false)
  const failed = state.status === 'signing-out' && state.failed
  const onRetry = async () => {
    setRetrying(true)
    await session.retry()
    setRetrying(false)
  }
  return (
    <AuthCard title={t.title} subtitle={t.subtitle}>
      <div role="status">
        {failed && (
          <div className="flex items-start gap-3 rounded-md border border-warn-border bg-warn-bg px-3 py-2">
            <WifiOff size={16} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-warn" />
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-warn">{t.failed}</p>
              <p className="text-sm text-ink">{t.hint}</p>
            </div>
          </div>
        )}
      </div>
      {failed && (
        <Button variant="secondary" loading={retrying} onClick={() => void onRetry()}>
          {t.retry}
        </Button>
      )}
    </AuthCard>
  )
}
