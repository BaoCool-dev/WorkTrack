import { http } from '@/shared/api/http'
import type { CompanyReport, ProjectReport, WeekHours } from '../model/types'

const id = encodeURIComponent

// CF-10, CF-11: chỉ có GET — Dashboard công ty là chế độ chỉ xem, không có lời gọi ghi.
export const reportsApi = {
  project: (projectId: string) => http<ProjectReport>(`/api/v1/projects/${id(projectId)}/reports`),
  company: () => http<CompanyReport>('/api/v1/reports/company'),
  weekHours: () => http<WeekHours>('/api/v1/me/week-hours'),
}
