import { useState, type KeyboardEvent } from 'react'

/**
 * Mục đang được "chỉ vào" trên biểu đồ (cột hoặc lát) để hiện tooltip.
 *
 * Vì sao cả biểu đồ chỉ là MỘT điểm dừng Tab: phần tử `role="img"` không nên chứa con
 * tương tác. Người dùng bàn phím Tab vào biểu đồ → mục đầu tiên sáng lên, mũi tên
 * trái/phải chuyển mục, Esc tắt. Chuột thì hover từng mục. Trình đọc màn hình đọc
 * `aria-label` đã liệt kê đủ số liệu, nên tooltip chỉ là phần nhìn.
 */
export function useChartCursor(count: number) {
  const [active, setActive] = useState<number | null>(null)

  function onKeyDown(e: KeyboardEvent) {
    if (count === 0) return
    const current = active ?? 0
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((current + 1) % count)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((current - 1 + count) % count)
    } else if (e.key === 'Escape') {
      setActive(null)
    }
  }

  return {
    active,
    setActive,
    focusProps: {
      tabIndex: 0,
      onKeyDown,
      onFocus: () => {
        if (count > 0) setActive(0)
      },
      onBlur: () => {
        setActive(null)
      },
    },
  }
}
