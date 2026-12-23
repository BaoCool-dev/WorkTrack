import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { cn } from '@/shared/lib/cn'
import type { MenuItem } from './menu'

/**
 * Ba trạng thái màu của một mục menu. Tách hẳn thay vì chồng class vì `cn` không gộp
 * class xung đột (không có tailwind-merge) — hai màu chữ trên một phần tử sẽ "đánh nhau".
 * - active: trang hiện tại → nền accent-subtle, chữ accent-hover 600, vạch 2px accent mép trái.
 * - inside: nhóm cha khi đang ở một trang con của nó → chỉ đổi màu chữ và ô icon, không tô nền hàng.
 * - idle: còn lại.
 */
type ItemTone = 'active' | 'inside' | 'idle'

/**
 * Loại mục, quyết định chiều cao, thụt lề và chữ lúc idle:
 * - collapsed: sidebar thu gọn, chỉ còn ô icon 28px căn giữa trong mục cao 40px.
 * - normal: mục cấp 1 (40px), chữ 500 ink-2.
 * - group: nút nhóm cấp 1 (40px), chữ 600 ink để nổi hơn mục thường.
 * - nested: mục con (36px), không icon, chữ 500 ink-muted.
 */
type ItemLayout = 'collapsed' | 'normal' | 'group' | 'nested'

function itemClass(tone: ItemTone, layout: ItemLayout) {
  return cn(
    'relative flex items-center gap-2.5 rounded-md text-base whitespace-nowrap',
    // Viền focus chỉ cho bàn phím (focus-visible), không hiện khi click chuột.
    // Dùng ring-inset (box-shadow) chứ không dùng outline: outline vẽ đè lên mọi thứ,
    // còn ::before (vạch chọn 2px) được vẽ trên box-shadow của chính mục nên vạch luôn rõ.
    // Vẽ phía trong để nav overflow-x-hidden không cắt mất viền hai bên.
    'outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset',
    layout === 'collapsed' && 'h-10 justify-center px-0',
    (layout === 'normal' || layout === 'group') && 'h-10 px-1.5',
    layout === 'nested' && 'h-9 px-2.5',
    tone === 'active' &&
      'bg-accent-subtle font-semibold text-accent-hover before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-accent',
    tone === 'inside' && 'font-semibold text-accent-hover hover:bg-subtle',
    tone === 'idle' && 'hover:bg-subtle',
    tone === 'idle' && layout === 'group' && 'font-semibold text-ink',
    tone === 'idle' && layout === 'nested' && 'font-medium text-ink-muted',
    tone === 'idle' && (layout === 'normal' || layout === 'collapsed') && 'font-medium text-ink-2',
  )
}

/** Ô nền 28px quanh icon 16px của mục cấp 1; màu ô đổi theo trạng thái của mục. */
function IconBox({ icon: Icon, tone }: { icon: MenuItem['icon']; tone: ItemTone }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-md',
        tone === 'active' && 'bg-accent text-white',
        tone === 'inside' && 'bg-accent-subtle text-accent',
        tone === 'idle' && 'bg-subtle text-ink-2',
      )}
    >
      <Icon size={16} strokeWidth={2} />
    </span>
  )
}

type NavItemProps = {
  item: MenuItem
  collapsed: boolean
  nested?: boolean
  /** Icon nhóm khi thu gọn: đang ở một trang con khác trang mà liên kết trỏ tới. */
  inside?: boolean
}

/**
 * Một mục menu thường. Khi thu gọn chỉ còn icon → tên đưa vào title (tooltip) và aria-label.
 * `nested`: mục con trong nhóm thả xuống — KHÔNG icon; thụt lề do đường kẻ dọc của danh sách lo.
 */
export function NavItem({ item, collapsed, nested = false, inside = false }: NavItemProps) {
  const { path, label, icon } = item
  const toneOf = (isActive: boolean): ItemTone => (isActive ? 'active' : inside ? 'inside' : 'idle')
  return (
    <NavLink
      to={path}
      // Mục con khớp chính xác: /admin/settings/ai không được làm sáng luôn /admin/settings.
      end={path === '/' || nested}
      // "Chỉ trên màn hình" trỏ tới mục menu (vd. Dashboard công ty chỉ sang Báo cáo hiệu suất).
      data-tour={`nav:${path}`}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={({ isActive }) =>
        itemClass(toneOf(isActive), collapsed ? 'collapsed' : nested ? 'nested' : 'normal')
      }
    >
      {({ isActive }) => (
        <>
          {!nested && <IconBox icon={icon} tone={toneOf(isActive)} />}
          {!collapsed && (
            <span title={label} className="min-w-0 truncate">
              {label}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}

type NavGroupProps = { item: MenuItem; visibleChildren: readonly MenuItem[]; collapsed: boolean }

/**
 * Mục có nhóm con (vd. "Nhân sự"): bấm để mở/đóng danh sách con.
 * - Tự mở khi trang hiện tại là một mục con (người dùng thấy ngay mình đang ở đâu).
 * - Khi sidebar thu gọn không có chỗ cho danh sách con → icon nhóm là liên kết thẳng
 *   tới mục con đầu tiên người dùng được xem (với Admin là /admin/users).
 */
export function NavGroup({ item, visibleChildren, collapsed }: NavGroupProps) {
  const { pathname } = useLocation()
  const inside = visibleChildren.some((c) => pathname.startsWith(c.path))
  const [open, setOpen] = useState(inside)
  // Điều chỉnh state ngay khi render (mẫu React khuyên dùng thay cho useEffect):
  // vừa đi vào một trang con thì mở nhóm; đi ra thì giữ nguyên lựa chọn của người dùng.
  const [prevInside, setPrevInside] = useState(inside)
  if (inside !== prevInside) {
    setPrevInside(inside)
    if (inside) setOpen(true)
  }

  const first = visibleChildren[0]
  if (collapsed && first) {
    return <NavItem item={{ ...item, path: first.path }} collapsed inside={inside} />
  }

  const tone: ItemTone = inside ? 'inside' : 'idle'
  const listId = `nav-children-${item.path.replaceAll('/', '-')}`
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpen((v) => !v)
        }}
        className={cn(itemClass(tone, 'group'), 'w-full')}
      >
        <IconBox icon={item.icon} tone={tone} />
        {/* min-w-0 + truncate: nhãn dài bị cắt "…" thay vì đẩy mũi tên ra ngoài; title giữ tên đủ. */}
        <span title={item.label} className="min-w-0 flex-1 truncate text-left">
          {item.label}
        </span>
        {/* ml-auto + shrink-0 + cùng cỡ 16px: mọi mũi tên thẳng một hàng ở mép phải. */}
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden
          className={cn(
            'ml-auto size-4 shrink-0 transition-transform duration-150',
            open && 'rotate-180',
          )}
        />
      </button>
      {/* Đường kẻ dọc thẳng dưới tâm ô icon nhóm cha (px-1.5 6px + nửa ô 14px = 20px → ml-5);
          chữ mục con cách đường kẻ 20px (pl-2.5 của danh sách + px-2.5 của mục). */}
      <ul
        id={listId}
        hidden={!open}
        className="mt-0.5 ml-5 flex flex-col gap-0.5 border-l border-line-strong pl-2.5"
      >
        {visibleChildren.map((child) => (
          <li key={child.path}>
            <NavItem item={child} collapsed={false} nested />
          </li>
        ))}
      </ul>
    </>
  )
}
