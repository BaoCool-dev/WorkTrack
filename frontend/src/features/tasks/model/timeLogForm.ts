import { formatDate, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { TIME_LOG_MINUTES_MAX, TIME_LOG_NOTE_MAX } from './types'

const t = messages.tasks.timeLog

/** Ngày hôm nay theo giờ máy người dùng, dạng giá trị ô date "YYYY-MM-DD" (không phải để hiển thị). */
export function todayValue(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${String(now.getFullYear())}-${m}-${d}`
}

// en-CA định dạng ngày đúng kiểu "YYYY-MM-DD" — chỉ dùng làm giá trị ô date, không hiển thị.
const vnDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/**
 * Ngày tạo công việc theo giờ Việt Nam, dạng "YYYY-MM-DD".
 * Vì sao giờ VN: server so ngày làm với ngày tạo theo Asia/Ho_Chi_Minh (domain.ResolveWorkDate);
 * lấy theo giờ máy có thể lệch một ngày và chặn sai.
 */
export function createdDayValue(createdAt: string): string {
  const d = new Date(createdAt)
  return Number.isNaN(d.getTime()) ? '' : vnDayFormat.format(d)
}

export type HoursResult = { minutes: number } | { error: string }

/**
 * Đổi chuỗi số giờ người dùng gõ ("1,5" hoặc "1.5") thành phút nguyên.
 * Vì sao làm tròn tới phút: backend lưu phút (1..1440), so sánh và cộng dồn đều theo phút.
 */
export function parseHours(raw: string): HoursResult {
  const value = raw.trim().replace(',', '.')
  if (value === '') return { error: t.hoursInvalid }
  if (!/^-?\d+(\.\d+)?$/.test(value)) return { error: t.hoursInvalid }
  const minutes = Math.round(Number(value) * 60)
  // design-system §7: 0 hoặc âm → "Không được log số giờ âm."
  if (minutes <= 0) return { error: t.negative }
  if (minutes > TIME_LOG_MINUTES_MAX) return { error: t.tooMany }
  return { minutes }
}

export interface TimeLogFormErrors {
  hours?: string
  note?: string
  workDate?: string
}

export function validateTimeLog(
  hours: string,
  note: string,
  workDate: string,
  today: string = todayValue(),
  /** Ngày tạo công việc đích ("YYYY-MM-DD"); rỗng = không kiểm (server vẫn kiểm). */
  minDate = '',
): { errors: TimeLogFormErrors; minutes?: number } {
  const errors: TimeLogFormErrors = {}
  const parsed = parseHours(hours)
  if ('error' in parsed) errors.hours = parsed.error
  const trimmed = note.trim()
  if (trimmed === '') errors.note = t.noteRequired
  // Đếm theo ký tự Unicode như backend (utf8.RuneCountInString).
  else if (Array.from(trimmed).length > TIME_LOG_NOTE_MAX)
    errors.note = t.noteTooLong(formatNumber(TIME_LOG_NOTE_MAX))
  if (workDate === '') errors.workDate = t.dateRequired
  // So chuỗi YYYY-MM-DD đúng thứ tự từ điển = thứ tự ngày.
  else if (workDate > today) errors.workDate = t.dateFuture
  else if (minDate !== '' && workDate < minDate)
    errors.workDate = t.dateBeforeCreated(formatDate(minDate) ?? minDate)
  return { errors, minutes: 'minutes' in parsed ? parsed.minutes : undefined }
}
