export const NOTIFICATION_TYPES = [
  'task_assigned',
  'task_commented',
  'review_rejected',
  'review_approved',
] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

/** Loại giao diện biết cách hiện; máy chủ mới hơn gửi loại lạ thì dùng câu chung ('other'). */
export function notificationKind(type: string): NotificationType | 'other' {
  return NOTIFICATION_TYPES.find((x) => x === type) ?? 'other'
}

interface Ref {
  id: string
  name: string
}

/** Khớp notificationResponse ở backend (GET /api/v1/me/notifications). */
export interface AppNotification {
  id: string
  /** Một trong NOTIFICATION_TYPES, hoặc loại mới mà bản web này chưa biết. */
  type: string
  task: Ref
  project: Ref
  actor: Ref | null
  /** Trích đoạn bình luận hoặc lý do từ chối; rỗng với các loại khác. */
  message: string
  read: boolean
  createdAt: string
}

export const NOTIFICATION_PAGE_SIZE = 10
/** Chưa có đẩy realtime cho thông báo — chuông hỏi lại mỗi 30 giây (decisions.md mục C). */
export const UNREAD_POLL_MS = 30_000
