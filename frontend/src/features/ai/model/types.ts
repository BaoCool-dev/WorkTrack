/** Một công việc cha do Trợ lý AI đề xuất (CF-12) — chỉ là bản xem trước, chưa lưu. */
export interface DecomposeItem {
  title: string
  description: string
  /** Thuộc dãy Fibonacci 1..21; server đã kiểm. */
  storyPoint: number
}

/** Một người được gợi ý nhận việc kèm lý do và khối lượng hiện tại. */
export interface AssigneeSuggestion {
  userId: string
  fullName: string
  reason: string
  activeTasks: number
  weekMinutes: number
}

export const REQUIREMENT_MIN = 10
export const REQUIREMENT_MAX = 5000

/** Mã lỗi AI có câu báo riêng; mã khác dùng message của server. */
export const AI_ERROR_CODES = [
  'AI_TIMEOUT',
  'AI_UNAVAILABLE',
  'AI_BAD_OUTPUT',
  'AI_NO_CANDIDATES',
  'AI_SUGGEST_ROOT_ONLY',
  'AI_REQUIREMENT_INVALID',
] as const
export type AiErrorCode = (typeof AI_ERROR_CODES)[number]

/** Dãy Story Point hợp lệ (R..: Fibonacci) — lặp lại ở đây vì ai không import features/tasks. */
export const AI_STORY_POINTS = [1, 2, 3, 5, 8, 13, 21] as const
export const AI_TITLE_MAX = 200
/** Bằng TaskDescriptionMaxRunes ở backend. */
export const AI_DESCRIPTION_MAX = 5000
