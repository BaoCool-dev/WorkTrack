import { Building2, Info, Lock } from 'lucide-react'
import { useRef } from 'react'
import { useAuth } from '@/features/auth'
import { useSettings } from '@/features/tasks'
import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import {
  EmptyState,
  ErrorState,
  GuideButton,
  GuidePanel,
  TableSkeleton,
  useGuide,
  useGuideTour,
} from '@/shared/ui'
import { useCompanyReport } from '../api/queries'
import type { CompanyReport } from '../model/types'
import { isPeriodInvalid, usePeriod } from '../model/period'
import { PeriodFilter } from './PeriodFilter'
import { ComplianceDonut, ProjectHoursChart, StatusDonut } from './ReportCharts'
import { SummaryCards } from './SummaryCards'

const t = messages.reports
const tc = t.company

/**
 * Dashboard toàn công ty (CF-11) — CHẾ ĐỘ CHỈ XEM cho CEO.
 * Cố ý không có nút tạo/sửa/xóa nào (quy tắc cứng §5.2); backend cũng chỉ mở GET.
 */
export function CompanyDashboardView() {
  const { period, setPeriod, valid } = usePeriod()
  const q = useCompanyReport(period, valid)
  // Khoảng ngày sai (giao diện tự phát hiện hoặc server trả PERIOD_INVALID) chỉ báo dưới ô "Đến ngày".
  const periodInvalid = !valid || isPeriodInvalid(q.error)
  const { user } = useAuth()
  // Màn này KHÔNG tự hiện hướng dẫn: chỉ mở khi bấm "?".
  const guide = useGuide('company', user?.id ?? '', { autoOpen: false })
  const guideButtonRef = useRef<HTMLButtonElement>(null)
  const runTour = useGuideTour(guideButtonRef)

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
      <header className="flex items-center gap-2">
        <h1 className="text-lg font-bold text-ink">{tc.title}</h1>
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
          title={tc.guide.title}
          steps={tc.guide.steps}
          onDismiss={guide.dismiss}
          onShowOnScreen={() => {
            guide.dismiss()
            void runTour(tc.tour, guide.show)
          }}
        />
      )}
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
  const settings = useSettings()
  return (
    <div className="flex flex-col gap-4">
      <SummaryCards summary={report.summary} storyPointHours={settings.data?.storyPointHours} />
      <div className="grid grid-cols-2 gap-4">
        <ComplianceDonut compliance={report.summary.compliance} />
        <StatusDonut counts={report.statusCounts} />
      </div>
      <div data-tour="project-chart">
        <ProjectHoursChart projects={report.projects} />
      </div>
    </div>
  )
}
