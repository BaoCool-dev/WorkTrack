import { Sparkles, SquareKanban, Timer, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { messages } from '@/shared/lib/messages'
import { BrandMark } from '@/shared/ui'

const t = messages.auth
const HIGHLIGHT_ICONS: readonly LucideIcon[] = [SquareKanban, Timer, Sparkles]

/**
 * Khung chung cho màn hình đăng nhập / kích hoạt (S01, mục 4.3.11.1).
 * Một khối duy nhất nằm giữa trang, chia đôi bên trong: trái là khối nhận diện (chỉ để nhận diện,
 * không có thao tác), phải là biểu mẫu — hai nửa liền một thẻ nên đọc như một bố cục thống nhất.
 * Màn hẹp (< 768px) khối nhận diện thu gọn, nằm trên biểu mẫu trong cùng thẻ.
 *
 * Ngoại lệ có chủ đích so với design system (chỉ ở màn này): nền chuyển màu, bo góc lớn, đổ bóng.
 * Đây là màn "mặt tiền", cần mềm hơn các màn làm việc dày thông tin.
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
    <div className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-page p-4 sm:p-8">
      {/* Nền trang: hai vầng sáng rất nhạt cùng tông với khối nhận diện, nối hai nửa với nhau. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_60%_at_0%_0%,rgba(79,104,196,0.16),transparent_70%),radial-gradient(40%_50%_at_100%_100%,rgba(255,138,61,0.12),transparent_70%)]"
      />

      <div className="flex w-full max-w-240 flex-col overflow-hidden rounded-3xl bg-surface shadow-[0_2px_4px_rgba(15,23,42,0.04),0_24px_60px_-20px_rgba(27,36,64,0.35)] md:min-h-150 md:flex-row">
        <aside
          aria-label={messages.appName}
          className="relative isolate flex flex-col justify-between gap-6 overflow-hidden bg-brand-navy px-7 py-7 text-white md:w-[46%] md:px-10 md:py-10"
        >
          {/* Ánh sáng mềm lấy màu xanh và cam của biểu tượng; chỉ trang trí. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_55%_at_10%_0%,rgba(79,104,196,0.55),transparent_70%),radial-gradient(55%_45%_at_100%_100%,rgba(255,138,61,0.25),transparent_70%)]"
          />
          <BrandMark
            tone="dark"
            className="pointer-events-none absolute -right-20 -bottom-14 -z-10 hidden h-80 -rotate-12 opacity-[0.07] md:block"
          />

          <div className="flex items-center gap-2.5">
            <BrandMark tone="dark" className="h-8" />
            <span className="text-base font-semibold tracking-wide">{messages.appName}</span>
          </div>

          <div className="flex flex-col gap-7">
            <div className="flex flex-col gap-3">
              {/* Ngoại lệ duy nhất của thang 3 cỡ chữ: chữ thương hiệu, không phải nội dung. */}
              <p className="text-[28px] leading-tight font-semibold md:text-[32px]">
                {t.brandHeadline}
                <br />
                <span className="text-brand-orange">{t.brandHeadlineAccent}</span>
              </p>
              <p className="max-w-xs text-base text-brand-sky">{t.brandTagline}</p>
            </div>
            <ul className="hidden flex-col gap-2.5 md:flex">
              {t.brandHighlights.map((h, i) => {
                const Icon = HIGHLIGHT_ICONS[i] ?? Sparkles
                return (
                  <li
                    key={h.title}
                    className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-orange">
                      <Icon size={16} strokeWidth={2} aria-hidden />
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

          <p className="hidden text-sm text-brand-mist/70 md:block">
            © {new Date().getFullYear()} {messages.appName}
          </p>
        </aside>

        <main className="flex flex-1 items-center justify-center px-7 py-9 md:px-14">
          <div className="flex w-full max-w-90 flex-col gap-6">
            <header className="flex flex-col gap-1">
              {eyebrow && <p className="text-sm font-semibold text-accent">{eyebrow}</p>}
              <h1 className="text-lg font-semibold text-ink">{title}</h1>
              <p className="text-sm text-ink-muted">{subtitle}</p>
            </header>
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
