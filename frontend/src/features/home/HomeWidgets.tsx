import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from '@/shared/lib/cn'
import { Skeleton } from '@/shared/ui'

/** Ô số liệu: nhãn nhỏ, số lớn, dòng phụ. Bấm được nếu có `to`. */
export function StatTile({
  label,
  value,
  note,
  icon: Icon,
  tone = 'default',
  to,
  loading = false,
}: {
  label: string
  value: ReactNode
  note?: ReactNode
  icon: LucideIcon
  tone?: 'default' | 'accent' | 'bad' | 'ok'
  to?: string
  loading?: boolean
}) {
  const body = (
    <div className="flex items-start gap-3">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-md',
          tone === 'accent' && 'bg-accent-subtle text-accent-hover',
          tone === 'bad' && 'bg-bad-bg text-bad',
          tone === 'ok' && 'bg-ok-bg text-ok',
          tone === 'default' && 'bg-subtle text-ink-muted',
        )}
      >
        <Icon size={18} strokeWidth={2} aria-hidden />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm text-ink-muted">{label}</span>
        {loading ? (
          <Skeleton className="h-6 w-12" />
        ) : (
          <span className="num text-lg leading-tight font-semibold text-ink">{value}</span>
        )}
        {note && <span className="truncate text-sm text-ink-faint">{note}</span>}
      </div>
    </div>
  )
  const box = 'rounded-md border border-line bg-surface p-4'
  return to ? (
    <Link
      to={to}
      className={cn(
        box,
        'hover:border-accent-border hover:bg-accent-subtle/40 focus-visible:outline-2 focus-visible:outline-accent',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  )
}

/** Khung một khối trên trang: tiêu đề + liên kết "xem tất cả" + nội dung. */
export function Panel({
  title,
  action,
  children,
}: {
  title: string
  action?: { label: string; to: string }
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-line bg-surface p-4">
      <header className="flex items-center gap-2">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {action && (
          <Link
            to={action.to}
            className="ml-auto text-sm font-semibold text-accent hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-accent"
          >
            {action.label}
          </Link>
        )}
      </header>
      {children}
    </section>
  )
}
