import { useState, type ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'
import { chartBg, chartFocusClass, tooltipClass, type ChartTone } from './chartTone'
import { useChartCursor } from './useChartCursor'

export interface BarSeries {
  key: string
  label: string
  tone: ChartTone
}

export interface BarGroup {
  key: string
  label: string
  /** Giá trị theo `series.key`, cùng thứ tự với `series`. */
  values: Record<string, number>
  /** Dòng phụ hiện thêm trong tooltip (ví dụ trạng thái, người quản lý). */
  details?: string[]
}

interface GroupedBarChartProps {
  /** Tên biểu đồ — mở đầu aria-label. */
  label: string
  series: BarSeries[]
  groups: BarGroup[]
  format: (value: number) => string
  /** Chữ ở cuối mỗi hàng; mặc định là các giá trị nối bằng " / ". */
  valueText?: (group: BarGroup) => ReactNode
  /** Số hàng hiện khi thu gọn (mặc định 10); còn lại mở bằng "Xem tất cả". */
  limit?: number
}

const DEFAULT_LIMIT = 10

/**
 * Biểu đồ thanh ngang nhóm dựng bằng div (không thư viện). Đổi từ cột đứng ngày 19/12/2026:
 * cột đứng phải cắt tên dự án còn ~8 ký tự và cuộn ngang khi quá 10 nhóm.
 * - Mỗi nhóm một hàng: tên đầy đủ bên trái, các thanh ở giữa, số liệu ghi ở cuối hàng,
 *   nên nhóm nhỏ vẫn đọc được số dù thanh rất ngắn so với nhóm lớn nhất.
 * - Sắp theo chuỗi đầu tiên giảm dần, hiện `limit` hàng đầu.
 */
export function GroupedBarChart({
  label,
  series,
  groups,
  format,
  valueText,
  limit = DEFAULT_LIMIT,
}: GroupedBarChartProps) {
  const [expanded, setExpanded] = useState(false)
  const first = series[0]?.key ?? ''
  const sorted = [...groups].sort((a, b) => (b.values[first] ?? 0) - (a.values[first] ?? 0))
  const rows = expanded ? sorted : sorted.slice(0, limit)
  const { active, setActive, focusProps } = useChartCursor(rows.length)
  const max = Math.max(1, ...groups.flatMap((g) => series.map((s) => g.values[s.key] ?? 0)))
  const ariaLabel = describe(label, series, sorted, format)
  const text =
    valueText ?? ((g: BarGroup) => series.map((s) => format(g.values[s.key] ?? 0)).join(' / '))

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex gap-4 text-sm text-ink-muted" aria-hidden="true">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className={cn('size-2.5 rounded-sm', chartBg[s.tone])} />
            {s.label}
          </li>
        ))}
      </ul>
      <div
        role="img"
        aria-label={ariaLabel}
        {...focusProps}
        className={cn('flex flex-col rounded-sm', chartFocusClass)}
        onMouseLeave={() => {
          setActive(null)
        }}
      >
        {rows.map((g, i) => (
          <div
            key={g.key}
            className={cn(
              'relative grid grid-cols-[minmax(8rem,14rem)_1fr_auto] items-center gap-3 rounded-sm px-1 py-1.5',
              active === i && 'bg-subtle',
            )}
            onMouseEnter={() => {
              setActive(i)
            }}
          >
            <span className="truncate text-sm text-ink" title={g.label}>
              {g.label}
            </span>
            <div className="flex flex-col gap-0.5">
              {series.map((s) => (
                <div
                  key={s.key}
                  className={cn('h-2.5 rounded-r-sm', chartBg[s.tone])}
                  style={{ width: `${String(((g.values[s.key] ?? 0) / max) * 100)}%` }}
                />
              ))}
            </div>
            <span className="num min-w-20 text-right text-sm text-ink-muted">{text(g)}</span>
            {active === i && (
              <div aria-hidden="true" className={cn(tooltipClass, 'top-full left-56 z-20 mt-1')}>
                <p className="font-semibold">{g.label}</p>
                {series.map((s) => (
                  <p key={s.key} className="num">
                    {s.label}: {format(g.values[s.key] ?? 0)}
                  </p>
                ))}
                {g.details?.map((d) => (
                  <p key={d}>{d}</p>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {sorted.length > limit && (
        <button
          type="button"
          onClick={() => {
            setExpanded((v) => !v)
          }}
          className="self-start text-sm font-semibold text-accent hover:underline"
        >
          {expanded ? messages.common.showLess : messages.common.showAll(sorted.length)}
        </button>
      )}
    </div>
  )
}

function describe(
  label: string,
  series: BarSeries[],
  groups: BarGroup[],
  format: (v: number) => string,
) {
  const parts = groups.map(
    (g) =>
      `${g.label}: ${series.map((s) => `${s.label} ${format(g.values[s.key] ?? 0)}`).join(', ')}`,
  )
  return [label, ...parts].join('. ')
}
