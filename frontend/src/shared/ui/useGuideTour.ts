import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { startTour, type TourHandle, type TourStep } from '@/shared/lib/startTour'

/**
 * Chạy "Chỉ trên màn hình" cho một màn. Gỡ component (rời trang) thì destroy();
 * tour đóng thì trả focus về nút "?". Tải lỗi hoặc không còn bước nào → gọi onUnavailable
 * (nơi gọi mở lại panel chữ) để người dùng vẫn có hướng dẫn.
 */
export function useGuideTour(returnFocus: RefObject<HTMLElement | null>) {
  const handle = useRef<TourHandle | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      handle.current?.destroy()
      handle.current = null
    }
  }, [])

  return useCallback(
    async (steps: readonly TourStep[], onUnavailable: () => void) => {
      handle.current?.destroy()
      const result = await startTour(steps, {
        onClosed: () => {
          handle.current = null
          if (mounted.current) returnFocus.current?.focus()
        },
      })
      if (result.status !== 'started') {
        if (mounted.current) onUnavailable()
        return
      }
      // Rời trang trong lúc đang tải driver.js → tour vừa mở phải đóng ngay.
      if (!mounted.current) result.handle.destroy()
      else handle.current = result.handle
    },
    [returnFocus],
  )
}
