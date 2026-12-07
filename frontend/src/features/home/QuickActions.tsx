import {
  Building2,
  ChartColumn,
  FolderKanban,
  FolderPlus,
  ListChecks,
  Settings2,
  Sparkles,
  UserRoundPlus,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import type { Role } from '@/features/auth'
import { messages } from '@/shared/lib/messages'

const q = messages.home.quick

interface Action {
  to: string
  icon: LucideIcon
  title: string
  text: string
}

/** Lối tắt theo vai trò — chỉ trỏ tới màn hình mà vai trò đó được vào (khớp menu.ts). */
const ACTIONS: Record<Role, readonly Action[]> = {
  member: [
    { to: '/my-tasks', icon: ListChecks, ...q.myTasks },
    { to: '/projects', icon: FolderKanban, ...q.projects },
  ],
  manager: [
    { to: '/projects', icon: FolderPlus, ...q.newProject },
    { to: '/my-tasks', icon: ListChecks, ...q.myTasks },
    { to: '/reports', icon: ChartColumn, ...q.reports },
  ],
  admin: [
    { to: '/admin/users', icon: UserRoundPlus, ...q.addUser },
    { to: '/admin/users?tab=departments', icon: Building2, ...q.departments },
    { to: '/admin/users?tab=skills', icon: Sparkles, ...q.skills },
    { to: '/admin/users?tab=settings', icon: Settings2, ...q.settings },
  ],
  ceo: [
    { to: '/company', icon: ChartColumn, ...q.dashboard },
    { to: '/projects', icon: FolderKanban, ...q.projects },
    { to: '/admin/users', icon: UserRoundPlus, ...q.addUser },
  ],
}

export function QuickActions({ role }: { role: Role }) {
  return (
    <section aria-label={messages.home.quickTitle} className="flex flex-col gap-2">
      <h2 className="text-base font-semibold text-ink">{messages.home.quickTitle}</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ACTIONS[role].map(({ to, icon: Icon, title, text }) => (
          <li key={to + title}>
            <Link
              to={to}
              className="group flex h-full items-start gap-3 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-accent-border hover:bg-accent-subtle/50 focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-accent-hover transition-colors group-hover:bg-accent group-hover:text-white">
                <Icon size={18} strokeWidth={2} aria-hidden />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-base font-semibold text-ink">{title}</span>
                <span className="text-sm text-ink-muted">{text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
