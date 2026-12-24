import { useQuery } from '@tanstack/react-query'
import { REPORTS_QUERY_KEY } from '@/shared/api/queryKeys'
import type { ReportPeriod } from '../model/types'
import { reportsApi } from './reportsApi'

const NO_PERIOD: ReportPeriod = { from: '', to: '' }

// Khoảng ngày nằm SAU id trong key: invalidate theo reportKeys.project(id) vẫn trúng mọi khoảng.
export const reportKeys = {
  all: REPORTS_QUERY_KEY,
  project: (id: string) => [...reportKeys.all, 'project', id] as const,
  projectPeriod: (id: string, p: ReportPeriod) => [...reportKeys.project(id), p] as const,
  company: () => [...reportKeys.all, 'company'] as const,
  companyPeriod: (p: ReportPeriod) => [...reportKeys.company(), p] as const,
  weekHours: () => [...reportKeys.all, 'week-hours'] as const,
}

/** `enabled=false` khi khoảng ngày sai ở phía giao diện — khỏi gửi request chắc chắn bị 400. */
export function useProjectReport(projectId: string, period = NO_PERIOD, enabled = true) {
  return useQuery({
    queryKey: reportKeys.projectPeriod(projectId, period),
    queryFn: () => reportsApi.project(projectId, period),
    enabled: enabled && projectId !== '',
    // 403/404 là câu trả lời cuối cùng của server về quyền — thử lại không đổi được kết quả.
    retry: false,
  })
}

export function useCompanyReport(period = NO_PERIOD, enabled = true) {
  return useQuery({
    queryKey: reportKeys.companyPeriod(period),
    queryFn: () => reportsApi.company(period),
    enabled,
    retry: false,
  })
}

export function useWeekHours() {
  return useQuery({ queryKey: reportKeys.weekHours(), queryFn: reportsApi.weekHours })
}
