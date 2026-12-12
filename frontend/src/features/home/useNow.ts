import { useEffect, useState } from 'react'

/** Thời điểm hiện tại, tự cập nhật mỗi `everyMs` (mặc định 30 giây) — đủ cho đồng hồ phút. */
export function useNow(everyMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date())
    }, everyMs)
    return () => {
      clearInterval(id)
    }
  }, [everyMs])
  return now
}

export function dayPart(d: Date): 'morning' | 'afternoon' | 'evening' {
  const h = d.getHours()
  if (h < 11) return 'morning'
  if (h < 18) return 'afternoon'
  return 'evening'
}

const dateFmt = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
const timeFmt = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' })

/** "Thứ Hai, 07/12/2026" và "21:30". */
export function formatToday(d: Date): { date: string; time: string } {
  const date = dateFmt.format(d)
  return { date: date.charAt(0).toUpperCase() + date.slice(1), time: timeFmt.format(d) }
}

/** Ngày "YYYY-MM-DD" đã qua so với hôm nay (theo giờ máy người dùng). */
export function isPastDay(day: string | null, now: Date): boolean {
  if (!day) return false
  const today = `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return day < today
}
