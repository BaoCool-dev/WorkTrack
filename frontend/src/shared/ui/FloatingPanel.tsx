import {
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/shared/lib/cn'
import { placeFloating, type FloatingAlign } from './placeFloating'

export interface FloatingPanelProps {
  id: string
  /** Nút mở lớp nổi: dùng để định vị và nhận lại focus khi đóng. */
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
  role: 'menu' | 'dialog'
  label: string
  align?: FloatingAlign
  className?: string
  onKeyDown?: (e: ReactKeyboardEvent<HTMLDivElement>) => void
  children: ReactNode
}

/**
 * Lớp nổi cho menu và popover. Render vào document.body vì bảng có overflow-x-auto sẽ cắt mất
 * phần tràn ra ngoài. Đóng bằng Esc, Tab hoặc bấm ra ngoài; focus trở về nút mở.
 */
export function FloatingPanel({
  id,
  anchorRef,
  onClose,
  role,
  label,
  align = 'start',
  className,
  onKeyDown,
  children,
}: FloatingPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const panel = panelRef.current
    if (!anchor || !panel) return
    const place = () => {
      placeFloating(anchor, panel, align)
    }
    place()
    // Menu: focus mục đầu tiên; popover chỉ để đọc: focus chính khung.
    const first = panel.querySelector<HTMLElement>('[role="menuitem"]') ?? panel
    first.focus({ preventScroll: true })
    window.addEventListener('resize', place)
    // capture: sự kiện scroll của vùng cuộn bên trong (main, bảng) không nổi bọt lên window.
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchorRef, align])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return
      // Với Tab: về nút mở trước, trình duyệt sẽ đi tiếp từ đó thay vì từ cuối trang.
      anchorRef.current?.focus()
      onCloseRef.current()
    }
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) return
      // Bấm vào ô nhập hay nút khác thì để focus ở đó; bấm vào chỗ trống mới trả về nút mở.
      const active = document.activeElement
      if (!active || active === document.body || panelRef.current?.contains(active)) {
        anchorRef.current?.focus()
      }
      onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('click', onClick, true)
    }
  }, [anchorRef])

  return createPortal(
    <div
      ref={panelRef}
      id={id}
      role={role}
      aria-label={label}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={cn(
        'fixed top-0 left-0 z-30 max-h-80 overflow-y-auto rounded-md border border-line bg-surface shadow-overlay outline-none',
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  )
}
