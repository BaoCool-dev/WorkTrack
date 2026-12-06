import type { ReactNode } from 'react'
import { messages } from '@/shared/lib/messages'
import { BrandMark } from '@/shared/ui'

const t = messages.auth

/**
 * Khung chung cho màn hình đăng nhập / kích hoạt (S01, mục 4.3.11.1): chia đôi màn hình.
 * Nửa trái là khối nhận diện (biểu tượng, tên, dòng định vị) — chỉ để nhận diện, không có thao tác.
 * Nửa phải là biểu mẫu. Màn rất hẹp (< 640px, điện thoại) khối nhận diện thu gọn và nằm trên biểu mẫu.
 */
export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col bg-page sm:flex-row">
      <aside
        aria-label={messages.appName}
        className="flex flex-col justify-between gap-6 bg-brand-navy px-6 py-8 text-white sm:w-[42%] sm:max-w-160 sm:px-8 sm:py-10 lg:w-[46%] lg:px-12"
      >
        <span aria-hidden className="hidden sm:block" />

        <div className="flex flex-col gap-4 sm:gap-6">
          <BrandMark tone="dark" className="h-14 self-start sm:h-20 lg:h-28" />
          <div className="flex flex-col gap-2">
            {/* Ngoại lệ duy nhất của thang 3 cỡ chữ: chữ thương hiệu, không phải nội dung. */}
            <p className="text-[32px] leading-tight font-semibold tracking-[0.08em]">WORKTRACK</p>
            <p className="text-base text-brand-sky">{t.brandTagline}</p>
          </div>
          <ul className="hidden flex-col gap-2.5 text-base text-brand-mist sm:flex">
            {t.brandHighlights.map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-orange" />
                {line}
              </li>
            ))}
          </ul>
        </div>

        <p className="hidden text-sm text-brand-mist/70 sm:block">
          © {new Date().getFullYear()} {messages.appName}
        </p>
      </aside>

      <main className="flex flex-1 items-center justify-center p-6">
        <div className="flex w-full max-w-100 flex-col gap-5">
          <div className="flex flex-col gap-5 rounded-md border border-line bg-surface p-6">
            <header className="flex flex-col gap-1">
              <h1 className="text-lg font-semibold text-ink">{title}</h1>
              <p className="text-sm text-ink-muted">{subtitle}</p>
            </header>
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
