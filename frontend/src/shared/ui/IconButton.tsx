import type { LucideIcon } from 'lucide-react'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/shared/lib/cn'
import { placeFloating } from './placeFloating'

export interface IconButtonProps extends Omit<
  ComponentProps<'button'>,
  'children' | 'title' | 'className' | 'aria-label' | 'ref'
> {
  icon: LucideIcon
  /** Tên đầy đủ cho trình đọc màn hình, ví dụ "Sửa Nguyễn Văn An". */
  label: string
  /** Chữ ngắn hiện khi rê chuột hoặc focus bằng bàn phím, ví dụ "Sửa". */
  tooltip: string
  /** `danger`: rê chuột chuyển màu `bad`, dùng cho thao tác xóa. */
  tone?: 'default' | 'danger'
  ref?: RefObject<HTMLButtonElement | null>
}

/** Nút icon 32px trong hàng bảng (design-system §10), tooltip hiện ngay, không chờ như `title`. */
export function IconButton({
  icon: Icon,
  label,
  tooltip,
  tone = 'default',
  ref,
  ...rest
}: IconButtonProps) {
  const ownRef = useRef<HTMLButtonElement>(null)
  const buttonRef = ref ?? ownRef
  const [tipOpen, setTipOpen] = useState(false)
  const hide = () => {
    setTipOpen(false)
  }

  return (
    <>
      <button
        type="button"
        {...rest}
        ref={buttonRef}
        aria-label={label}
        onMouseEnter={() => {
          setTipOpen(true)
        }}
        onMouseLeave={hide}
        onFocus={(e) => {
          // Focus do bấm chuột thì không hiện, tránh tooltip nằm lại sau khi đóng menu.
          if (e.currentTarget.matches(':focus-visible')) setTipOpen(true)
        }}
        onBlur={hide}
        onClick={(e) => {
          hide()
          rest.onClick?.(e)
        }}
        className={cn(
          'inline-flex size-[32px] shrink-0 items-center justify-center rounded-md text-ink-muted transition-colors duration-150 outline-none hover:bg-subtle focus-visible:ring-2 focus-visible:ring-accent',
          tone === 'danger' ? 'hover:text-bad' : 'hover:text-ink',
        )}
      >
        <Icon size={16} strokeWidth={2} aria-hidden />
      </button>
      {tipOpen && !rest['aria-expanded'] && (
        <Tooltip anchorRef={buttonRef} text={tooltip} onClose={hide} />
      )}
    </>
  )
}

function Tooltip({
  anchorRef,
  text,
  onClose,
}: {
  anchorRef: RefObject<HTMLButtonElement | null>
  text: string
  onClose: () => void
}) {
  const tipRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useLayoutEffect(() => {
    if (anchorRef.current && tipRef.current) {
      placeFloating(anchorRef.current, tipRef.current, 'center')
    }
  }, [anchorRef])

  useEffect(() => {
    const close = () => {
      onCloseRef.current()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
    }
  }, [])

  return createPortal(
    <div
      ref={tipRef}
      role="tooltip"
      className="pointer-events-none fixed top-0 left-0 z-30 rounded-sm bg-ink px-2 py-1 text-sm whitespace-nowrap text-surface"
    >
      {text}
    </div>,
    document.body,
  )
}
