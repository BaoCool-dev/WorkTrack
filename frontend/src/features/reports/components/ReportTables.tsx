import { statusGroupTone } from '@/features/projects'
import { cn } from '@/shared/lib/cn'
import { formatDate, formatMinutesAsHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Badge, DataTable, HoursLevelMark, cellClass } from '@/shared/ui'
import { formatDeviation, formatOptionalMinutes, formatPercent, personName } from '../model/format'
import type { AssigneeReport, TaskReportRow } from '../model/types'

const t = messages.reports
const c = t.col
const groupLabels = messages.projects.groups
const num = cn(cellClass, 'num text-right')

export function AssigneeTable({ assignees }: { assignees: AssigneeReport[] }) {
  return (
    <DataTable
      label={t.assigneesTable}
      head={[
        { label: c.person },
        { label: c.tasks, numeric: true },
        { label: c.done, numeric: true },
        { label: c.creditedStoryPoints, numeric: true },
        { label: c.compliance, numeric: true },
        { label: c.originalCompliance, numeric: true },
        { label: c.extensions, numeric: true },
        { label: c.estimated, numeric: true },
        { label: c.actual, numeric: true },
        { label: c.deviation, numeric: true },
        { label: c.level },
      ]}
    >
      {assignees.map((a) => {
        const s = a.summary
        return (
          <tr key={a.userId ?? 'unassigned'}>
            <td className={cn(cellClass, a.userId === null ? 'text-ink-muted' : 'text-ink')}>
              {personName(a.userId, a.name)}
            </td>
            <td className={num}>{formatNumber(s.counts.total)}</td>
            <td className={num}>{formatNumber(s.counts.done)}</td>
            <td className={num}>{formatNumber(a.creditedStoryPoints)}</td>
            <td className={num}>{formatPercent(s.compliance.percent)}</td>
            <td className={num}>{formatPercent(s.originalCompliance.percent)}</td>
            <td className={num}>{formatNumber(s.extensions)}</td>
            <td className={num}>{formatMinutesAsHours(s.hours.estimatedMinutes)}</td>
            <td className={num}>{formatMinutesAsHours(s.hours.actualMinutes)}</td>
            <td className={num}>{formatDeviation(s.hours.deviationMinutes)}</td>
            <td className={cellClass}>
              <HoursLevelMark level={s.hours.level} labelled />
            </td>
          </tr>
        )
      })}
    </DataTable>
  )
}

export function TaskReportTable({ tasks }: { tasks: TaskReportRow[] }) {
  return (
    <DataTable
      label={t.tasksTable}
      head={[
        { label: c.task },
        { label: c.person },
        { label: c.status },
        { label: c.storyPoint, numeric: true },
        { label: c.estimated, numeric: true },
        { label: c.actual, numeric: true },
        { label: c.deviation, numeric: true },
        { label: c.level },
        { label: c.due },
        { label: c.deadline },
      ]}
    >
      {tasks.map((row) => (
        <tr key={row.id}>
          <td className={cn(cellClass, 'text-ink')}>
            <span className="inline-flex items-center gap-2">
              {row.title}
              {row.rejected && <Badge tone="warn">{t.rejectedBadge}</Badge>}
            </span>
          </td>
          <td className={cn(cellClass, row.assigneeId === null ? 'text-ink-muted' : 'text-ink')}>
            {personName(row.assigneeId, row.assigneeName)}
          </td>
          <td className={cellClass}>
            <Badge tone={statusGroupTone[row.statusGroup]}>{groupLabels[row.statusGroup]}</Badge>
          </td>
          <td className={num}>
            {row.storyPoint === null ? t.noValue : formatNumber(row.storyPoint)}
          </td>
          <td className={num}>{formatOptionalMinutes(row.estimatedMinutes)}</td>
          <td className={num}>{formatMinutesAsHours(row.actualMinutes)}</td>
          <td className={num}>
            {row.estimatedMinutes === null ? t.noValue : formatDeviation(row.deviationMinutes)}
          </td>
          <td className={cellClass}>
            <HoursLevelMark level={row.level} labelled />
          </td>
          <td className={cn(cellClass, 'num text-ink-muted')}>
            {formatDate(row.dueDate) ?? t.noValue}
          </td>
          <td className={cellClass}>
            {row.overdue ? (
              <Badge tone="bad">{t.overdueBadge}</Badge>
            ) : (
              <span className={row.deadline === 'late' ? 'text-bad' : 'text-ink-muted'}>
                {t.deadline[row.deadline]}
              </span>
            )}
          </td>
        </tr>
      ))}
    </DataTable>
  )
}
