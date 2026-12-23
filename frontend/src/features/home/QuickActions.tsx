import { FolderPlus, UserRoundPlus, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { canAccess, type AccessRule, type CurrentUser } from '@/features/auth'
import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'

const q = messages.home.quick

/** Một màn trong menu (khớp MenuItem ở app/layout/menu.ts, chỉ lấy phần cần dùng). */
export interface ShortcutPage {
  path: string
  label: string
  icon: LucideIcon
  access: AccessRule
}

interface Copy {
  title: string
  text: string
  icon?: LucideIcon
}

/** Câu mô tả cho từng màn. Màn chưa có câu ở đây vẫn hiện, chỉ không có dòng mô tả. */
const COPY: Record<string, Copy> = {
  '/projects': q.projects,
  '/my-tasks': q.myTasks,
  '/reports': q.reports,
  '/company': q.dashboard,
  '/admin/users': { ...q.addUser, icon: UserRoundPlus },
  '/admin/departments': q.departments,
  '/admin/job-titles': q.jobTitles,
  '/admin/skills': q.skills,
  '/admin/settings': q.settings,
  '/admin/labels': q.labels,
  '/admin/settings/ai': q.aiSettings,
}

function copyFor(page: ShortcutPage, user: CurrentUser): Copy {
  // Quản lý dự án vào "Dự án" chủ yếu để tạo dự án mới.
  if (page.path === '/projects' && user.role === 'manager') {
    return { ...q.newProject, icon: FolderPlus }
  }
  return COPY[page.path] ?? { title: page.label, text: '' }
}

/** 2–3 thẻ thì chia đều hết bề ngang, không để trống nửa hàng; từ 4 thẻ trở lên lưới 4 cột. */
function gridCols(count: number): string {
  if (count === 2) return 'sm:grid-cols-2'
  if (count === 3) return 'sm:grid-cols-3'
  return 'sm:grid-cols-2 lg:grid-cols-4'
}

/**
 * Lối tắt (19/12): đúng các màn trong menu mà người dùng được vào, theo thứ tự sidebar, bỏ Trang của tôi.
 * Trước đây danh sách viết tay riêng từng vai nên lệch menu (CEO thiếu Cấu hình).
 */
export function QuickActions({
  user,
  pages,
}: {
  user: CurrentUser
  pages: readonly ShortcutPage[]
}) {
  const items = pages
    .filter((p) => p.path !== '/' && canAccess(user, p.access))
    .map((p) => {
      const c = copyFor(p, user)
      return { to: p.path, Icon: c.icon ?? p.icon, title: c.title, text: c.text }
    })
  if (items.length === 0) return null
  return (
    <section aria-label={messages.home.quickTitle} className="flex flex-col gap-2">
      <h2 className="text-base font-semibold text-ink">{messages.home.quickTitle}</h2>
      <ul className={cn('grid grid-cols-1 gap-3', gridCols(items.length))}>
        {items.map(({ to, Icon, title, text }) => (
          <li key={to}>
            <Link
              to={to}
              className="group flex h-full items-start gap-3 rounded-md border border-line bg-surface p-4 transition-colors hover:border-accent-border hover:bg-accent-subtle focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-subtle text-accent-hover transition-colors group-hover:bg-accent group-hover:text-white">
                <Icon size={18} strokeWidth={2} aria-hidden />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="text-base font-semibold text-ink">{title}</span>
                {text !== '' && <span className="text-sm text-ink-muted">{text}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
