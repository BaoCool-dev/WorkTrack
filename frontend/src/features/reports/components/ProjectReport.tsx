import { BarChart3, FolderOpen, Lock } from 'lucide-react'
import { useState } from 'react'
import { useProjects } from '@/features/projects'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { EmptyState, ErrorState, Select, TableSkeleton } from '@/shared/ui'
import { useProjectReport } from '../api/queries'
import { HoursByAssignee } from './HoursByAssignee'
import { AssigneeTable, TaskReportTable } from './ReportTables'
import { isPeriodInvalid, usePeriod } from '../model/period'
import { PeriodFilter } from './PeriodFilter'
import { SummaryCards } from './SummaryCards'

const t = messages.reports

/** 403/404 nghĩa là server từ chối theo quyền (R01) — không phải lỗi mạng nên không mời thử lại. */
function isForbidden(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 403 || err.status === 404)
}

/** Màn "Báo cáo hiệu suất" (CF-10): Manager chọn dự án mình quản lý để xem báo cáo. */
export function ProjectReportView() {
  // Danh sách dự án đã được server lọc theo quyền: Manager chỉ thấy dự án của mình.
  const projects = useProjects({ search: '', status: '', page: 1, pageSize: 100 })
  const [picked, setPicked] = useState('')
  const items = projects.data?.items ?? []
  // Chỉ có một dự án thì chọn sẵn, đỡ một thao tác.
  const projectId = picked !== '' ? picked : items.length === 1 ? (items[0]?.id ?? '') : ''
  const { period, setPeriod, valid } = usePeriod()
  const report = useProjectReport(projectId, period, valid)
  // Server trả PERIOD_INVALID cũng hiện dưới ô, cùng câu với lỗi phía giao diện.
  const periodInvalid = !valid || isPeriodInvalid(report.error)

  let content
  if (projects.isError && !projects.data)
    content = (
      <ErrorState
        title={t.loadError}
        errorRef={projects.error instanceof ApiError ? projects.error.code : undefined}
        onRetry={() => void projects.refetch()}
      />
    )
  else if (!projects.data) content = <TableSkeleton rows={6} />
  else if (items.length === 0)
    content = (
      <EmptyState
        icon={FolderOpen}
        title={t.noProjectsTitle}
        description={t.noProjectsDescription}
      />
    )
  else content = <ReportBody projectId={projectId} report={report} periodInvalid={periodInvalid} />

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-baseline gap-3">
        <h1 className="text-lg font-bold text-ink">{t.title}</h1>
        <p className="text-sm text-ink-muted">{t.meta}</p>
      </header>
      {items.length > 0 && (
        <div className="flex items-start gap-3">
          <div className="w-72">
            <Select
              label={t.projectSelect}
              value={projectId}
              options={[
                { value: '', label: t.projectPlaceholder, disabled: true },
                ...items.map((p) => ({ value: p.id, label: p.name })),
              ]}
              onChange={(e) => {
                setPicked(e.target.value)
              }}
            />
          </div>
          <PeriodFilter period={period} onChange={setPeriod} invalid={periodInvalid} />
        </div>
      )}
      {content}
    </div>
  )
}

function ReportBody({
  projectId,
  report,
  periodInvalid,
}: {
  projectId: string
  report: ReturnType<typeof useProjectReport>
  periodInvalid: boolean
}) {
  if (projectId === '') return <p className="text-sm text-ink-muted">{t.pickProject}</p>
  // Khoảng ngày sai đã báo ngay dưới ô "Đến ngày", không hiện thêm khối lỗi chung.
  if (periodInvalid) return null
  if (report.isError && !report.data)
    return isForbidden(report.error) ? (
      <EmptyState icon={Lock} title={t.forbiddenTitle} description={t.forbiddenDescription} />
    ) : (
      <ErrorState
        title={t.loadError}
        errorRef={report.error instanceof ApiError ? report.error.code : undefined}
        onRetry={() => void report.refetch()}
      />
    )
  if (!report.data) return <TableSkeleton rows={6} />
  const { summary, assignees, tasks } = report.data
  if (tasks.length === 0)
    return <EmptyState icon={BarChart3} title={t.emptyTitle} description={t.emptyDescription} />
  return (
    <div className="flex flex-col gap-4">
      <SummaryCards summary={summary} />
      <HoursByAssignee assignees={assignees} />
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-ink">{t.assigneesTitle}</h2>
        <AssigneeTable assignees={assignees} />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-ink">{t.tasksTitle}</h2>
        <TaskReportTable tasks={tasks} />
      </section>
    </div>
  )
}
