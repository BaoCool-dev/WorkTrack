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

/**
 * Trạng thái mở/đóng hướng dẫn: tự mở lần đầu, "Đã hiểu" thì nhớ vào localStorage,
 * nút "Hướng dẫn" mở lại được bất cứ lúc nào.
 */
export function useGuide(screen: string, userId: string) {
  const key = guideStorageKey(screen, userId)
  const [state, setState] = useState(() => ({ key, open: !readDismissed(key) }))
  // Đổi người/màn → đọc lại trạng thái theo khóa mới.
  const open = state.key === key ? state.open : !readDismissed(key)
  if (state.key !== key) setState({ key, open })

  const dismiss = useCallback(() => {
    writeDismissed(key)
    setState({ key, open: false })
  }, [key])
  const toggle = useCallback(() => {
    setState((s) => {
      const wasOpen = s.key === key ? s.open : !readDismissed(key)
      if (wasOpen) writeDismissed(key)
      return { key, open: !wasOpen }
    })
  }, [key])

  return { open, dismiss, toggle, panelId: `guide-${screen}` }
}
