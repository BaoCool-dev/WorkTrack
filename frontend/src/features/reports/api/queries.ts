import { useQuery } from '@tanstack/react-query'
import { reportsApi } from './reportsApi'

export const reportKeys = {
  all: ['reports'] as const,
  project: (id: string) => [...reportKeys.all, 'project', id] as const,
  company: () => [...reportKeys.all, 'company'] as const,
  weekHours: () => [...reportKeys.all, 'week-hours'] as const,
}

export function useProjectReport(projectId: string) {
  return useQuery({
    queryKey: reportKeys.project(projectId),
    queryFn: () => reportsApi.project(projectId),
    enabled: projectId !== '',
    // 403/404 là câu trả lời cuối cùng của server về quyền — thử lại không đổi được kết quả.
    retry: false,
  })
}

export function useCompanyReport() {
  return useQuery({ queryKey: reportKeys.company(), queryFn: reportsApi.company, retry: false })
}

export function useWeekHours() {
  return useQuery({ queryKey: reportKeys.weekHours(), queryFn: reportsApi.weekHours })
}
