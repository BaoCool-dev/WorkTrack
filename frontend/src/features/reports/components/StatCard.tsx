import type { ReactNode } from 'react'

/** design-system §5 Thẻ số liệu: nền trắng, viền, bo 6, padding 16; tiêu đề 12, số 20/600, ghi chú 12. */
export function StatCard({
  title,
  value,
  note,
  children,
  tour,
}: {
  title: string
  value: ReactNode
  note?: ReactNode
  children?: ReactNode
  /** Giá trị data-tour cho "Chỉ trên màn hình". */
  tour?: string
}) {
  return (
    <section
      data-tour={tour}
      className="flex flex-col gap-1 rounded-md border border-line bg-surface p-4"
    >
      <h3 className="text-sm text-ink-faint">{title}</h3>
      <p className="num text-xl font-semibold text-ink">{value}</p>
      {note !== undefined && <p className="text-sm text-ink-muted">{note}</p>}
      {children}
    </section>
  )
}

/** Thanh tiến độ 6px nền line, bo tròn — phần trăm 0–100. */
export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, percent))
  return (
    <div
      role="img"
      aria-label={label}
      className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-line"
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${String(clamped)}%` }} />
    </div>
  )
}
