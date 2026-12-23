import { CircleHelp, Info } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'

import { Button } from './Button'

const t = messages.guide

export interface GuideButtonProps {
  open: boolean
  panelId: string
  onToggle: () => void
  className?: string
}

/** Nút "Hướng dẫn" trên thanh công cụ để mở lại panel. */
export function GuideButton({ open, panelId, onToggle, className }: GuideButtonProps) {
  return (
    <Button
      variant="ghost"
      icon={<CircleHelp size={16} strokeWidth={2} aria-hidden />}
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
      className={className}
    >
      {t.open}
    </Button>
  )
}

export interface GuidePanelProps {
  id: string
  title: string
  /** Tối đa 3 bước, mỗi bước tối đa 2 câu ngắn. */
  steps: readonly string[]
  /** Câu chốt dưới các bước (tùy chọn). */
  note?: ReactNode
  onDismiss: () => void
  className?: string
}

/** Khối hướng dẫn ngắn (§5 Khối thông tin): nằm trong luồng trang, đẩy nội dung xuống, không đè. */
export function GuidePanel({ id, title, steps, note, onDismiss, className }: GuidePanelProps) {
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
      <Button variant="secondary" onClick={onDismiss} className="shrink-0">
        {t.dismiss}
      </Button>
    </section>
  )
}
