import { WifiOff } from 'lucide-react'
import { useState } from 'react'
import { messages } from '@/shared/lib/messages'
import { Button } from '@/shared/ui'
import { useAuth, useSession } from '../hooks/useAuth'

const t = messages.auth.reconnect

/** T4: chưa làm mới được phiên vì máy chủ bận hoặc mất mạng. Phiên vẫn còn nên không đưa ra đăng nhập. */
export function ReconnectNotice() {
  const session = useSession()
  const { reconnecting } = useAuth()
  const [retrying, setRetrying] = useState(false)
  if (!reconnecting) return null
  const onRetry = async () => {
    setRetrying(true)
    await session.retry()
    setRetrying(false)
  }
  return (
    <div className="flex items-center gap-3 rounded-md border border-warn-border bg-warn-bg px-3 py-2">
      <WifiOff size={16} strokeWidth={2} aria-hidden className="shrink-0 text-warn" />
      <div role="status" className="min-w-0 flex-1">
        <p className="text-base font-semibold text-warn">{t.title}</p>
        <p className="text-sm text-ink">{t.hint}</p>
      </div>
      <Button variant="secondary" loading={retrying} onClick={() => void onRetry()}>
        {t.retry}
      </Button>
    </div>
  )
}
