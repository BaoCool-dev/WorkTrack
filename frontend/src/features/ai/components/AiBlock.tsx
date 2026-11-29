import { LoaderCircle, Sparkles } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/shared/lib/cn'
import { formatHoursValue } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Skeleton } from '@/shared/ui'

const t = messages.ai

type Variant = 'primary' | 'secondary' | 'ghost'

const variantClass: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:bg-accent-hover',
  secondary: 'border border-line-strong bg-surface text-ink hover:bg-subtle',
  ghost: 'text-ink-muted hover:bg-subtle hover:text-ink',
}

/** Nút nhỏ trong khối gợi ý AI (§6): 12/600, bo 4. Tách khỏi Button vì cn không gộp class Tailwind. */
export function AiButton({
  variant = 'secondary',
  className,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-sm font-semibold',
        'focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
        'disabled:cursor-not-allowed disabled:opacity-60',
        variantClass[variant],
        className,
      )}
      {...rest}
    />
  )
}

/** Nhãn "Gợi ý" — mọi nội dung do AI tạo đều mang nhãn này để không lẫn với dữ liệu thật. */
export function AiChip() {
  return (
    <span className="inline-flex items-center gap-1 rounded-sm bg-ai-chip-bg px-1.5 py-0.5 text-sm font-semibold text-ai-fg">
      <Sparkles size={12} strokeWidth={2} aria-hidden />
      {t.chip}
    </span>
  )
}

/** Khung nền ai-bg (be nhạt) của bản xem trước AI (§6). */
export function AiSuggestionBlock({
  children,
  label,
  className,
}: {
  children: ReactNode
  label: string
  className?: string
}) {
  return (
    <section
      aria-label={label}
      className={cn(
        'flex flex-col gap-3 rounded-md border border-ai-border bg-ai-bg p-3',
        className,
      )}
    >
      {children}
    </section>
  )
}

/** Trạng thái chờ AI: spinner + 3 dòng giữ chỗ + nút Dừng (người dùng không bị khóa chờ). */
export function AiLoading({ text, onStop }: { text: string; onStop: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-md border border-accent-border bg-surface p-3"
    >
      <div className="flex items-center gap-2">
        <LoaderCircle size={16} strokeWidth={2} aria-hidden className="animate-spin text-accent" />
        <span className="text-base font-semibold text-accent-hover">{text}</span>
        <AiButton variant="ghost" className="ml-auto" onClick={onStop}>
          {t.stop}
        </AiButton>
      </div>
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
      <p className="text-sm text-ink-muted">{t.keepWorking}</p>
    </div>
  )
}

/** "Phản hồi trong 1,2 giây" — thời gian chờ thật để người dùng biết AI chậm hay nhanh. */
export function AiElapsed({ ms }: { ms: number }) {
  return <p className="num text-sm text-ink-muted">{t.elapsed(formatHoursValue(ms / 1000))}</p>
}
