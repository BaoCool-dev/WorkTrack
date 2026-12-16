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
  Sparkles,
  Tag,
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
  /** Mục con của nhóm thả xuống (vd. "Nhân sự"). Nhóm hiện khi có ít nhất một mục con được phép. */
  children?: readonly MenuItem[]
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
  // Nhóm thả xuống "Nhân sự" (15/12/2026): gom các danh mục về người cho sidebar gọn,
  // thay quyết định 07/12 để mỗi danh mục một mục riêng. Đường dẫn và quyền của từng mục con giữ nguyên.
  {
    path: '/admin/users',
    label: nav.users,
    icon: Users,
    group: 'admin',
    access: { anyPermission: ['users.manage', 'org.manage'] },
    children: [
      {
        path: '/admin/users',
        label: nav.userList,
        icon: Users,
        group: 'admin',
        access: { permission: 'users.manage' },
      },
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
    ],
  },
  // Nhóm thả xuống "Cấu hình" (15/12/2026, thêm Trợ lý AI 16/12): mỗi mục một trang, một quyền.
  // Nhóm hiện khi người dùng vào được ít nhất một mục con.
  {
    path: '/admin/settings',
    label: nav.settings,
    icon: Settings2,
    group: 'admin',
    access: { anyPermission: ['settings.manage', 'org.manage'] },
    children: [
      {
        path: '/admin/settings',
        label: nav.storyPoint,
        icon: Settings2,
        group: 'admin',
        access: { permission: 'settings.manage' },
      },
      {
        path: '/admin/labels',
        label: nav.labels,
        icon: Tag,
        group: 'admin',
        access: { permission: 'org.manage' },
      },
      {
        path: '/admin/settings/ai',
        label: nav.aiSettings,
        icon: Sparkles,
        group: 'admin',
        access: { permission: 'settings.manage' },
      },
    ],
  },
]

export const MENU_GROUPS: readonly MenuGroup[] = ['work', 'track', 'admin']

/** Mọi màn hình có route (mục lá): nhóm thả xuống được thay bằng các mục con của nó. */
export const MENU_PAGES: readonly MenuItem[] = MENU.flatMap((m) => m.children ?? [m])

/** Mục menu khớp đường dẫn hiện tại (khớp dài nhất) — dùng cho breadcrumb. */
export function findMenuItem(pathname: string): MenuItem | undefined {
  return [...MENU_PAGES]
    .filter((m) => (m.path === '/' ? pathname === '/' : pathname.startsWith(m.path)))
    .sort((a, b) => b.path.length - a.path.length)[0]
}
