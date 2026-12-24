import { BarChart3, FolderOpen, Lock } from 'lucide-react'
import { useRef, useState } from 'react'
import { activeSprintOf, SprintSelect, useProjects, useSprints } from '@/features/projects'
import { useSettings } from '@/features/tasks'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import {
  EmptyState,
  ErrorState,
  GuideButton,
  GuidePanel,
  Select,
  TableSkeleton,
  useGuide,
  useGuideTour,
} from '@/shared/ui'
import { useAuth } from '@/features/auth'
import { useProjectReport } from '../api/queries'
import { AssigneeHoursChart, ComplianceDonut } from './ReportCharts'
import { AssigneeTable } from './ReportTables'
import { isPeriodInvalid, usePeriod } from '../model/period'
import { PeriodFilter } from './PeriodFilter'
import { SummaryCards } from './SummaryCards'

const t = messages.reports

/** 403/404 nghĩa là server từ chối theo quyền (R01) — không phải lỗi mạng nên không mời thử lại. */
function isForbidden(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 403 || err.status === 404)
}

/** Màn "Báo cáo hiệu suất" (CF-10): Manager chọn dự án mình quản lý; CEO chọn mọi dự án, chỉ xem. */
export function ProjectReportView() {
  // Danh sách dự án đã được server lọc theo quyền: Manager chỉ thấy dự án của mình.
  const projects = useProjects({ search: '', status: '', page: 1, pageSize: 100 })
  const [picked, setPicked] = useState('')
  const items = projects.data?.items ?? []
  // Chỉ có một dự án thì chọn sẵn, đỡ một thao tác.
  const projectId = picked !== '' ? picked : items.length === 1 ? (items[0]?.id ?? '') : ''
  const { period, setPeriod, valid } = usePeriod()
  // CF-13: chưa chọn tay (hoặc vừa đổi dự án) thì mặc định chu kỳ đang chạy, không có thì "Toàn dự án".
  const sprints = useSprints(projectId)
  const [pickedSprint, setPickedSprint] = useState<{ projectId: string; sprintId: string }>()
  const sprintList = sprints.data ?? []
  const sprintId =
    pickedSprint?.projectId === projectId
      ? pickedSprint.sprintId
      : (activeSprintOf(sprintList)?.id ?? '')
  // Chờ danh sách chu kỳ để khỏi gọi báo cáo toàn dự án rồi đổi ngay sang chu kỳ; lỗi thì coi như không có chu kỳ.
  const sprintsSettled = projectId === '' || sprints.data !== undefined || sprints.isError
  const query = sprintId === '' ? period : { from: '', to: '', sprintId }
  const report = useProjectReport(projectId, query, sprintsSettled && (sprintId !== '' || valid))
  // Server trả PERIOD_INVALID cũng hiện dưới ô, cùng câu với lỗi phía giao diện.
  const periodInvalid = sprintId === '' && (!valid || isPeriodInvalid(report.error))
  const { user } = useAuth()
  // Màn này KHÔNG tự hiện hướng dẫn: chỉ mở khi bấm "?".
  const guide = useGuide('reports', user?.id ?? '', { autoOpen: false })
  const guideButtonRef = useRef<HTMLButtonElement>(null)
  const runTour = useGuideTour(guideButtonRef)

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
      <header className="flex items-center gap-2">
        <h1 className="text-lg font-bold text-ink">{t.title}</h1>
        <GuideButton
          ref={guideButtonRef}
          open={guide.open}
          panelId={guide.panelId}
          onToggle={guide.toggle}
        />
      </header>
      {guide.open && (
        <GuidePanel
          id={guide.panelId}
          title={t.guide.title}
          steps={t.guide.steps}
          onDismiss={guide.dismiss}
          onShowOnScreen={() => {
            guide.dismiss()
            void runTour(t.tour, guide.show)
          }}
        />
      )}
      {items.length > 0 && (
        <div data-tour="report-filters" className="flex items-start gap-3">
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
          {projectId !== '' && sprintList.length > 0 && (
            // Đang chọn chu kỳ: 30rem (420px với cỡ chữ gốc 14px) để đủ "tên · ngày · trạng thái" (CF-13).
            // "Toàn dự án" thì hẹp hơn, nhường chỗ cho bộ lọc ngày nằm cùng hàng ở 1366px.
            <div className={sprintId === '' ? 'w-104' : 'w-120'}>
              <SprintSelect
                sprints={sprintList}
                value={sprintId}
                onChange={(id) => {
                  setPickedSprint({ projectId, sprintId: id })
                }}
              />
            </div>
          )}
          {/* Báo cáo theo chu kỳ đã có khoảng ngày riêng → ẩn bộ lọc ngày (server không nhận cả hai). */}
          {sprintId === '' && (
            <PeriodFilter period={period} onChange={setPeriod} invalid={periodInvalid} />
          )}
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
  const settings = useSettings()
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
      <SummaryCards summary={summary} storyPointHours={settings.data?.storyPointHours} />
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
        <ComplianceDonut compliance={summary.compliance} />
        <AssigneeHoursChart assignees={assignees} />
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-semibold text-ink">{t.assigneesTitle}</h2>
        <div data-tour="assignee-table">
          <AssigneeTable assignees={assignees} />
        </div>
      </section>
    </div>
  )
}
