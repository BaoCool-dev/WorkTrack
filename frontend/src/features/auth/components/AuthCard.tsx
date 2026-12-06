import { Sparkles, SquareKanban, Timer, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { messages } from '@/shared/lib/messages'
import { BrandMark } from '@/shared/ui'

const t = messages.auth
const HIGHLIGHT_ICONS: readonly LucideIcon[] = [SquareKanban, Timer, Sparkles]

/**
 * Khung chung cho màn hình đăng nhập / kích hoạt (S01, mục 4.3.11.1): chia đôi màn hình.
 * Nửa trái là khối nhận diện (biểu tượng, tên, dòng định vị) — chỉ để nhận diện, không có thao tác.
 * Nửa phải là biểu mẫu. Màn rất hẹp (< 640px, điện thoại) khối nhận diện thu gọn và nằm trên biểu mẫu.
 *
 * Ngoại lệ có chủ đích so với design system (chỉ ở màn này): nền chuyển màu, bo góc lớn và đổ bóng
 * nhẹ cho thẻ biểu mẫu — đây là màn "mặt tiền", cần mềm mại hơn các màn làm việc dày thông tin.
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
    <div className="flex min-h-screen flex-col bg-page sm:flex-row">
      <aside
        aria-label={messages.appName}
        className="relative isolate flex flex-col justify-between gap-6 overflow-hidden bg-brand-navy px-6 py-8 text-white sm:w-[42%] sm:max-w-160 sm:px-10 sm:py-10 lg:w-[44%] lg:px-14"
      >
        {/* Ánh sáng mềm lấy màu xanh và cam của biểu tượng; chỉ trang trí. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_15%_10%,rgba(79,104,196,0.45),transparent_70%),radial-gradient(45%_40%_at_90%_95%,rgba(255,138,61,0.22),transparent_70%)]"
        />
        <BrandMark
          tone="dark"
          className="pointer-events-none absolute -right-24 -bottom-16 -z-10 hidden h-[420px] -rotate-12 opacity-[0.07] sm:block"
        />

        <div className="flex items-center gap-2.5">
          <BrandMark tone="dark" className="h-8" />
          <span className="text-base font-semibold tracking-wide">{messages.appName}</span>
        </div>

        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            {/* Ngoại lệ duy nhất của thang 3 cỡ chữ: chữ thương hiệu, không phải nội dung. */}
            <p className="text-[34px] leading-tight font-semibold">
              {t.brandHeadline}
              <br />
              <span className="text-brand-orange">{t.brandHeadlineAccent}</span>
            </p>
            <p className="max-w-sm text-base text-brand-sky">{t.brandTagline}</p>
          </div>
          <ul className="hidden flex-col gap-3 sm:flex">
            {t.brandHighlights.map((h, i) => {
              const Icon = HIGHLIGHT_ICONS[i] ?? Sparkles
              return (
                <li
                  key={h.title}
                  className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-sm"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-orange">
                    <Icon size={18} strokeWidth={2} aria-hidden />
                  </span>
                  <span className="flex flex-col">
                    <span className="text-base font-semibold text-white">{h.title}</span>
                    <span className="text-sm text-brand-mist">{h.text}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>

        <p className="hidden text-sm text-brand-mist/70 sm:block">
          © {new Date().getFullYear()} {messages.appName}
        </p>
      </aside>

      <main className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="flex w-full max-w-100 flex-col gap-6 rounded-2xl bg-surface p-8 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-12px_rgba(15,23,42,0.18)]">
          <header className="flex flex-col gap-1">
            {eyebrow && <p className="text-sm font-semibold text-accent">{eyebrow}</p>}
            <h1 className="text-lg font-semibold text-ink">{title}</h1>
            <p className="text-sm text-ink-muted">{subtitle}</p>
          </header>
          {children}
        </div>
      </main>
    </div>
  )
}
