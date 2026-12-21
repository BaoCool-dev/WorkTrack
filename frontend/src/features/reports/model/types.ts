import type { ProjectStatus, StatusGroup } from '@/features/projects'
import type { HoursLevel } from '@/shared/lib/hoursLevel'

export type { HoursLevel }

/** Khớp domain.DeadlineState: on_time / late / no_due (Done) — open (chưa Done). */
export type DeadlineState = 'on_time' | 'late' | 'no_due' | 'open'

/**
 * Tổng hợp chỉ trên công việc GỐC (R08). Phần trăm là 0–100, làm tròn 1 chữ số;
 * null khi mẫu số bằng 0 — UI hiện "—" thay vì 0% gây hiểu nhầm.
 */
export interface Compliance {
  onTime: number
  late: number
  noDue: number
  percent: number | null
}

export interface ReportSummary {
  counts: { todo: number; inProgress: number; done: number; total: number }
  storyPoints: { done: number; total: number }
  compliance: Compliance
  /** GV8: đúng hạn so với hạn gốc (trước mọi lần gia hạn). */
  originalCompliance: Compliance
  /** GV8: tổng số lần gia hạn của các việc gốc. */
  extensions: number
  hours: {
    estimatedMinutes: number
    actualMinutes: number
    deviationMinutes: number
    level: HoursLevel
  }
  rework: { rejected: number; reviewed: number; percent: number | null }
  overdue: number
}

export interface AssigneeReport {
  /** null = nhóm "Chưa giao". */
  userId: string | null
  name: string
  summary: ReportSummary
  /** GV7: SP của việc gốc đã Done chia theo tỷ lệ phút người này log (1 chữ số thập phân). */
  creditedStoryPoints: number
}

/** GV5: khoảng ngày lọc báo cáo, YYYY-MM-DD; chuỗi rỗng = không lọc đầu đó. */
export interface ReportPeriod {
  from: string
  to: string
  /** CF-13: chỉ báo cáo dự án. Có giá trị thì không gửi from/to (server trả 400 nếu gửi cả hai). */
  sprintId?: string
}

export interface TaskReportRow {
  id: string
  title: string
  assigneeId: string | null
  assigneeName: string
  statusGroup: StatusGroup
  storyPoint: number | null
  estimatedMinutes: number | null
  /** Đã cộng giờ của việc con lên cha (R07). */
  actualMinutes: number
  deviationMinutes: number
  level: HoursLevel
  dueDate: string | null
  deadline: DeadlineState
  overdue: boolean
  rejected: boolean
}

export interface ProjectReport {
  summary: ReportSummary
  assignees: AssigneeReport[]
  tasks: TaskReportRow[]
}

export interface CompanyProjectRow {
  id: string
  name: string
  status: ProjectStatus
  managerName: string
  endDate: string | null
  summary: ReportSummary
}

export interface CompanyReport {
  summary: ReportSummary
  statusCounts: Partial<Record<ProjectStatus, number>>
  projects: CompanyProjectRow[]
}

export interface WeekHours {
  from: string
  to: string
  loggedMinutes: number
  targetMinutes: number
}
