import { cn } from '@/shared/lib/cn'
import { formatNumber } from '@/shared/lib/format'
import { chartBg, chartFocusClass, chartStroke, tooltipClass, type ChartTone } from './chartTone'
import { useChartCursor } from './useChartCursor'

export interface DonutSlice {
  key: string
  label: string
  value: number
  tone: ChartTone
}

interface DonutChartProps {
  /** Tên biểu đồ — mở đầu aria-label. */
  label: string
  /** Chữ nhỏ dưới số ở tâm vòng (ví dụ "Tổng"). */
  totalLabel: string
  slices: DonutSlice[]
}

// Hình tròn bán kính r = 15.915 có chu vi ≈ 100, nên độ dài nét = phần trăm luôn.
const R = 15.915
const CIRCUMFERENCE = 2 * Math.PI * R

/**
 * Biểu đồ vòng dựng bằng SVG `circle` + `stroke-dasharray` (không thư viện).
 * Mỗi lát là một vòng tròn cùng tâm, độ dài nét = tỷ lệ, lệch bắt đầu = tổng các lát trước.
 */
export function DonutChart({ label, totalLabel, slices }: DonutChartProps) {
  const { active, setActive, focusProps } = useChartCursor(slices.length)
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const ariaLabel = [label, ...slices.map((s) => `${s.label}: ${formatNumber(s.value)}`)].join('. ')
  const current = active === null ? undefined : slices[active]

  // Mỗi cung bắt đầu ở tổng độ dài các cung trước nó (tính thuần, không biến đếm).
  const lengths = slices.map((s) => (total === 0 ? 0 : (s.value / total) * CIRCUMFERENCE))
  const arcs = slices.map((s, i) => ({
    slice: s,
    index: i,
    length: lengths[i] ?? 0,
    offset: lengths.slice(0, i).reduce((sum, l) => sum + l, 0),
  }))

  return (
    <div className="flex items-center gap-6">
      <div
        role="img"
        aria-label={ariaLabel}
        {...focusProps}
        className={cn('relative size-36 shrink-0 rounded-md', chartFocusClass)}
        onMouseLeave={() => {
          setActive(null)
        }}
      >
        <svg viewBox="0 0 42 42" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="21" cy="21" r={R} fill="none" strokeWidth="6" className="stroke-line" />
          {arcs.map((a) =>
            a.length === 0 ? null : (
              <circle
                key={a.slice.key}
                cx="21"
                cy="21"
                r={R}
                fill="none"
                strokeWidth={active === a.index ? 7.5 : 6}
                strokeDasharray={`${String(a.length)} ${String(CIRCUMFERENCE - a.length)}`}
                strokeDashoffset={-a.offset}
                className={chartStroke[a.slice.tone]}
                onMouseEnter={() => {
                  setActive(a.index)
                }}
              />
            ),
          )}
        </svg>
        <div
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
          aria-hidden="true"
        >
          <span className="num text-lg font-semibold text-ink">
            {formatNumber(current?.value ?? total)}
          </span>
          <span className="max-w-20 truncate text-sm text-ink-muted">
            {current?.label ?? totalLabel}
          </span>
        </div>
        {current && (
          <div aria-hidden="true" className={cn(tooltipClass, 'top-0 left-full ml-2')}>
            <span className="num">
              {current.label}: {formatNumber(current.value)}
            </span>
          </div>
        )}
      </div>
      <ul className="flex flex-col gap-1.5 text-sm" aria-hidden="true">
        {slices.map((s, i) => (
          <li
            key={s.key}
            className={cn('flex items-center gap-2', active === i ? 'text-ink' : 'text-ink-muted')}
          >
            <span className={cn('size-2.5 rounded-sm', chartBg[s.tone])} />
            <span>{s.label}</span>
            <span className="num font-semibold text-ink">{formatNumber(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
