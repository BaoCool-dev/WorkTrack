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
  /**
   * 'panel' (mặc định): lần đầu tự mở panel chữ.
   * 'tour': lần đầu KHÔNG mở panel; màn tự hỏi isFirstVisit() để chạy "Xem từng bước", chạy được
   * rồi mới gọi markSeen(). Đóng panel chữ chỉ ghi khóa riêng của panel, tour vẫn để dành cho
   * lần sau. Bảng Kanban dùng cách này.
   */
  firstRun?: 'panel' | 'tour'
}

/**
 * Trạng thái mở/đóng hướng dẫn: tự mở lần đầu (trừ khi autoOpen = false), "Đã hiểu" thì nhớ
 * vào localStorage, nút "?" mở lại được bất cứ lúc nào.
 */
export function useGuide(
  screen: string,
  userId: string,
  { autoOpen = true, firstRun = 'panel' }: UseGuideOptions = {},
) {
  const key = guideStorageKey(screen, userId)
  const textKey = firstRun === 'tour' ? `${key}.text` : key
  const initialOpen = useCallback(
    () => autoOpen && firstRun === 'panel' && !readDismissed(key),
    [autoOpen, firstRun, key],
  )
  const [state, setState] = useState(() => ({ key, open: initialOpen() }))
  // Đổi người/màn → đọc lại trạng thái theo khóa mới.
  const open = state.key === key ? state.open : initialOpen()
  if (state.key !== key) setState({ key, open })

  const dismiss = useCallback(() => {
    if (autoOpen) writeDismissed(textKey)
    setState({ key, open: false })
  }, [autoOpen, key, textKey])
  const markSeen = useCallback(() => {
    writeDismissed(key)
  }, [key])
  /** Lần đầu vào màn (chưa có khóa). Hàm, không phải giá trị: đọc lại localStorage lúc cần. */
  const isFirstVisit = useCallback(() => !readDismissed(key), [key])
  /** Panel chữ chưa từng được đóng: còn được phép tự mở thay cho tour. */
  const isTextUnread = useCallback(() => !readDismissed(textKey), [textKey])
  /** Đóng panel mà không ghi nhớ (vd. đóng để chạy "Xem từng bước"). */
  const hide = useCallback(() => {
    setState({ key, open: false })
  }, [key])
  const show = useCallback(() => {
    setState({ key, open: true })
  }, [key])
  const toggle = useCallback(() => {
    setState((s) => {
      const wasOpen = s.key === key ? s.open : initialOpen()
      if (wasOpen && autoOpen) writeDismissed(textKey)
      return { key, open: !wasOpen }
    })
  }, [autoOpen, initialOpen, key, textKey])

  return {
    open,
    dismiss,
    hide,
    show,
    toggle,
    isFirstVisit,
    isTextUnread,
    markSeen,
    panelId: `guide-${screen}`,
  }
}
