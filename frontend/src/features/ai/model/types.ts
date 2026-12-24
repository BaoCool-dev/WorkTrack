/** Một công việc cha do Trợ lý AI đề xuất (CF-12) — chỉ là bản xem trước, chưa lưu. */
export interface DecomposeItem {
  title: string
  description: string
  /** Thuộc dãy Fibonacci 1..21; server đã kiểm. */
  storyPoint: number
  /** Vì sao AI chọn số điểm đó; rỗng khi AI không nêu. Chỉ để xem trước, không lưu. */
  storyPointReason: string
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
  'AI_DISABLED',
] as const
export type AiErrorCode = (typeof AI_ERROR_CODES)[number]

/** Phần người dùng sửa được: body PUT /settings/ai. */
export interface AiSettingsInput {
  enabled: boolean
  model: string
  timeoutSeconds: number
}

/** GET /settings/ai. Server không bao giờ trả API key, chỉ báo đã cấu hình hay chưa. */
export interface AiSettings extends AiSettingsInput {
  /** Các mô hình được phép chọn. */
  models: string[]
  apiKeyConfigured: boolean
  updatedAt: string
}

export const AI_TIMEOUT_MIN = 5
/** Route AI ở server giới hạn 30 giây nên phải nhỏ hơn để kịp trả AI_TIMEOUT. */
export const AI_TIMEOUT_MAX = 29

/** Dãy Story Point hợp lệ (R..: Fibonacci) — lặp lại ở đây vì ai không import features/tasks. */
export const AI_STORY_POINTS = [1, 2, 3, 5, 8, 13, 21] as const
export const AI_TITLE_MAX = 200
/** Bằng TaskDescriptionMaxRunes ở backend. */
export const AI_DESCRIPTION_MAX = 5000
