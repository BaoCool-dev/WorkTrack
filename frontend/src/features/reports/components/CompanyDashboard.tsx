import { Building2, Info, Lock } from 'lucide-react'
import { PROJECT_STATUSES, projectStatusTone } from '@/features/projects'
import { ApiError } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatDate, formatMinutesAsHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import {
  Badge,
  DataTable,
  EmptyState,
  ErrorState,
  HoursLevelMark,
  TableSkeleton,
  cellClass,
} from '@/shared/ui'
import { useCompanyReport } from '../api/queries'
import { formatPercent } from '../model/format'
import type { CompanyProjectRow, CompanyReport } from '../model/types'
import { isPeriodInvalid, usePeriod } from '../model/period'
import { PeriodFilter } from './PeriodFilter'
import { SummaryCards } from './SummaryCards'

const t = messages.reports
const tc = t.company
const statusLabels = messages.projects.status
const num = cn(cellClass, 'num text-right')

/**
 * Dashboard toàn công ty (CF-11) — CHẾ ĐỘ CHỈ XEM cho CEO.
 * Cố ý không có nút tạo/sửa/xóa nào (quy tắc cứng §5.2); backend cũng chỉ mở GET.
 */
export function CompanyDashboardView() {
  const { period, setPeriod, valid } = usePeriod()
  const q = useCompanyReport(period, valid)
  // Khoảng ngày sai (giao diện tự phát hiện hoặc server trả PERIOD_INVALID) chỉ báo dưới ô "Đến ngày".
  const periodInvalid = !valid || isPeriodInvalid(q.error)

  let content
  if (periodInvalid) content = null
  else if (q.isError && !q.data)
    content =
      q.error instanceof ApiError && q.error.status === 403 ? (
        <EmptyState icon={Lock} title={t.forbiddenTitle} description={tc.forbiddenDescription} />
      ) : (
        <ErrorState
          title={t.loadError}
          errorRef={q.error instanceof ApiError ? q.error.code : undefined}
          onRetry={() => void q.refetch()}
        />
      )
  else if (!q.data) content = <TableSkeleton rows={6} />
  else if (q.data.projects.length === 0)
    content = (
      <EmptyState icon={Building2} title={tc.emptyTitle} description={tc.emptyDescription} />
    )
  else content = <CompanyBody report={q.data} />

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-baseline gap-3">
        <h1 className="text-lg font-bold text-ink">{tc.title}</h1>
        <p className="text-sm text-ink-muted">{tc.meta}</p>
      </header>
      <div className="flex items-start gap-2 rounded-md border border-line bg-subtle p-3">
        <Info size={16} strokeWidth={2} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden />
        <div>
          <p className="text-base font-semibold text-ink">{tc.readOnly}</p>
          <p className="text-sm text-ink-muted">{tc.readOnlyDetail}</p>
        </div>
      </div>
      <PeriodFilter period={period} onChange={setPeriod} invalid={periodInvalid} />
      {content}
    </div>
  )
}

function CompanyBody({ report }: { report: CompanyReport }) {
  return (
    <div className="flex flex-col gap-4">
      <SummaryCards summary={report.summary} />
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-ink">{tc.statusTitle}</h2>
        <ul className="flex flex-wrap gap-2">
          {PROJECT_STATUSES.map((s) => (
            <li
              key={s}
              className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2"
            >
              <Badge tone={projectStatusTone[s]}>{statusLabels[s]}</Badge>
              <span className="num text-base font-semibold text-ink">
                {formatNumber(report.statusCounts[s] ?? 0)}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-ink">{tc.projectsTitle}</h2>
        <ProjectsTable projects={report.projects} />
      </section>
    </div>
  )
}

function ProjectsTable({ projects }: { projects: CompanyProjectRow[] }) {
  const c = t.col
  return (
    <DataTable
      label={tc.projectsTable}
      head={[
        { label: c.project },
        { label: c.status },
        { label: c.manager },
        { label: c.endDate },
        { label: c.done, numeric: true },
        { label: c.compliance, numeric: true },
        { label: c.actual, numeric: true },
        { label: c.level },
      ]}
    >
      {projects.map((p) => {
        const s = p.summary
        return (
          <tr key={p.id}>
            <td className={cn(cellClass, 'font-semibold text-ink')}>{p.name}</td>
            <td className={cellClass}>
              <Badge tone={projectStatusTone[p.status]}>{statusLabels[p.status]}</Badge>
            </td>
            <td className={cn(cellClass, 'text-ink')}>{p.managerName}</td>
            <td className={cn(cellClass, 'num text-ink-muted')}>
              {formatDate(p.endDate) ?? t.noValue}
            </td>
            <td
              className={num}
            >{`${formatNumber(s.counts.done)}/${formatNumber(s.counts.total)}`}</td>
            <td className={num}>{formatPercent(s.compliance.percent)}</td>
            <td className={num}>
              {`${formatMinutesAsHours(s.hours.actualMinutes)} / ${formatMinutesAsHours(s.hours.estimatedMinutes)}`}
            </td>
            <td className={cellClass}>
              <HoursLevelMark level={s.hours.level} labelled />
            </td>
          </tr>
        )
      })}
    </DataTable>
  )
}
