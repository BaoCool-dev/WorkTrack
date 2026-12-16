import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { canAccess, useAuth } from '@/features/auth'
import { WeekHoursWidget } from '@/features/reports'
import { cn } from '@/shared/lib/cn'
import { shortName } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Avatar, BrandMark, useToast } from '@/shared/ui'
import { MENU, MENU_GROUPS } from './menu'
import { NavGroup, NavItem } from './SidebarNav'

/** Chỉ lưu một cờ true/false — không có gì nhạy cảm trong localStorage. */
export const SIDEBAR_COLLAPSED_KEY = 'wt.sidebar.collapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true'
  } catch {
    // Trình duyệt chặn storage (chế độ riêng tư…) → mặc định mở rộng.
    return false
  }
}

function useCollapsed() {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next))
    } catch {
      // Không lưu được thì chỉ mất ghi nhớ giữa các lần mở — không ảnh hưởng chức năng.
    }
  }
  return { collapsed, toggle }
}

/** §4: sidebar 240px — Bảng 4.40 (thu gọn 64px), logo, nhóm menu theo vai trò, đáy là người dùng hiện tại. */
export function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [loggingOut, setLoggingOut] = useState(false)
  const { collapsed, toggle } = useCollapsed()
  if (!user) return null
  const role = messages.roles[user.role]
  const items = MENU.filter((m) => canAccess(user, m.access))
  const ToggleIcon = collapsed ? ChevronRight : ChevronLeft
  const toggleLabel = collapsed ? messages.shell.expand : messages.shell.collapse

  return (
    // Bọc `relative` ngoài aside: aside cần overflow-hidden khi thu gọn, nên nút nổi
    // đặt ở lớp ngoài để không bị cắt mất nửa nằm đè lên đường viền phải.
    // z-20 ở wrapper tạo lớp xếp chồng riêng → nửa nút thò sang vùng nội dung luôn nằm trên topbar/main.
    <div className="relative z-20 flex shrink-0">
      <aside
        className={cn(
          'flex shrink-0 flex-col overflow-hidden border-r border-line bg-surface px-2.5 py-3',
          'transition-[width] duration-150',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className={cn('flex items-center gap-2 pb-4', collapsed ? 'flex-col' : 'px-1.5')}>
          <BrandMark className="h-7 shrink-0" />
          {!collapsed && (
            <span className="min-w-0 flex-1 truncate font-brand text-base font-semibold tracking-tight text-ink">
              {messages.appName}
            </span>
          )}
        </div>

        <nav
          aria-label={messages.shell.mainNav}
          className="flex flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto"
        >
          {MENU_GROUPS.map((group) => {
            const groupItems = items.filter((m) => m.group === group)
            if (groupItems.length === 0) return null
            const headingId = `nav-group-${group}`
            return (
              <section key={group} aria-labelledby={headingId} className="flex flex-col gap-0.5">
                <h2
                  id={headingId}
                  className={cn(
                    'px-2.5 pb-1 text-xs font-semibold tracking-wide text-ink-faint uppercase',
                    collapsed && 'sr-only',
                  )}
                >
                  {messages.shell.groups[group]}
                </h2>
                <ul className="flex flex-col gap-0.5">
                  {groupItems.map((item) => {
                    if (!item.children) {
                      return (
                        <li key={item.path}>
                          <NavItem item={item} collapsed={collapsed} />
                        </li>
                      )
                    }
                    // Mỗi mục con giữ quy tắc quyền riêng — ẩn hẳn mục không có quyền (§6 "Vai trò").
                    const visibleChildren = item.children.filter((c) => canAccess(user, c.access))
                    if (visibleChildren.length === 0) return null
                    return (
                      <li key={item.path}>
                        <NavGroup
                          item={item}
                          visibleChildren={visibleChildren}
                          collapsed={collapsed}
                        />
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </nav>

        {/* Chỉ người ghi giờ (Manager, Member) mới có "giờ của tôi"; Admin/CEO không log time. */}
        {!collapsed && (user.role === 'manager' || user.role === 'member') && <WeekHoursWidget />}

        <div
          className={cn(
            'flex items-center gap-2 border-t border-line pt-3',
            collapsed ? 'flex-col' : 'px-1.5',
          )}
        >
          <span title={collapsed ? `${user.fullName} · ${role}` : undefined} className="shrink-0">
            <Avatar name={user.fullName} size={28} />
          </span>
          {!collapsed && (
            <div className="flex min-w-0 flex-1 flex-col leading-tight">
              {/* Chỗ hẹp → chỉ tên lót + tên trên 1 dòng; title giữ họ tên đầy đủ. */}
              <span title={user.fullName} className="truncate text-base font-semibold text-ink">
                {shortName(user.fullName)}
              </span>
              <span className="truncate text-sm text-ink-faint">{role}</span>
            </div>
          )}
          <button
            type="button"
            aria-label={messages.auth.logout}
            title={messages.auth.logout}
            disabled={loggingOut}
            aria-busy={loggingOut}
            onClick={() => {
              setLoggingOut(true)
              // session.logout luôn xóa phiên cục bộ kể cả khi API lỗi → không cần nhánh catch.
              void logout().then(() => {
                toast.show(messages.auth.loggedOut)
                void navigate('/login', { replace: true })
              })
            }}
            className="flex size-10 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-subtle outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-disabled disabled:hover:bg-transparent"
          >
            <LogOut size={16} strokeWidth={2} aria-hidden />
          </button>
        </div>
      </aside>
      {/* Nút nổi giữa cạnh phải, cùng một chỗ khi mở rộng hay thu gọn.
          size-6 (24px) + -right-3 (12px) → tâm nút nằm đúng trên đường viền phải của aside. */}
      <button
        type="button"
        aria-label={toggleLabel}
        title={toggleLabel}
        aria-pressed={collapsed}
        onClick={toggle}
        className="absolute top-1/2 -right-3 z-10 flex size-6 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface text-ink-muted hover:bg-subtle hover:text-ink outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <ToggleIcon size={14} strokeWidth={2} aria-hidden />
      </button>
    </div>
  )
}
