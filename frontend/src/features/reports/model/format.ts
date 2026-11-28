import { formatMinutesAsHours, formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'

const t = messages.reports

/** Phần trăm từ server (0–100, 1 chữ số) → "87,5%"; null → "—". */
export function formatPercent(p: number | null): string {
  return p === null ? t.noValue : `${formatNumber(p)}%`
}

/** Độ lệch có dấu: +120 → "+2h", −90 → "−1,5h", 0 → "0h". */
export function formatDeviation(minutes: number): string {
  if (minutes === 0) return formatMinutesAsHours(0)
  const sign = minutes > 0 ? '+' : '−'
  return `${sign}${formatMinutesAsHours(Math.abs(minutes))}`
}

export function formatOptionalMinutes(minutes: number | null): string {
  return minutes === null ? t.noValue : formatMinutesAsHours(minutes)
}

/** Server trả tên rỗng cho nhóm "Chưa giao" (userId null). */
export function personName(userId: string | null, name: string): string {
  return userId === null || name === '' ? t.unassigned : name
}
