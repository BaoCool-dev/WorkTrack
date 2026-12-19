import { isProjectClosed } from '@/features/projects'
import type { ManagedProject, UserImpact } from './types'

/** Dự án còn hoạt động: hộp khóa và hộp đổi vai trò chỉ nhắc những dự án này (quyết định 16/12/2026). */
export function openManagedProjects(impact: UserImpact): ManagedProject[] {
  return impact.managedProjects.filter((p) => !isProjectClosed(p.status))
}
