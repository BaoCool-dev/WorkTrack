import { cn } from '@/shared/lib/cn'
import type { HoursLevel } from '@/shared/lib/hoursLevel'
import { messages } from '@/shared/lib/messages'

import { toneClass } from './hoursTone'

const t = messages.kanban.hoursLevel

const LEVELS: readonly HoursLevel[] = ['ok', 'warn', 'bad']

/**
 * Ký hiệu mức giờ — hình khối khác nhau cho từng mức (vuông/tròn/tam giác) để người mù màu
 * vẫn phân biệt được, không chỉ dựa vào màu (design-system §6).
 */
export function HoursLevelMark({
  level,
  labelled = false,
  showText = false,
}: {
  level: HoursLevel
  labelled?: boolean
  /** Hiện chữ mức cạnh ký hiệu (bảng báo cáo); chữ đã đọc được nên ký hiệu thành trang trí. */
  showText?: boolean
}) {
  const shape =
    level === 'ok' ? (
      <rect x="0.5" y="0.5" width="8" height="8" />
    ) : level === 'warn' ? (
      <circle cx="4.5" cy="4.5" r="4" />
    ) : (
      <polygon points="4.5,0.5 8.5,8.5 0.5,8.5" />
    )
  const named = labelled && !showText
  const mark = (
    <svg
      viewBox="0 0 9 9"
      className={cn('size-2.25 shrink-0 fill-current', toneClass[level])}
      role={named ? 'img' : undefined}
      aria-label={named ? t[level] : undefined}
      aria-hidden={named ? undefined : true}
    >
      {shape}
    </svg>
  )
  if (!showText) return mark
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-ink-muted">
      {mark}
      {t[level]}
    </span>
  )
}

/** Chú giải ba mức trên thanh công cụ Kanban. */
export function HoursLegend() {
  return (
    <div className="flex items-center gap-3 text-sm text-ink-muted" aria-label={t.legend}>
      {LEVELS.map((l) => (
        <span key={l} className="inline-flex items-center gap-1">
          <HoursLevelMark level={l} />
          {t[l]}
        </span>
      ))}
    </div>
  )
}
