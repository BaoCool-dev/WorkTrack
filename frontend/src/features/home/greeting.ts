import type { Role } from '@/features/auth'
import { messages } from '@/shared/lib/messages'

const t = messages.home
const VN_TZ = 'Asia/Ho_Chi_Minh'

/** Ngày theo giờ Việt Nam: người dùng ở múi khác vẫn thấy cùng một "hôm nay" với cả công ty. */
function vnDateParts(now: Date): { year: number; month: number; day: number; weekday: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: VN_TZ,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).formatToParts(now)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? ''
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: get('weekday'),
  }
}

/** Câu nhắc theo thứ trong tuần (giờ Việt Nam). */
export function weekdayMessage(now: Date): string {
  switch (vnDateParts(now).weekday) {
    case 'Mon':
      return t.weekday.monday
    case 'Fri':
      return t.weekday.friday
    case 'Sat':
    case 'Sun':
      return t.weekday.weekend
    default:
      return t.weekday.midweek
  }
}

/**
 * Chọn mẹo theo ngày trong năm (giờ Việt Nam): cả ngày giữ một mẹo, sang ngày mới đổi mẹo.
 * Không dùng ngẫu nhiên để tải lại trang không làm mẹo nhảy lung tung.
 */
export function tipOfDay(role: Role, now: Date): string {
  const list = t.tips[role]
  const { year, month, day } = vnDateParts(now)
  const dayOfYear = Math.floor((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86_400_000)
  return list[dayOfYear % list.length] ?? list[0]
}
