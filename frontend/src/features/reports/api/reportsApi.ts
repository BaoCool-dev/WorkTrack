import { http } from '@/shared/api/http'
import type { CompanyReport, ProjectReport, ReportPeriod, WeekHours } from '../model/types'

const id = encodeURIComponent

/** GV5: chỉ gửi đầu nào đã chọn — thiếu cả hai thì server không lọc (hành vi cũ). */
function periodQuery(period: ReportPeriod | undefined): string {
  if (!period) return ''
  const q = new URLSearchParams()
  if (period.from !== '') q.set('from', period.from)
  if (period.to !== '') q.set('to', period.to)
  const s = q.toString()
  return s === '' ? '' : `?${s}`
}

// CF-10, CF-11: chỉ có GET — Dashboard công ty là chế độ chỉ xem, không có lời gọi ghi.
export const reportsApi = {
  project: (projectId: string, period?: ReportPeriod) =>
    http<ProjectReport>(`/api/v1/projects/${id(projectId)}/reports${periodQuery(period)}`),
  company: (period?: ReportPeriod) =>
    http<CompanyReport>(`/api/v1/reports/company${periodQuery(period)}`),
  weekHours: () => http<WeekHours>('/api/v1/me/week-hours'),
}
