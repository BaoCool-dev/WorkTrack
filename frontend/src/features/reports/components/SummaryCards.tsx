import { formatMinutesAsHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { HoursLevelMark } from '@/shared/ui'
import { formatDeviation, formatPercent, noDueNote } from '../model/format'
import type { ReportSummary } from '../model/types'
import { ProgressBar, StatCard } from './StatCard'

const t = messages.reports.cards

export interface SummaryCardsProps {
  summary: ReportSummary
  /** Hệ số giờ/Story Point hiện tại (GET /settings); chưa tải được thì không hiện dòng hệ số. */
  storyPointHours?: number
}

/** Năm thẻ số liệu dùng chung cho báo cáo dự án và Dashboard công ty. */
export function SummaryCards({ summary, storyPointHours }: SummaryCardsProps) {
  const { compliance, hours, counts, storyPoints, rework } = summary
  const noDue = noDueNote(compliance)
  const donePct = counts.total === 0 ? 0 : (counts.done * 100) / counts.total
  return (
    <div className="grid grid-cols-5 gap-3">
      <StatCard
        tour="compliance-card"
        title={t.compliance}
        value={
          <>
            {formatPercent(compliance.percent)}
            {noDue && <span className="ml-1.5 text-sm font-normal text-ink-muted">{noDue}</span>}
          </>
        }
        note={
          <span className="num">
            {t.complianceNote(
              formatNumber(compliance.onTime),
              formatNumber(compliance.late),
              formatNumber(compliance.noDue),
            )}
          </span>
        }
      />
      <StatCard
        title={t.hours}
        value={`${formatMinutesAsHours(hours.actualMinutes)} / ${formatMinutesAsHours(hours.estimatedMinutes)}`}
        note={
          <span className="flex flex-col gap-0.5">
            <span className="inline-flex items-center gap-1.5">
              <HoursLevelMark level={hours.level} labelled />
              <span className="num">{t.hoursNote(formatDeviation(hours.deviationMinutes))}</span>
            </span>
            {storyPointHours !== undefined && (
              <>
                <span data-tour="sp-rate" className="num text-ink-faint">
                  {t.spRate(formatNumber(storyPointHours))}
                </span>
                {/* SUS vòng 1: chữ thấy ngay thay cho tooltip title (bàn phím/cảm ứng không mở được title). */}
                <span className="text-ink-faint">{t.spRateHint}</span>
              </>
            )}
          </span>
        }
      />
      <StatCard
        title={t.progress}
        value={`${formatNumber(counts.done)}/${formatNumber(counts.total)}`}
        note={t.progressNote(storyPoints.done, storyPoints.total)}
      >
        <ProgressBar
          percent={donePct}
          label={`${t.progress} ${formatNumber(Math.round(donePct))}%`}
        />
      </StatCard>
      <StatCard
        title={t.rework}
        value={formatPercent(rework.percent)}
        note={t.reworkNote(rework.rejected, rework.reviewed)}
      />
      <StatCard
        title={t.overdue}
        value={
          <span className={summary.overdue > 0 ? 'text-bad' : undefined}>
            {formatNumber(summary.overdue)}
          </span>
        }
        note={t.overdueNote}
      />
    </div>
  )
}
