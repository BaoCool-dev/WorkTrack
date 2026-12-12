import { cn } from '@/shared/lib/cn'

export interface BrandMarkProps {
  /** light: dùng trên nền sáng (sidebar). dark: dùng trên nền tối (khối thương hiệu ở màn đăng nhập). */
  tone?: 'light' | 'dark'
  className?: string
}

/**
 * Biểu tượng WorkTrack (chữ W và chiếc ghim). Dùng <img> thay vì nhúng SVG để mỗi lần hiện
 * không lặp id của <mask> trong cùng trang. Biểu tượng mang tính trang trí nên alt rỗng;
 * tên "WorkTrack" luôn được viết bằng chữ ngay bên cạnh.
 */
export function BrandMark({ tone = 'light', className }: BrandMarkProps) {
  return (
    <img
      src={tone === 'dark' ? '/brand/worktrack-mark-dark.svg' : '/brand/worktrack-mark.svg'}
      alt=""
      aria-hidden
      draggable={false}
      className={cn('h-7 w-auto shrink-0 select-none', className)}
    />
  )
}
