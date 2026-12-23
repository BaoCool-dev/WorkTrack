import { useCallback, useState } from 'react'

/** Khóa lưu trạng thái đã đóng hướng dẫn: mỗi màn, mỗi người một khóa. */
export const guideStorageKey = (screen: string, userId: string) => `wt.guide.${screen}.${userId}`

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    // localStorage bị chặn (chế độ riêng tư, quota…) → coi như chưa đóng, trang vẫn chạy.
    return false
  }
}

function writeDismissed(key: string) {
  try {
    window.localStorage.setItem(key, '1')
  } catch {
    // Không lưu được thì lần sau hướng dẫn hiện lại; không chặn người dùng.
  }
}

export interface UseGuideOptions {
  /**
   * true (mặc định): tự mở lần đầu, "Đã hiểu" thì nhớ vào localStorage.
   * false: chỉ mở khi bấm "?" (Dashboard công ty, Báo cáo hiệu suất), không đọc/ghi localStorage.
   */
  autoOpen?: boolean
}

/**
 * Trạng thái mở/đóng hướng dẫn: tự mở lần đầu (trừ khi autoOpen = false), "Đã hiểu" thì nhớ
 * vào localStorage, nút "?" mở lại được bất cứ lúc nào.
 */
export function useGuide(
  screen: string,
  userId: string,
  { autoOpen = true }: UseGuideOptions = {},
) {
  const key = guideStorageKey(screen, userId)
  const initialOpen = useCallback(() => autoOpen && !readDismissed(key), [autoOpen, key])
  const [state, setState] = useState(() => ({ key, open: initialOpen() }))
  // Đổi người/màn → đọc lại trạng thái theo khóa mới.
  const open = state.key === key ? state.open : initialOpen()
  if (state.key !== key) setState({ key, open })

  const dismiss = useCallback(() => {
    if (autoOpen) writeDismissed(key)
    setState({ key, open: false })
  }, [autoOpen, key])
  const show = useCallback(() => {
    setState({ key, open: true })
  }, [key])
  const toggle = useCallback(() => {
    setState((s) => {
      const wasOpen = s.key === key ? s.open : initialOpen()
      if (wasOpen && autoOpen) writeDismissed(key)
      return { key, open: !wasOpen }
    })
  }, [autoOpen, initialOpen, key])

  return { open, dismiss, show, toggle, panelId: `guide-${screen}` }
}
