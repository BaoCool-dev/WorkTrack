import { messages } from './messages'

/**
 * Một bước "Xem từng bước": tô sáng phần tử có `data-tour="<target>"`.
 * title/description PHẢI là chữ cố định trong messages.ts — driver.js chèn bằng innerHTML,
 * nên không bao giờ truyền tên dự án, tên người hay dữ liệu API vào đây.
 */
export interface TourStep {
  target: string
  title: string
  description: string
}

export interface TourHandle {
  destroy: () => void
}

export type TourResult =
  | { status: 'started'; handle: TourHandle }
  /** Không bước nào có phần tử trên trang → không chạy. */
  | { status: 'empty' }
  /** canStart trả false (vd. vừa mở hộp thoại trong lúc tải driver.js) → không chạy. */
  | { status: 'skipped' }
  /** Tải driver.js lỗi (mạng, chunk cũ sau khi deploy…) → trang vẫn chạy, nơi gọi mở lại panel. */
  | { status: 'failed' }

export interface StartTourOptions {
  /** Gọi một lần khi tour đóng (Xong, Esc, nút Đóng, bấm nền hoặc destroy()). */
  onClosed?: () => void
  /** Hỏi lại ngay trước khi vẽ, sau khi driver.js đã tải xong; false thì bỏ qua, không báo lỗi. */
  canStart?: () => boolean
}

const t = messages.guide.tour

export const tourSelector = (target: string) => `[data-tour="${target}"]`

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/** Nơi DUY NHẤT import driver.js: tải động cả JS lẫn CSS khi cần chạy tour, không vào chunk chính. */
export async function startTour(
  steps: readonly TourStep[],
  { onClosed, canStart }: StartTourOptions = {},
): Promise<TourResult> {
  let mod: typeof import('driver.js')
  try {
    ;[mod] = await Promise.all([import('driver.js'), import('driver.js/dist/driver.css')])
  } catch {
    return { status: 'failed' }
  }
  if (canStart && !canStart()) return { status: 'skipped' }

  // Lọc sau khi tải xong: lúc này React đã vẽ lại trang (panel đã đóng, ghi chú vai trò đã hiện).
  const present = steps.filter((s) => document.querySelector(tourSelector(s.target)) !== null)
  if (present.length === 0) return { status: 'empty' }

  const tour = mod.driver({
    steps: present.map((s) => ({
      element: tourSelector(s.target),
      popover: { title: s.title, description: s.description },
    })),
    skipMissingElement: true,
    // Lớp phủ chặn bấm vào phần tử đang tô → không lỡ kéo thẻ thật hay mở dự án giữa chừng.
    disableActiveInteraction: true,
    showProgress: true,
    progressText: '{{current}}/{{total}}',
    nextBtnText: t.next,
    prevBtnText: t.prev,
    doneBtnText: t.done,
    closeBtnLabel: t.close,
    animate: !prefersReducedMotion(),
    popoverClass: 'wt-tour',
    onDestroyed: () => {
      onClosed?.()
    },
  })
  tour.drive()
  return {
    status: 'started',
    handle: {
      destroy: () => {
        if (tour.isActive()) tour.destroy()
      },
    },
  }
}
