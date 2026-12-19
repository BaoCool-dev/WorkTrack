const GAP = 4
const EDGE = 8

export type FloatingAlign = 'start' | 'center' | 'end'

/**
 * Đặt lớp nổi (position: fixed) ngay dưới nút neo; thiếu chỗ phía dưới thì lật lên trên,
 * và luôn nằm trong màn hình.
 */
export function placeFloating(anchor: HTMLElement, panel: HTMLElement, align: FloatingAlign) {
  const a = anchor.getBoundingClientRect()
  const p = panel.getBoundingClientRect()

  const below = a.bottom + GAP
  const fitsBelow = below + p.height <= window.innerHeight - EDGE
  const top = fitsBelow ? below : Math.max(EDGE, a.top - GAP - p.height)

  const wanted = {
    start: a.left,
    center: a.left + (a.width - p.width) / 2,
    end: a.right - p.width,
  }[align]
  const left = Math.max(EDGE, Math.min(wanted, window.innerWidth - EDGE - p.width))

  panel.style.top = `${String(top)}px`
  panel.style.left = `${String(left)}px`
}
