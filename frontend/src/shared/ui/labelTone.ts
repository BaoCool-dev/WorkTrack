/**
 * Bảng 7 màu nhãn (design-system §3). Lớp viết đầy đủ để Tailwind quét được.
 * Thứ tự quan trọng: nhãn thứ i lấy màu thứ i, nên 7 nhãn đầu không bao giờ trùng màu.
 */
export const LABEL_TONES = [
  'bg-label-1-bg text-label-1-fg',
  'bg-label-2-bg text-label-2-fg',
  'bg-label-3-bg text-label-3-fg',
  'bg-label-4-bg text-label-4-fg',
  'bg-label-5-bg text-label-5-fg',
  'bg-label-6-bg text-label-6-fg',
  'bg-label-7-bg text-label-7-fg',
] as const

/** Chấm màu cùng tông với chip (dùng ở bộ lọc). */
export const LABEL_DOTS = [
  'bg-label-1-fg',
  'bg-label-2-fg',
  'bg-label-3-fg',
  'bg-label-4-fg',
  'bg-label-5-fg',
  'bg-label-6-fg',
  'bg-label-7-fg',
] as const

/** Hash tên → chỉ số màu. Chỉ dùng khi không biết thứ tự nhãn (vd. avatar, nhãn chưa có trong danh sách). */
export function hashTone(name: string): number {
  let h = 0
  for (const ch of name.toLowerCase()) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  return h % LABEL_TONES.length
}

export function labelToneClass(tone: number): string {
  return (
    LABEL_TONES[((tone % LABEL_TONES.length) + LABEL_TONES.length) % LABEL_TONES.length] ??
    LABEL_TONES[0]
  )
}

export function dotClass(tone: number): string {
  return (
    LABEL_DOTS[((tone % LABEL_DOTS.length) + LABEL_DOTS.length) % LABEL_DOTS.length] ??
    LABEL_DOTS[0]
  )
}
