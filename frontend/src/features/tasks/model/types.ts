import type { ProjectStatus, StatusGroup } from '@/features/projects'

// Khớp domain/task.go.
export const STORY_POINTS = [1, 2, 3, 5, 8, 13, 21] as const
export const TASK_TITLE_MAX = 200
export const TASK_DESCRIPTION_MAX = 5000
/** Khớp domain.DueDateReasonMaxLen. */
export const DUE_DATE_REASON_MAX = 500
export const TASK_LABELS_MAX = 10
export const LABEL_NAME_MAX = 100
export const SP_HOURS_MIN = 1
export const SP_HOURS_MAX = 40
// Khớp domain/collab.go (CF-07).
export const COMMENT_MAX = 2000
export const COMMENT_PAGE_SIZE = 20
// Khớp domain/timelog.go (CF-08).
export const TIME_LOG_MINUTES_MAX = 1440
export const TIME_LOG_NOTE_MAX = 500
export const TIME_LOG_PAGE_SIZE = 20

export interface Ref {
  id: string
  name: string
}

export interface Task {
  id: string
  projectId: string
  projectName: string
  /** K1: trạng thái dự án chứa việc — để UI khóa trước khi dự án đã đóng (completed/cancelled). */
  projectStatus: ProjectStatus
  /** null = công việc cha (gốc); có giá trị = công việc con (CF-07, chỉ 1 cấp). */
  parentId: string | null
  title: string
  description: string
  storyPoint: number | null
  /** Giờ ước tính (phút) chụp lại lúc đặt Story Point theo hệ số B1. */
  estimatedMinutes: number | null
  column: { id: string; name: string; statusGroup: StatusGroup }
  assignee: Ref | null
  dueDate: string | null
  labels: Ref[]
  createdBy: Ref
  /** Thứ tự trong cột (0 = đầu cột). */
  position: number
  /** Tăng sau mỗi lần ghi — gửi kèm khi kéo thả để server phát hiện xung đột (409). */
  version: number
  /** CF-08: phút đã log trên chính công việc này. */
  loggedMinutes: number
  /** CF-08: giờ thực tế (phút) = giờ của chính việc + giờ các việc con. */
  actualMinutes: number
  subtaskCount: number
  subtaskDoneCount: number
  createdAt: string
  updatedAt: string
}

/** Body POST/PUT công việc cha (PUT thay toàn bộ). */
export interface TaskInput {
  title: string
  description: string
  storyPoint: number | null
  assigneeId: string | null
  dueDate: string | null
  labelIds: string[]
  /** Bắt buộc khi gia hạn (hạn mới muộn hơn hoặc bỏ hạn) — server ghi vào activity_log. */
  dueDateReason?: string
}

export interface TaskFilters {
  search: string
  statusGroup: StatusGroup | ''
  /** '' = tất cả, 'none' = chưa giao, còn lại là id người nhận. */
  assignee: string
  labelId: string
}

export interface MyTaskFilters {
  search: string
  statusGroup: StatusGroup | ''
}

export type LabelScope = 'company' | 'project'

export interface Label {
  id: string
  name: string
  /** 'company' = nhãn chung (Admin quản lý); 'project' = nhãn riêng của một dự án. */
  scope: LabelScope
  /** Khác null khi scope = 'project'. */
  projectId: string | null
  taskCount: number
  /** Quyết định màu nhãn: nhãn tạo sau không làm nhãn cũ đổi màu. */
  createdAt: string
}

export interface Settings {
  storyPointHours: number
  updatedAt: string
  /** Số dự án in_progress/paused; > 0 thì backend chặn đổi storyPointHours. */
  runningProjectCount: number
}

/** Body POST công việc con — không có Story Point (CHECK ở CSDL). */
export interface SubtaskInput {
  title: string
  description: string
}

export interface Comment {
  id: string
  taskId: string
  author: Ref
  body: string
  createdAt: string
}

/** Một lần Log time (CF-08). Lịch sử của việc cha gồm cả log của các việc con. */
export interface TimeLog {
  id: string
  taskId: string
  taskTitle: string
  /** Khác null khi log thuộc một việc con. */
  parentId: string | null
  user: Ref
  minutes: number
  note: string
  /** Ngày làm việc YYYY-MM-DD. */
  workDate: string
  createdAt: string
}

export interface TimeLogInput {
  minutes: number
  note: string
  workDate?: string
}

/** Khớp domain/review.go (CF-09): lý do từ chối 1–500 ký tự sau khi bỏ khoảng trắng. */
export const REVIEW_REASON_MAX = 500

/** Một lần nghiệm thu: Manager duyệt hoặc từ chối (kèm lý do). */
export interface TaskReview {
  id: string
  reviewerId: string
  reviewerName: string
  decision: 'approved' | 'rejected'
  reason: string | null
  createdAt: string
}
