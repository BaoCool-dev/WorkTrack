import { Navigate, useSearchParams } from 'react-router'
import { AuthCard, LoginForm, SessionLoading, SigningOut, safeNext, useAuth } from '@/features/auth'
import { messages } from '@/shared/lib/messages'

export function LoginPage() {
  const { status, reconnecting } = useAuth()
  const [params] = useSearchParams()
  // Chưa biết còn phiên hay không mà máy chủ đang lỗi: vẫn cho đăng nhập, phần khôi phục phiên chạy ngầm.
  if (status === 'loading' && !reconnecting) return <SessionLoading />
  if (status === 'signing-out') return <SigningOut />
  // Đã đăng nhập mà mở /login → về trang định tới (hoặc trang của tôi).
  if (status === 'authenticated') return <Navigate to={safeNext(params.get('next'))} replace />
  return (
    <AuthCard
      eyebrow={messages.auth.welcome}
      title={messages.auth.loginTitle}
      subtitle={messages.auth.loginSubtitle}
    >
      <LoginForm />
      <p className="text-center text-sm text-ink-faint">{messages.auth.forgotPassword}</p>
      <p className="text-center text-sm text-ink-faint">{messages.auth.noAccount}</p>
    </AuthCard>
  )
}
