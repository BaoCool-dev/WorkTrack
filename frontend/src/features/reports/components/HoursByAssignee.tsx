import { formatMinutesAsHours } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { personName } from '../model/format'
import type { AssigneeReport } from '../model/types'

const t = messages.reports

/**
 * Biểu đồ cột ngang tự vẽ bằng SVG (không thêm thư viện biểu đồ chỉ cho một hình):
 * mỗi người hai thanh — Dự kiến (nhạt) và Thực tế (đậm), cùng một thang đo.
 * Số liệu đầy đủ vẫn có ở bảng bên dưới, nên aria-label chỉ cần tóm tắt.
 */
export function HoursByAssignee({ assignees }: { assignees: AssigneeReport[] }) {
  const max = Math.max(
    1,
    ...assignees.flatMap((a) => [a.summary.hours.estimatedMinutes, a.summary.hours.actualMinutes]),
  )
  const rowH = 28
  const labelW = 140
  const valueW = 56
  const chartW = 480
  const height = assignees.length * rowH
  const width = (m: number) => (m / max) * chartW
  const summary = assignees
    .map(
      (a) =>
        `${personName(a.userId, a.name)}: ${t.seriesEstimated} ${formatMinutesAsHours(a.summary.hours.estimatedMinutes)}, ${t.seriesActual} ${formatMinutesAsHours(a.summary.hours.actualMinutes)}`,
    )
    .join('; ')

  return (
    <section className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">
      <div className="flex items-center gap-4">
        <h2 className="text-base font-semibold text-ink">{t.hoursChart}</h2>
        <ul className="ml-auto flex gap-3 text-sm text-ink-muted">
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-sm bg-accent-soft" />
            {t.seriesEstimated}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-sm bg-accent" />
            {t.seriesActual}
          </li>
        </ul>
      </div>
      <svg
        role="img"
        aria-label={`${t.hoursChart}. ${summary}`}
        viewBox={`0 0 ${String(labelW + chartW + valueW)} ${String(height)}`}
        className="w-full max-w-3xl"
      >
        {assignees.map((a, i) => {
          const y = i * rowH
          const { estimatedMinutes: est, actualMinutes: act } = a.summary.hours
          return (
            <g key={a.userId ?? 'unassigned'}>
              <text x={0} y={y + 17} className="fill-ink-muted text-[12px]">
                {personName(a.userId, a.name)}
              </text>
              <rect
                x={labelW}
                y={y + 4}
                height={9}
                width={width(est)}
                rx={2}
                className="fill-accent-soft"
              />
              <rect
                x={labelW}
                y={y + 14}
                height={9}
                width={width(act)}
                rx={2}
                className="fill-accent"
              />
              <text x={labelW + chartW + 6} y={y + 17} className="num fill-ink-muted text-[12px]">
                {formatMinutesAsHours(act)}
              </text>
            </g>
          )
        })}
      </svg>
    </section>
  )
}
