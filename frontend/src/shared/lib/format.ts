import { messages } from './messages'

const numberFormat = new Intl.NumberFormat('vi-VN')

/** 5480 → "5.480" */
export function formatNumber(n: number): string {
  return numberFormat.format(n)
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
})
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Ngày lịch "2026-12-01" → "01/12/2026"; null/sai định dạng → null. Tính theo UTC để không lệch múi giờ. */
export function formatDate(day: string | null): string | null {
  const m = day ? DAY_RE.exec(day) : null
  if (!m) return null
  return dateFormat.format(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))))
}

/**
 * Khoảng ngày lịch theo design-system §2: cùng năm → "03/11 – 16/11/2026", khác năm → "28/12/2026 – 10/01/2027".
 * Một đầu sai định dạng → null.
 */
export function formatDateRange(from: string, to: string): string | null {
  const a = formatDate(from)
  const b = formatDate(to)
  if (a === null || b === null) return null
  return from.slice(0, 4) === to.slice(0, 4) ? `${a.slice(0, 5)} – ${b}` : `${a} – ${b}`
}

const localDateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})

/** Mốc thời gian ISO → ngày theo giờ máy người dùng, "dd/mm/yyyy". */
export function formatTimestampDate(iso: string): string {
  return localDateFormat.format(new Date(iso))
}

const hoursFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

/** Số giờ → "16h", "14,5h" (tối đa 1 chữ số thập phân). */
export function formatHours(h: number): string {
  return `${formatHoursValue(h)}h`
}

/** Số giờ không kèm đơn vị: 14.5 → "14,5" (dùng cho dạng "14,5/16h"). */
export function formatHoursValue(h: number): string {
  return hoursFormat.format(h)
}

/** Phút → giờ hiển thị: 960 → "16h", 870 → "14,5h". */
export function formatMinutesAsHours(minutes: number): string {
  return formatHours(minutes / 60)
}

const DAY_MS = 86_400_000

/**
 * Số ngày quá hạn của hạn "YYYY-MM-DD" so với hôm nay (theo lịch máy người dùng).
 * Hạn là ngày cuối cùng còn làm được → đúng ngày hạn chưa quá hạn; trả 0 khi chưa quá hạn hoặc không có hạn.
 */
export function overdueDays(day: string | null, now: Date = new Date()): number {
  const m = day ? DAY_RE.exec(day) : null
  if (!m) return 0
  const due = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(0, Math.round((today - due) / DAY_MS))
}

/**
 * Tên gọi ngắn cho chỗ hẹp (đáy sidebar): tên lót + tên = 2 từ cuối của họ tên.
 * "Nguyễn Thị Hạnh" → "Thị Hạnh"; tên 1–2 từ giữ nguyên. Khoảng trắng thừa được gộp.
 */
export function shortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean)
  return words.slice(-2).join(' ')
}

const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh'
const vnDateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: VN_TIME_ZONE,
})
const vnTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: VN_TIME_ZONE,
})

/** Mốc thời gian ISO → "24/12/2026 14:05" theo giờ Việt Nam, bất kể múi giờ của máy. */
export function formatTimestampFull(iso: string): string {
  const d = new Date(iso)
  return `${vnDateFormat.format(d)} ${vnTimeFormat.format(d)}`
}

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000

/**
 * Thời gian tương đối cho danh sách thông báo: "vừa xong", "5 phút trước", "3 giờ trước",
 * "2 ngày trước"; từ 7 ngày trở lên ghi ngày theo giờ Việt Nam. Mốc ở tương lai (đồng hồ máy chạy
 * chậm hơn server) coi như vừa xong.
 */
export function formatRelativeTime(iso: string, now: Date): string {
  const t = messages.relativeTime
  const diff = now.getTime() - new Date(iso).getTime()
  if (diff < MINUTE_MS) return t.now
  if (diff < HOUR_MS) return t.minutes(formatNumber(Math.floor(diff / MINUTE_MS)))
  if (diff < DAY_MS) return t.hours(formatNumber(Math.floor(diff / HOUR_MS)))
  if (diff < 7 * DAY_MS) return t.days(formatNumber(Math.floor(diff / DAY_MS)))
  return vnDateFormat.format(new Date(iso))
}
