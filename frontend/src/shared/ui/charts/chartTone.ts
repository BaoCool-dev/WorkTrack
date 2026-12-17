/**
 * Màu biểu đồ chỉ lấy từ token trong theme.css (design-system §1, §3):
 * - `accentSoft` / `accent`: hai chuỗi trung tính "Dự kiến" / "Thực tế".
 * - `ok` / `warn` / `bad` / `draft` / `active`: lát biểu thị trạng thái, luôn kèm chữ ở chú giải.
 * Viết sẵn tên lớp đầy đủ để Tailwind quét được (không ghép chuỗi `bg-${tone}`).
 */
export type ChartTone = 'accent' | 'accentSoft' | 'ok' | 'warn' | 'bad' | 'draft' | 'active'

/** Nền cho cột (div) và ô màu ở chú giải. */
export const chartBg: Record<ChartTone, string> = {
  accent: 'bg-accent',
  accentSoft: 'bg-accent-soft',
  ok: 'bg-ok',
  warn: 'bg-warn',
  bad: 'bg-bad',
  draft: 'bg-draft',
  active: 'bg-active',
}

/** Nét vẽ cho lát donut (SVG). */
export const chartStroke: Record<ChartTone, string> = {
  accent: 'stroke-accent',
  accentSoft: 'stroke-accent-soft',
  ok: 'stroke-ok',
  warn: 'stroke-warn',
  bad: 'stroke-bad',
  draft: 'stroke-draft',
  active: 'stroke-active',
}

/** Kiểu tooltip giống IconButton để toàn app chỉ có một dáng tooltip. */
export const tooltipClass =
  'pointer-events-none absolute z-10 rounded-sm bg-ink px-2 py-1 text-sm whitespace-nowrap text-surface'

/** Viền focus giống Button (design-system §8: mọi phần tử tương tác có focus thấy được). */
export const chartFocusClass =
  'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
