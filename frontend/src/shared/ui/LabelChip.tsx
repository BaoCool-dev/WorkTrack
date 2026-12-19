import { cn } from '@/shared/lib/cn'

import { hashTone, labelToneClass } from './labelTone'

/**
 * §5 chip nhãn: 12/600, bo 4, padding 1/6, không viền. Không xuống dòng: tên dài thì cắt "…".
 * `tone` = vị trí màu theo thứ tự nhãn (§3); thiếu thì rơi về hash tên.
 */
export function LabelChip({ name, tone }: { name: string; tone?: number }) {
  return (
    <span
      title={name}
      className={cn(
        'inline-block max-w-full min-w-0 truncate rounded-sm px-1.5 py-px align-middle text-sm font-semibold whitespace-nowrap',
        labelToneClass(tone ?? hashTone(name)),
      )}
    >
      {name}
    </span>
  )
}
