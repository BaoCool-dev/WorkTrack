import { cn } from '@/shared/lib/cn'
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
}

const PLOT_HEIGHT = 'h-40'

/**
 * Biểu đồ cột nhóm dựng bằng div (không thư viện).
 * Mỗi nhóm có bề rộng tối thiểu; khung ngoài `overflow-x-auto` nên khi nhiều hơn ~10 nhóm
 * thì cuộn ngang thay vì bóp nhỏ cột tới mức không đọc được.
 */
export function GroupedBarChart({ label, series, groups, format }: GroupedBarChartProps) {
  const { active, setActive, focusProps } = useChartCursor(groups.length)
  const max = Math.max(1, ...groups.flatMap((g) => series.map((s) => g.values[s.key] ?? 0)))
  const ariaLabel = describe(label, series, groups, format)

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
        className={cn('overflow-x-auto rounded-sm', chartFocusClass)}
        onMouseLeave={() => {
          setActive(null)
        }}
      >
        <div className="flex min-w-full items-end gap-3 px-1 pt-1">
          {groups.map((g, i) => (
            <div
              key={g.key}
              className="relative flex min-w-16 flex-1 flex-col items-center gap-1"
              onMouseEnter={() => {
                setActive(i)
              }}
            >
              <div
                className={cn(
                  'flex w-full items-end justify-center gap-1 border-b border-line',
                  PLOT_HEIGHT,
                  active === i && 'bg-subtle',
                )}
              >
                {series.map((s) => (
                  <div
                    key={s.key}
                    className={cn('w-4 rounded-t-sm', chartBg[s.tone])}
                    style={{ height: `${String(((g.values[s.key] ?? 0) / max) * 100)}%` }}
                  />
                ))}
              </div>
              <span className="w-full truncate text-center text-sm text-ink-muted" title={g.label}>
                {g.label}
              </span>
              {active === i && (
                <div
                  aria-hidden="true"
                  className={cn(tooltipClass, 'top-0 left-1/2 -translate-x-1/2')}
                >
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
      </div>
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
