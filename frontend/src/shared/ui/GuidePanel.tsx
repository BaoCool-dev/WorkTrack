import { Info, MousePointerClick } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'

import { Button } from './Button'

const t = messages.guide

export interface GuidePanelProps {
  id: string
  title: string
  /** Tối đa 3 bước, mỗi bước tối đa 2 câu ngắn. */
  steps: readonly string[]
  /** Câu chốt dưới các bước (tùy chọn). */
  note?: ReactNode
  onDismiss: () => void
  /** Có thì hiện nút phụ "Chỉ trên màn hình" (chỉ màn nào truyền các bước tour). */
  onShowOnScreen?: () => void
  className?: string
}

/** Khối hướng dẫn ngắn (§5 Khối thông tin): nằm trong luồng trang, đẩy nội dung xuống, không đè. */
export function GuidePanel({
  id,
  title,
  steps,
  note,
  onDismiss,
  onShowOnScreen,
  className,
}: GuidePanelProps) {
  return (
    <section
      id={id}
      aria-label={title}
      className={cn(
        'flex items-start gap-3 rounded-md border border-line bg-subtle px-4 py-3',
        className,
      )}
    >
      <Info size={16} strokeWidth={2} aria-hidden className="mt-0.5 shrink-0 text-ink-muted" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm text-ink-muted">
          {steps.slice(0, 3).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {note && <p className="text-sm text-ink-muted">{note}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {onShowOnScreen && (
          <Button
            variant="ghost"
            icon={<MousePointerClick size={16} strokeWidth={2} aria-hidden />}
            onClick={onShowOnScreen}
          >
            {t.showOnScreen}
          </Button>
        )}
        <Button variant="secondary" onClick={onDismiss}>
          {t.dismiss}
        </Button>
      </div>
    </section>
  )
}
