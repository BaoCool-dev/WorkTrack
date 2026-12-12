import {
  Award,
  BriefcaseBusiness,
  Building2,
  ChartColumn,
  FolderKanban,
  House,
  ListChecks,
  Network,
  Settings2,
  Tags,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { AccessRule } from '@/features/auth'
import { messages } from '@/shared/lib/messages'

export type MenuGroup = keyof typeof messages.shell.groups

export interface MenuItem {
  path: string
  label: string
  icon: LucideIcon
  group: MenuGroup
  /** Dùng chung cho cả sidebar (ẩn mục) và route guard (chặn khi gõ thẳng URL). */
  access: AccessRule
}

const nav = messages.shell.nav

// Một nguồn duy nhất: thêm màn hình mới → thêm một dòng ở đây.
export const MENU: readonly MenuItem[] = [
  { path: '/', label: nav.home, icon: House, group: 'work', access: {} },
  {
    path: '/projects',
    label: nav.projects,
    icon: FolderKanban,
    group: 'work',
    access: { roles: ['manager', 'member', 'ceo'] },
  },
  {
    path: '/my-tasks',
    label: nav.myTasks,
    icon: ListChecks,
    group: 'work',
    access: { roles: ['manager', 'member'] },
  },
  {
    path: '/reports',
    label: nav.teamReports,
    icon: ChartColumn,
    group: 'track',
    access: { permission: 'dashboard.team.view' },
  },
  {
    path: '/company',
    label: nav.companyDashboard,
    icon: Building2,
    group: 'track',
    access: { permission: 'dashboard.company.view' },
  },
  {
    path: '/admin/users',
    label: nav.users,
    icon: Users,
    group: 'admin',
    access: { permission: 'users.manage' },
  },
  // Mỗi danh mục quản trị một mục riêng (07/12/2026): dễ thấy việc cần làm hơn gom chung một trang có tab.
  {
    path: '/admin/departments',
    label: nav.departments,
    icon: Network,
    group: 'admin',
    access: { permission: 'org.manage' },
  },
  {
    path: '/admin/job-titles',
    label: nav.jobTitles,
    icon: BriefcaseBusiness,
    group: 'admin',
    access: { permission: 'org.manage' },
  },
  {
    path: '/admin/skills',
    label: nav.skills,
    icon: Award,
    group: 'admin',
    access: { permission: 'org.manage' },
  },
  {
    path: '/admin/labels',
    label: nav.labels,
    icon: Tags,
    group: 'admin',
    access: { permission: 'org.manage' },
  },
  {
    path: '/admin/settings',
    label: nav.settings,
    icon: Settings2,
    group: 'admin',
    access: { permission: 'settings.manage' },
  },
]

export const MENU_GROUPS: readonly MenuGroup[] = ['work', 'track', 'admin']

/** Mục menu khớp đường dẫn hiện tại (khớp dài nhất) — dùng cho breadcrumb. */
export function findMenuItem(pathname: string): MenuItem | undefined {
  return [...MENU]
    .filter((m) => (m.path === '/' ? pathname === '/' : pathname.startsWith(m.path)))
    .sort((a, b) => b.path.length - a.path.length)[0]
}
