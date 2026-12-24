import { formatMinutesAsHours } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { useWeekHours } from '../api/queries'

const t = messages.reports.week

/** Khối "Giờ của tôi tuần này" ở đáy Sidebar (design-system §4): số + thanh 4px. */
export function WeekHoursWidget() {
  const q = useWeekHours()
  // Lỗi hoặc đang tải: ẩn khối, đây là thông tin phụ — không chiếm chỗ bằng thông báo lỗi.
  if (!q.data) return null
  const { loggedMinutes, targetMinutes } = q.data
  const logged = formatMinutesAsHours(loggedMinutes)
  const target = formatMinutesAsHours(targetMinutes)
  const pct = targetMinutes > 0 ? Math.min(100, (loggedMinutes * 100) / targetMinutes) : 0
  return (
    <div className="flex flex-col gap-1.5 px-1.5 pb-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-sm whitespace-nowrap text-ink-faint">{t.label}</span>
        <span className="num text-sm font-semibold whitespace-nowrap text-ink">
          {t.value(logged, target)}
        </span>
      </div>
      <div
        role="img"
        aria-label={t.bar(logged, target)}
        className="h-1 overflow-hidden rounded-full bg-line"
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${String(pct)}%` }} />
      </div>
    </div>
  )
}
