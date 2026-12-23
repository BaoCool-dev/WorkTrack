import { CircleHelp } from 'lucide-react'
import type { RefObject } from 'react'

import { cn } from '@/shared/lib/cn'
import { messages } from '@/shared/lib/messages'

import { IconButton } from './IconButton'

const t = messages.guide

export interface GuideButtonProps {
  open: boolean
  panelId: string
  onToggle: () => void
  /** Để màn trả focus về nút này sau khi tour "Chỉ trên màn hình" đóng. */
  ref?: RefObject<HTMLButtonElement | null>
  className?: string
}

/**
 * Nút "?" mở/đóng hướng dẫn của màn. Dùng IconButton 32px (design-system §10) với icon dấu hỏi
 * trong vòng tròn — nút không bo tròn hẳn vì §1 giới hạn bo góc 6px.
 */
export function GuideButton({ open, panelId, onToggle, ref, className }: GuideButtonProps) {
  return (
    <span className={cn('inline-flex', className)}>
      <IconButton
        ref={ref}
        icon={CircleHelp}
        label={t.open}
        tooltip={t.open}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      />
    </span>
  )
}
