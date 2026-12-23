import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { UNREAD_POLL_MS } from '../model/types'
import { notificationsApi } from './notificationsApi'

export const notificationKeys = {
  all: ['notifications'] as const,
  list: () => [...notificationKeys.all, 'list'] as const,
  unread: () => [...notificationKeys.all, 'unread'] as const,
}

export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unread(),
    queryFn: notificationsApi.unreadCount,
    select: (d) => d.count,
    refetchInterval: UNREAD_POLL_MS,
    // Quay lại tab thì hỏi ngay, không chờ hết chu kỳ (mặc định app tắt refetch khi focus).
    refetchOnWindowFocus: true,
  })
}

/**
 * Danh sách chỉ tải khi mở chuông, và tải lại mỗi lần mở: staleTime mặc định 30 giây của app làm
 * danh sách cũ hơn số chưa đọc (chuông báo 2 mà danh sách chỉ có 1).
 */
export function useNotifications(enabled: boolean) {
  return useQuery({
    queryKey: notificationKeys.list(),
    queryFn: notificationsApi.list,
    enabled,
    staleTime: 0,
  })
}

function useInvalidateAll() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: notificationKeys.all })
}

export function useMarkRead() {
  const invalidate = useInvalidateAll()
  return useMutation({ mutationFn: notificationsApi.markRead, onSuccess: invalidate })
}

export function useMarkAllRead() {
  const invalidate = useInvalidateAll()
  return useMutation({ mutationFn: notificationsApi.markAllRead, onSuccess: invalidate })
}
