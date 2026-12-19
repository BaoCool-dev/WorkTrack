import { Sparkles, SquareKanban, Timer, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { messages } from '@/shared/lib/messages'
import { BrandMark } from '@/shared/ui'

const t = messages.auth
const HIGHLIGHT_ICONS: readonly LucideIcon[] = [SquareKanban, Timer, Sparkles]

/**
 * Khung chung cho màn hình đăng nhập / kích hoạt (S01, mục 4.3.11.1).
 * Một khối duy nhất nằm giữa trang, chia đôi bên trong: trái là khối nhận diện (chỉ để nhận diện,
 * không có thao tác), phải là biểu mẫu. Màn hẹp (< 768px) khối nhận diện nằm trên biểu mẫu.
 * Tuân design-system §3: màu phẳng theo token, không gradient/kính mờ, bo 6, không đổ bóng.
 */
export function AuthCard({
  title,
  subtitle,
  eyebrow,
  children,
}: {
  title: string
  subtitle: string
  /** Dòng nhỏ phía trên tiêu đề, vd. "Chào mừng trở lại" ở màn đăng nhập. */
  eyebrow?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-page p-4 sm:p-8">
      <div className="flex w-full max-w-240 flex-col overflow-hidden rounded-md border border-line bg-surface md:min-h-150 md:flex-row">
        <aside
          aria-label={messages.appName}
          className="relative isolate flex flex-col justify-between gap-6 overflow-hidden bg-brand-navy px-7 py-7 text-white md:w-[46%] md:px-10 md:py-10"
        >
          <BrandMark
            tone="dark"
            className="pointer-events-none absolute -right-20 -bottom-14 -z-10 hidden h-80 -rotate-12 opacity-[0.07] md:block"
          />

          <div className="flex items-center gap-2.5">
            <BrandMark tone="dark" className="h-8" />
            <span className="font-brand text-base font-semibold tracking-tight">
              {messages.appName}
            </span>
          </div>

          <div className="flex flex-col gap-7">
            <div className="flex flex-col gap-2">
              <p className="text-lg leading-snug font-semibold">
                {t.brandHeadline}
                <br />
                <span className="text-brand-orange">{t.brandHeadlineAccent}</span>
              </p>
              <p className="max-w-xs text-base text-brand-sky">{t.brandTagline}</p>
            </div>
            <ul className="hidden flex-col gap-4 md:flex">
              {t.brandHighlights.map((h, i) => {
                const Icon = HIGHLIGHT_ICONS[i] ?? Sparkles
                return (
                  <li key={h.title} className="flex items-start gap-3">
                    <Icon
                      size={18}
                      strokeWidth={2}
                      aria-hidden
                      className="mt-0.5 shrink-0 text-brand-orange"
                    />
                    <span className="flex flex-col">
                      <span className="text-base font-semibold text-white">{h.title}</span>
                      <span className="text-sm text-brand-mist">{h.text}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>

          <p className="hidden text-sm text-brand-mist md:block">
            © {new Date().getFullYear()} {messages.appName}
          </p>
        </aside>

        <main className="flex flex-1 items-center justify-center px-7 py-9 md:px-14">
          <div className="flex w-full max-w-90 flex-col gap-6">
            <header className="flex flex-col gap-1">
              {eyebrow && <p className="text-sm font-semibold text-accent">{eyebrow}</p>}
              <h1 className="text-lg font-bold text-ink">{title}</h1>
              <p className="text-sm text-ink-muted">{subtitle}</p>
            </header>
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
