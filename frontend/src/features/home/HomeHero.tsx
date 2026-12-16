import { AlertCircle, CalendarClock, Lightbulb } from 'lucide-react'
import { Link } from 'react-router'
import type { Role } from '@/features/auth'
import { formatNumber } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { BrandMark } from '@/shared/ui'
import { tipOfDay, weekdayMessage } from './greeting'
import { dayPart, formatToday, useNow } from './useNow'

const t = messages.home

type HomeHeroProps = {
  name: string
  role: Role
  /** Chỉ Admin truyền: số tài khoản chờ kích hoạt. 0 hoặc bỏ trống thì không hiện dòng "Cần chú ý". */
  pendingAccounts?: number
}

/**
 * Dải chào đầu trang: cùng màu nhận diện với màn đăng nhập (nền navy phẳng của logo) để trang chủ có
 * "không khí" riêng thay vì chỉ là các ô số. Tuân design-system §3: không gradient/kính mờ, bo 6.
 */
export function HomeHero({ name, role, pendingAccounts = 0 }: HomeHeroProps) {
  const now = useNow()
  const today = formatToday(now)
  return (
    <section className="relative isolate overflow-hidden rounded-md bg-brand-navy px-6 py-6 text-white md:px-8">
      <BrandMark
        tone="dark"
        className="pointer-events-none absolute -right-6 -bottom-10 -z-10 hidden h-48 -rotate-12 opacity-[0.08] md:block"
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-lg font-bold">{t.greetingAt(dayPart(now), name)}</h1>
          <p className="text-sm text-brand-sky">{t.roleMeta(messages.roles[role])}</p>
          <p className="text-sm text-brand-mist">{weekdayMessage(now)}</p>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-ink-2 px-3 py-2">
          <CalendarClock size={16} strokeWidth={2} aria-hidden className="text-brand-mist" />
          <span className="text-sm text-brand-mist">{today.date}</span>
          <span className="num text-base font-semibold">{today.time}</span>
        </div>
      </div>

      <p className="mt-5 flex max-w-2xl items-start gap-2.5 border-l-2 border-brand-orange pl-3 text-sm text-brand-mist">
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

      {pendingAccounts > 0 && (
        <p className="mt-2 flex items-center gap-2.5 pl-3.5 text-sm text-brand-mist">
          <AlertCircle
            size={16}
            strokeWidth={2}
            aria-hidden
            className="shrink-0 text-brand-orange"
          />
          <span className="font-semibold text-white">{t.attention}:</span>
          <Link
            to="/admin/users?status=pending"
            className="text-brand-sky underline underline-offset-2 hover:text-white"
          >
            {t.pendingActivation(formatNumber(pendingAccounts))}
          </Link>
        </p>
      )}
    </section>
  )
}
