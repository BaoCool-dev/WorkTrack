import type { BadgeTone } from '@/shared/ui'
import type { ProjectStatus, Sprint, SprintStatus, StatusGroup } from './types'

/** Màu badge trạng thái dự án theo bộ trạng thái của design-system §2. */
export const projectStatusTone: Record<ProjectStatus, BadgeTone> = {
  new: 'draft',
  in_progress: 'active',
  completed: 'ok',
  paused: 'warn',
  cancelled: 'bad',
}

/**
 * Dự án đã kết thúc (hoàn thành/hủy): backend chặn tạo, sửa, kéo thả việc và việc con
 * (domain.LockedProject.EnsureOpen) → giao diện khóa sẵn các thao tác đó và nói lý do.
 */
export function isProjectClosed(status: ProjectStatus): boolean {
  return status === 'completed' || status === 'cancelled'
}

export const statusGroupTone: Record<StatusGroup, BadgeTone> = {
  todo: 'draft',
  in_progress: 'active',
  done: 'ok',
}

/** CF-13: Kế hoạch (xám), Đang chạy (xanh ngọc như "Đang tiến hành"), Đã kết thúc (xanh lá). */
export const sprintStatusTone: Record<SprintStatus, BadgeTone> = {
  planned: 'draft',
  active: 'active',
  closed: 'ok',
}

/** Chu kỳ đang chạy của dự án (R07: tối đa một). Trang báo cáo dùng làm lựa chọn mặc định. */
export function activeSprintOf(sprints: readonly Sprint[]): Sprint | undefined {
  return sprints.find((s) => s.status === 'active')
}
