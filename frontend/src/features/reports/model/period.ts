import { useState } from 'react'
import { ApiError } from '@/shared/api/http'
import type { ReportPeriod } from './types'

/** Mã lỗi server trả khi from > to (GV5, report_handler.go). */
export const PERIOD_INVALID = 'PERIOD_INVALID'

/**
 * Giữ khoảng ngày đang chọn. `valid=false` khi cả hai đầu đã chọn mà from > to: màn báo cáo
 * tắt query (khỏi gửi request chắc chắn bị 400) và hiện lỗi dưới ô "Đến ngày".
 * Chuỗi YYYY-MM-DD so sánh theo thứ tự chữ là đúng thứ tự ngày.
 */
export function usePeriod() {
  const [period, setPeriod] = useState<ReportPeriod>({ from: '', to: '' })
  const valid = period.from === '' || period.to === '' || period.from <= period.to
  return { period, setPeriod, valid }
}

export function isPeriodInvalid(err: unknown): boolean {
  return err instanceof ApiError && err.code === PERIOD_INVALID
}
