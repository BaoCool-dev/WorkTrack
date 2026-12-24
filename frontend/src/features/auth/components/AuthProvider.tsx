import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, type ReactNode } from 'react'
import { configureHttpAuth } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { useToast } from '@/shared/ui'
import { SessionContext } from '../model/context'
import { session as appSession, type Session } from '../model/session'

interface Props {
  children: ReactNode
  /** Test truyền phiên riêng; ứng dụng dùng phiên dùng chung. */
  session?: Session
}

export function AuthProvider({ children, session = appSession }: Props) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const prevStatus = useRef(session.getSnapshot().status)
  const wasReconnecting = useRef(false)

  useEffect(() => {
    configureHttpAuth({
      getToken: session.getToken,
      refresh: session.refresh,
      isReconnecting: session.isReconnecting,
      getOwner: session.getOwner,
    })
    void session.start()
    // Rời phiên (đăng xuất hoặc hết phiên) → xóa cache để người sau không thấy dữ liệu cũ.
    const unsubscribe = session.subscribe(() => {
      const status = session.getSnapshot().status
      const prev = prevStatus.current
      // Xóa thêm lần nữa khi đăng xuất xong: lệnh ghi dở có thể đã trả dữ liệu cũ về cache.
      if (
        (prev === 'authenticated' && status !== 'authenticated') ||
        (prev === 'signing-out' && status !== 'signing-out')
      )
        queryClient.clear()
      if (prev === 'authenticated' && status !== 'authenticated') toast.clear()
      // Chỉ báo khi máy chủ đã xác nhận.
      if (prev === 'signing-out' && status === 'anonymous') toast.show(messages.auth.loggedOut)
      prevStatus.current = status
      // Vừa nối lại được: tải lại những phần đã báo lỗi trong lúc mất kết nối.
      const reconnecting = session.isReconnecting()
      if (wasReconnecting.current && !reconnecting && status === 'authenticated')
        void queryClient.invalidateQueries({ predicate: (q) => q.state.status === 'error' })
      wasReconnecting.current = reconnecting
    })
    const onOnline = () => void session.retry()
    window.addEventListener('online', onOnline)
    return () => {
      unsubscribe()
      window.removeEventListener('online', onOnline)
      configureHttpAuth(null)
    }
  }, [session, queryClient, toast])

  return <SessionContext value={session}>{children}</SessionContext>
}
