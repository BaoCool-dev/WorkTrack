import type {
  AssigneeReport,
  CompanyReport,
  ProjectReport,
  ReportSummary,
  TaskReportRow,
} from './model/types'

export function makeSummary(over: Partial<ReportSummary> = {}): ReportSummary {
  return {
    counts: { todo: 1, inProgress: 1, done: 2, total: 4 },
    storyPoints: { done: 8, total: 13 },
    compliance: { onTime: 1, late: 1, noDue: 0, percent: 50 },
    originalCompliance: { onTime: 0, late: 2, noDue: 0, percent: 0 },
    extensions: 3,
    hours: { estimatedMinutes: 600, actualMinutes: 720, deviationMinutes: 120, level: 'warn' },
    rework: { rejected: 1, reviewed: 3, percent: 33.3 },
    overdue: 1,
    ...over,
  }
}

export function makeTaskRow(over: Partial<TaskReportRow> = {}): TaskReportRow {
  return {
    id: 't-1',
    title: 'Trang đăng nhập',
    assigneeId: 'u-2',
    assigneeName: 'Đỗ Thu Hà',
    statusGroup: 'done',
    storyPoint: 5,
    estimatedMinutes: 300,
    actualMinutes: 360,
    deviationMinutes: 60,
    level: 'ok',
    dueDate: '2026-11-20',
    deadline: 'on_time',
    overdue: false,
    rejected: false,
    ...over,
  }
}

export function makeProjectReport(): ProjectReport {
  const assignees: AssigneeReport[] = [
    { userId: 'u-2', name: 'Đỗ Thu Hà', summary: makeSummary(), creditedStoryPoints: 6.5 },
    { userId: null, name: '', summary: makeSummary({ overdue: 0 }), creditedStoryPoints: 0 },
  ]
  return {
    summary: makeSummary(),
    assignees,
    tasks: [
      makeTaskRow(),
      makeTaskRow({
        id: 't-2',
        title: 'Xuất báo cáo PDF',
        assigneeId: null,
        assigneeName: '',
        statusGroup: 'in_progress',
        deadline: 'open',
        overdue: true,
        rejected: true,
      }),
    ],
  }
}

export function makeCompanyReport(over: Partial<CompanyReport> = {}): CompanyReport {
  return {
    summary: makeSummary(),
    statusCounts: { in_progress: 1 },
    projects: [
      {
        id: 'p-1',
        name: 'Cổng thông tin khách hàng',
        status: 'in_progress',
        managerName: 'Trần Bình',
        endDate: '2027-03-31',
        summary: makeSummary(),
      },
    ],
    ...over,
  }
}
