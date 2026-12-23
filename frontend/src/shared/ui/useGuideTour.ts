import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { startTour, type TourHandle, type TourStep } from '@/shared/lib/startTour'

export interface RunTourOptions {
  onStarted?: () => void
  canStart?: () => boolean
}

/**
 * Chạy "Xem từng bước" cho một màn. Gỡ component (rời trang) thì destroy();
 * tour đóng thì trả focus về nút "?". Tải lỗi hoặc không còn bước nào → gọi onUnavailable
 * (nơi gọi mở lại panel chữ) để người dùng vẫn có hướng dẫn. onStarted chỉ gọi khi tour đã hiện.
 */
export function useGuideTour(returnFocus: RefObject<HTMLElement | null>) {
  const handle = useRef<TourHandle | null>(null)
  const mounted = useRef(true)
  // Lượt chạy mới nhất: đang tải driver.js mà người dùng bấm chạy lại thì lượt cũ phải bỏ.
  const latestRun = useRef(0)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      handle.current?.destroy()
      handle.current = null
    }
  }, [])

  return useCallback(
    async (
      steps: readonly TourStep[],
      onUnavailable: () => void,
      { onStarted, canStart }: RunTourOptions = {},
    ) => {
      handle.current?.destroy()
      const run = ++latestRun.current
      const result = await startTour(steps, {
        // Rời trang trong lúc đang tải driver.js → không mở tour nữa.
        canStart: () => mounted.current && run === latestRun.current && (canStart?.() ?? true),
        onClosed: () => {
          handle.current = null
          if (mounted.current) returnFocus.current?.focus()
        },
      })
      if (result.status === 'skipped') return
      if (result.status !== 'started') {
        if (mounted.current && run === latestRun.current) onUnavailable()
        return
      }
      if (!mounted.current) {
        result.handle.destroy()
        return
      }
      handle.current = result.handle
      onStarted?.()
    },
    [returnFocus],
  )
}
