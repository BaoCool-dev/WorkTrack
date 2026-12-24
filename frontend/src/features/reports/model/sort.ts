import type { AssigneeReport, CompanyProjectRow } from './types'

/** Tỷ lệ đúng hạn tăng dần (dự án đáng lo lên đầu); chưa có số liệu (null) xuống cuối. */
export function compareOnTime(a: number | null, b: number | null): number {
  if (a === null) return b === null ? 0 : 1
  if (b === null) return -1
  return a - b
}

/** Dự án đã hủy xuống cuối vì không còn gì để xử lý (L9); còn lại theo tỷ lệ đúng hạn tăng dần. */
export function compareProjects(
  a: CompanyProjectRow | undefined,
  b: CompanyProjectRow | undefined,
): number {
  const cancelled = Number(a?.status === 'cancelled') - Number(b?.status === 'cancelled')
  return (
    cancelled ||
    compareOnTime(a?.summary.compliance.percent ?? null, b?.summary.compliance.percent ?? null)
  )
}

/** Lệch giờ lớn nhất (cả vượt lẫn thiếu) lên đầu để Manager thấy ngay người cần xem lại. */
export function byDeviation(assignees: AssigneeReport[]): AssigneeReport[] {
  return [...assignees].sort(
    (a, b) =>
      Math.abs(b.summary.hours.deviationMinutes) - Math.abs(a.summary.hours.deviationMinutes),
  )
}
