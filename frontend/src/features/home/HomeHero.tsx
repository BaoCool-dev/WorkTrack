import { CalendarClock, Lightbulb } from 'lucide-react'
import type { Role } from '@/features/auth'
import { messages } from '@/shared/lib/messages'
import { BrandMark } from '@/shared/ui'
import { dayPart, formatToday, useNow } from './useNow'

const t = messages.home

/** Chọn một mẹo theo ngày: cùng một ngày luôn ra cùng mẹo, sang ngày mới đổi mẹo. */
function tipOfDay(role: Role, now: Date): string {
  const list = t.tips[role]
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000)
  return list[day % list.length] ?? list[0]
}

/**
 * Dải chào đầu trang: cùng ngôn ngữ hình ảnh với màn đăng nhập (nền navy, ánh sáng xanh/cam của logo)
 * để trang chủ có "không khí" riêng thay vì chỉ là các ô số. Ngoại lệ có chủ đích so với design system,
 * chỉ dùng ở trang chủ.
 */
export function HomeHero({ name, role }: { name: string; role: Role }) {
  const now = useNow()
  const today = formatToday(now)
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-brand-navy px-6 py-6 text-white md:px-8">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_90%_at_0%_0%,rgba(79,104,196,0.55),transparent_70%),radial-gradient(40%_80%_at_100%_100%,rgba(255,138,61,0.28),transparent_70%)]"
      />
      <BrandMark
        tone="dark"
        className="pointer-events-none absolute -right-6 -bottom-10 -z-10 hidden h-48 -rotate-12 opacity-[0.08] md:block"
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-semibold">{t.greetingAt(dayPart(now), name)}</h1>
          <p className="text-sm text-brand-sky">{t.roleMeta(messages.roles[role])}</p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2">
          <CalendarClock size={16} strokeWidth={2} aria-hidden className="text-brand-mist" />
          <span className="text-sm text-brand-mist">{today.date}</span>
          <span className="num text-base font-semibold">{today.time}</span>
        </div>
      </div>

      <p className="mt-5 flex max-w-2xl items-start gap-2.5 rounded-lg bg-white/5 px-3.5 py-2.5 text-sm text-brand-mist">
        <Lightbulb
          size={16}
          strokeWidth={2}
          aria-hidden
          className="mt-px shrink-0 text-brand-orange"
        />
        <span>
          <span className="font-semibold text-white">{t.tipLabel}: </span>
          {tipOfDay(role, now)}
        </span>
      </p>
    </section>
  )
}
