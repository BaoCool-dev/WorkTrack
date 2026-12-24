import { Check, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ToastContext, type ToastAction, type ToastApi } from './context'

export const TOAST_DURATION_MS = 3000

interface ToastItem {
  id: number
  message: string
  action?: ToastAction
  tone: 'success' | 'error'
}

/**
 * §5: nền ink, chữ trắng 12px, icon ✓, góc dưới phải, 3 giây, một dòng. Toast lỗi: nền `bad`, icon cảnh báo.
 * Mỗi loại chỉ giữ cái mới nhất để làm nhanh không bị xếp chồng; đang mở hộp thoại thì nâng lên trên
 * hàng nút (Sửa, Đóng) của hộp.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(0)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const push = useCallback(
    (message: string, tone: ToastItem['tone'], action?: ToastAction) => {
      const id = ++nextId.current
      setItems((prev) => [...prev.filter((t) => t.tone !== tone), { id, message, action, tone }])
      const timer = setTimeout(() => {
        timers.current.delete(timer)
        dismiss(id)
      }, TOAST_DURATION_MS)
      timers.current.add(timer)
    },
    [dismiss],
  )

  useEffect(() => {
    const pending = timers.current
    return () => {
      pending.forEach(clearTimeout)
    }
  }, [])

  const api = useMemo<ToastApi>(
    () => ({
      show: (message, action) => {
        push(message, 'success', action)
      },
      error: (message) => {
        push(message, 'error')
      },
      clear: () => {
        setItems([])
      },
    }),
    [push],
  )

  return (
    <ToastContext value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed right-5 bottom-5 z-50 [body:has([aria-modal=true])_&]:bottom-24 flex flex-col items-end gap-2"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : undefined}
            className={`flex max-w-120 items-center gap-2 truncate rounded-md px-3 py-2 text-sm text-white shadow-overlay ${t.tone === 'error' ? 'bg-bad' : 'bg-ink'}`}
          >
            {t.tone === 'error' ? (
              <TriangleAlert size={14} strokeWidth={2} aria-hidden className="shrink-0" />
            ) : (
              <Check size={14} strokeWidth={2} aria-hidden className="shrink-0" />
            )}
            {/* Rộng 480px để lý do chặn kéo thả đọc hết trong một dòng (§10); dài hơn nữa thì xem title. */}
            <span className="truncate" title={t.message}>
              {t.message}
            </span>
            {t.action && (
              <button
                type="button"
                className="pointer-events-auto ml-1 shrink-0 font-semibold text-accent-border hover:underline"
                onClick={() => {
                  t.action?.onClick()
                  dismiss(t.id)
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext>
  )
}
