import { cn } from '@/shared/lib/cn'
import { initials } from '@/shared/lib/initials'

import { hashTone, labelToneClass } from './labelTone'

const sizes = { 20: 'size-5', 24: 'size-6', 28: 'size-7' } as const

/** Avatar chữ cái dùng bảng màu nhãn (§3), có viền mảnh để không bị nhìn nhầm thành chip nhãn. */
export function Avatar({ name, size = 28 }: { name: string; size?: keyof typeof sizes }) {
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full text-sm font-semibold ring-1 ring-line',
        sizes[size],
        labelToneClass(hashTone(name)),
      )}
    >
      {initials(name)}
    </span>
  )
}
