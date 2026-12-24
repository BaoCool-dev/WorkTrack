import { cn } from '@/shared/lib/cn'
import { formatMinutesAsHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { DataTable, HoursLevelMark, cellClass } from '@/shared/ui'
import { formatDeviation, formatPercent, noDueNote, personName } from '../model/format'
import { byDeviation } from '../model/sort'
import type { AssigneeReport, Compliance } from '../model/types'

const t = messages.reports
const c = t.col
const num = cn(cellClass, 'num text-right')

function PercentCell({ compliance }: { compliance: Compliance }) {
  const note = noDueNote(compliance)
  return (
    <td className={num}>
      {formatPercent(compliance.percent)}
      {note && <span className="block text-sm text-ink-faint">{note}</span>}
    </td>
  )
}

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
        { label: c.level, tour: 'hours-level-col' },
      ]}
    >
      {byDeviation(assignees).map((a) => {
        const s = a.summary
        return (
          <tr key={a.userId ?? 'unassigned'}>
            <td className={cn(cellClass, a.userId === null ? 'text-ink-muted' : 'text-ink')}>
              {personName(a.userId, a.name)}
            </td>
            <td className={num}>{formatNumber(s.counts.total)}</td>
            <td className={num}>{formatNumber(s.counts.done)}</td>
            <td className={num}>{formatNumber(a.creditedStoryPoints)}</td>
            <PercentCell compliance={s.compliance} />
            <PercentCell compliance={s.originalCompliance} />
            <td className={num}>{formatNumber(s.extensions)}</td>
            <td className={num}>{formatMinutesAsHours(s.hours.estimatedMinutes)}</td>
            <td className={num}>{formatMinutesAsHours(s.hours.actualMinutes)}</td>
            <td className={num}>{formatDeviation(s.hours.deviationMinutes)}</td>
            <td className={cellClass}>
              <HoursLevelMark level={s.hours.level} labelled showText />
            </td>
          </tr>
        )
      })}
    </DataTable>
  )
}
