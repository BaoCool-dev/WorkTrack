import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { PROJECT_STATUSES, projectStatusTone } from '@/features/projects'
import { cn } from '@/shared/lib/cn'
import {
  formatDate,
  formatHoursValue,
  formatMinutesAsHours,
  formatNumber,
} from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import {
  Badge,
  DonutChart,
  GroupedBarChart,
  type BarGroup,
  type BarSeries,
  type ChartTone,
} from '@/shared/ui'
import { formatPercent, noDueNote, personName } from '../model/format'
import { compareProjects } from '../model/sort'
import type { AssigneeReport, CompanyProjectRow, CompanyReport, Compliance } from '../model/types'

const t = messages.reports
const tc = t.company
const statusLabels = messages.projects.status

// Hai chuỗi giờ theo design-system §3: Dự kiến `accent-soft`, Thực tế `accent`.
const HOURS_SERIES: BarSeries[] = [
  { key: 'estimated', label: t.seriesEstimated, tone: 'accentSoft' },
  { key: 'actual', label: t.seriesActual, tone: 'accent' },
]

/** Số ở cuối hàng theo mẫu "thực tế/dự kiến h" (§2); vượt dự kiến thì màu bad kèm chữ "vượt". */
function hoursText(g: BarGroup) {
  const est = g.values.estimated ?? 0
  const actual = g.values.actual ?? 0
  const over = est > 0 && actual > est
  return (
    <span className={cn(over && 'font-semibold text-bad')}>
      {formatHoursValue(actual / 60)}/{formatHoursValue(est / 60)}h{over && ` ${t.overrun}`}
    </span>
  )
}

// Màu trạng thái của Badge đổi sang tông biểu đồ ('accent' của Badge không dùng ở đây).
const statusChartTone: Record<string, ChartTone> = {
  ok: 'ok',
  warn: 'warn',
  bad: 'bad',
  draft: 'draft',
  active: 'active',
  accent: 'accent',
}

/** Khung chung của một biểu đồ: tiêu đề khối + thẻ viền. */
export function ChartPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <div className="rounded-md border border-line bg-surface p-4">{children}</div>
    </section>
  )
}

/** Vòng tuân thủ: đúng hạn / trễ hạn / không đặt hạn — lấy thẳng từ summary.compliance. */
export function ComplianceDonut({ compliance }: { compliance: Compliance }) {
  return (
    <ChartPanel title={t.complianceChart}>
      <DonutChart
        label={`${t.complianceChart}. ${t.col.compliance} ${formatPercent(compliance.percent)}`}
        totalLabel={t.chartTotal}
        slices={[
          { key: 'on_time', label: t.deadline.on_time, value: compliance.onTime, tone: 'ok' },
          { key: 'late', label: t.deadline.late, value: compliance.late, tone: 'bad' },
          { key: 'no_due', label: t.deadline.no_due, value: compliance.noDue, tone: 'draft' },
        ]}
      />
    </ChartPanel>
  )
}

/** Vòng số dự án theo trạng thái (Dashboard CEO), cùng màu với Badge trạng thái dự án. */
export function StatusDonut({ counts }: { counts: CompanyReport['statusCounts'] }) {
  return (
    <ChartPanel title={tc.statusTitle}>
      <DonutChart
        label={tc.statusTitle}
        totalLabel={t.chartTotal}
        slices={PROJECT_STATUSES.map((s) => ({
          key: s,
          label: statusLabels[s],
          value: counts[s] ?? 0,
          tone: statusChartTone[projectStatusTone[s]] ?? 'draft',
        }))}
      />
    </ChartPanel>
  )
}

/** Giờ dự kiến và thực tế theo người (báo cáo dự án). */
export function AssigneeHoursChart({ assignees }: { assignees: AssigneeReport[] }) {
  return (
    <ChartPanel title={t.hoursChart}>
      <GroupedBarChart
        label={t.hoursChart}
        series={HOURS_SERIES}
        format={formatMinutesAsHours}
        valueText={hoursText}
        groups={assignees.map((a) => ({
          key: a.userId ?? 'unassigned',
          label: personName(a.userId, a.name),
          values: {
            estimated: a.summary.hours.estimatedMinutes,
            actual: a.summary.hours.actualMinutes,
          },
          details: [
            t.chartDetail(
              t.col.done,
              `${formatNumber(a.summary.counts.done)}/${formatNumber(a.summary.counts.total)}`,
            ),
          ],
        }))}
      />
    </ChartPanel>
  )
}

/**
 * Giờ dự kiến và thực tế theo dự án (Dashboard CEO). Thay bảng các dự án nên đưa trạng thái,
 * Manager, hạn kết thúc, số việc xong và tỷ lệ tuân thủ vào tooltip của từng cột.
 */
export function ProjectHoursChart({ projects }: { projects: CompanyProjectRow[] }) {
  const c = t.col
  const navigate = useNavigate()
  const byId = new Map(projects.map((p) => [p.id, p]))
  return (
    <ChartPanel title={tc.hoursChart}>
      <GroupedBarChart
        label={tc.hoursChart}
        series={HOURS_SERIES}
        format={formatMinutesAsHours}
        valueText={hoursText}
        sort={(a, b) => compareProjects(byId.get(a.key), byId.get(b.key))}
        sortNote={tc.sortByOnTime}
        subLabel={(g) => onTimeText(byId.get(g.key)?.summary.compliance)}
        badge={(g) =>
          byId.get(g.key)?.status === 'cancelled' ? (
            <Badge tone={projectStatusTone.cancelled}>{statusLabels.cancelled}</Badge>
          ) : null
        }
        ariaName={(g) =>
          byId.get(g.key)?.status === 'cancelled'
            ? `${g.label} (${statusLabels.cancelled})`
            : g.label
        }
        onSelect={(g) => {
          // CEO bấm vào đây để xem việc trễ nên mở thẳng Kanban (L10).
          void navigate(`/projects/${g.key}?tab=board`)
        }}
        selectHint={tc.openProjectHint}
        groups={projects.map((p) => {
          const s = p.summary
          return {
            key: p.id,
            label: p.name,
            values: { estimated: s.hours.estimatedMinutes, actual: s.hours.actualMinutes },
            details: [
              t.chartDetail(c.status, statusLabels[p.status]),
              t.chartDetail(c.manager, p.managerName),
              t.chartDetail(c.endDate, formatDate(p.endDate) ?? t.noValue),
              t.chartDetail(
                c.done,
                `${formatNumber(s.counts.done)}/${formatNumber(s.counts.total)}`,
              ),
              t.chartDetail(c.compliance, formatPercent(s.compliance.percent)),
            ],
          }
        })}
      />
    </ChartPanel>
  )
}

function onTimeText(c: Compliance | undefined): string {
  if (!c || c.percent === null) return tc.noOnTimeData
  const note = noDueNote(c)
  return tc.onTimeRate(formatPercent(c.percent)) + (note ? ` (${note})` : '')
}
