import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { cn } from '@/shared/lib/cn'

export interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  icon?: ReactNode
  /** Nội dung chính (form, danh sách) giữa phần tiêu đề và hàng nút. */
  body?: ReactNode
  /**
   * md: 440px (mặc định, xác nhận); lg: 560px (form nhiều trường);
   * xl: từ 1024px rộng min(1200px, 100vw - 48px), cao tối đa 100dvh - 48px, tiêu đề và hàng nút
   * đứng yên, phần thân tự lo cuộn (vd. chia cột); dưới 1024px như lg.
   */
  size?: 'md' | 'lg' | 'xl'
  /** Tiêu đề và hàng nút đứng yên, chỉ phần thân cuộn (nội dung dài ở size md, lg). */
  scrollBody?: boolean
  /** Nút ở góc phải-dưới: phụ rồi chính. */
  children?: ReactNode
  /** Phần tử nhận focus khi mở (vd. quay lại từ hộp con); không có thì focus vào khung hộp. */
  initialFocus?: RefObject<HTMLElement | null>
}

/** §5: nền trắng, viền, bo 6, shadow-overlay, padding 18; Escape đóng; trả focus khi đóng. */
export function Dialog({
  open,
  onClose,
  title,
  description,
  icon,
  body,
  size = 'md',
  scrollBody = false,
  children,
  initialFocus,
}: DialogProps) {
  const titleId = useId()
  const descId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const initialFocusRef = useRef(initialFocus)

  useEffect(() => {
    onCloseRef.current = onClose
    initialFocusRef.current = initialFocus
  })

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    ;(initialFocusRef.current?.current ?? panelRef.current)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [open])

  if (!open) return null
  return (
    <div
      className={cn(
        'fixed inset-0 z-40 flex items-center justify-center bg-ink/40 p-4',
        size === 'xl' && 'lg:h-dvh lg:p-[24px]',
      )}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'max-h-full w-full rounded-md border border-line bg-surface p-4.5 shadow-overlay focus:outline-none',
          scrollBody ? 'flex flex-col overflow-hidden' : 'overflow-y-auto',
          size === 'md' && 'max-w-110',
          size === 'lg' && 'max-w-140',
          size === 'xl' && 'max-w-140 lg:flex lg:max-w-[1200px] lg:flex-col lg:overflow-hidden',
        )}
      >
        <div className="flex shrink-0 gap-3">
          {icon}
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-base font-semibold text-ink">
              {title}
            </h2>
            {description && (
              <div id={descId} className="text-sm text-ink-muted">
                {description}
              </div>
            )}
          </div>
        </div>
        {body && (
          <div
            className={cn(
              'mt-4',
              // -mx/px: chừa chỗ cho viền focus của ô nhập, không bị mép cuộn cắt mất.
              scrollBody && '-mx-1 min-h-0 flex-1 overflow-y-auto px-1',
              size === 'xl' && 'lg:flex lg:min-h-0 lg:flex-1 lg:flex-col',
            )}
          >
            {body}
          </div>
        )}
        {children && <div className="mt-4 flex shrink-0 justify-end gap-2">{children}</div>}
      </div>
    </div>
  )
}
