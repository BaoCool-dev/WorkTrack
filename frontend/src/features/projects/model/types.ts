import type { Role } from '@/features/auth'

export type ProjectStatus = 'new' | 'in_progress' | 'completed' | 'paused' | 'cancelled'
export type StatusGroup = 'todo' | 'in_progress' | 'done'
export type TransitionRole = 'manager' | 'member'
export type MemberStatus = 'pending' | 'active' | 'disabled'

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  'new',
  'in_progress',
  'completed',
  'paused',
  'cancelled',
]
export const STATUS_GROUPS: readonly StatusGroup[] = ['todo', 'in_progress', 'done']
export const TRANSITION_ROLES: readonly TransitionRole[] = ['manager', 'member']

/** CF-13: trạng thái chu kỳ, chỉ đi một chiều planned → active → closed. */
export type SprintStatus = 'planned' | 'active' | 'closed'

// Khớp domain/project.go.
export const PROJECT_NAME_MAX = 150
export const PROJECT_DESCRIPTION_MAX = 2000
export const COLUMN_NAME_MAX = 50
// Khớp domain/sprint.go: tên 1–100 ký tự (như nhãn), mục tiêu tối đa 500 ký tự.
export const SPRINT_NAME_MAX = 100
export const SPRINT_GOAL_MAX = 500
export const MIN_COLUMNS = 2
export const MAX_COLUMNS = 8
export const PAGE_SIZE = 20
export const WIP_LIMIT_MIN = 1
export const WIP_LIMIT_MAX = 20

export interface Page<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
}

export interface Project {
  id: string
  name: string
  description: string
  status: ProjectStatus
  /** "YYYY-MM-DD" hoặc null. */
  startDate: string | null
  endDate: string | null
  manager: { id: string; name: string }
  memberCount: number
  /** Số công việc cha "đang làm" tối đa mỗi người trong dự án (CF-05, mặc định 5). */
  wipLimit: number
  createdAt: string
  updatedAt: string
}

export interface ProjectInput {
  name: string
  description: string
  status?: ProjectStatus
  startDate: string | null
  endDate: string | null
}

export interface ProjectFilters {
  search: string
  status: ProjectStatus | ''
  /** true: chỉ dự án hoàn thành/đã hủy; false: ẩn chúng (mặc định). */
  archived: boolean
}

export interface ProjectMember {
  userId: string
  fullName: string
  email: string
  role: Role
  status: MemberStatus
  addedAt?: string
  /**
   * Chỉ có ở danh sách thành viên (không có ở ứng viên). Số việc đang giao cho người này, kể cả việc đã xong —
   * đúng tập việc mà backend dùng để chặn gỡ (PROJECT_MEMBER_HAS_TASKS). > 0 → khóa nút gỡ.
   */
  assignedTaskCount?: number
  /** Số việc chưa ở nhóm Hoàn thành (chỉ có ở danh sách thành viên). */
  openTaskCount?: number
}

export interface BoardColumn {
  id: string
  name: string
  position: number
  statusGroup: StatusGroup
  taskCount: number
}

export interface Transition {
  fromColumnId: string
  toColumnId: string
  role: TransitionRole
}

export interface Board {
  columns: BoardColumn[]
  transitions: Transition[]
}

/** Chu kỳ làm việc (CF-13, UC13). Ngày dạng "YYYY-MM-DD"; mốc thời gian dạng ISO. */
export interface Sprint {
  id: string
  projectId: string
  name: string
  goal: string | null
  startDate: string
  endDate: string
  status: SprintStatus
  createdAt: string
  updatedAt: string
  activatedAt: string | null
  closedAt: string | null
}

export interface SprintInput {
  name: string
  goal: string | null
  startDate: string
  endDate: string
}
