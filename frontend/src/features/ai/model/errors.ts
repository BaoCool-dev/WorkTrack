import { ApiError } from '@/shared/api/http'
import { messages } from '@/shared/lib/messages'
import { AI_ERROR_CODES, type AiErrorCode } from './types'

function isAiCode(code: string): code is AiErrorCode {
  return (AI_ERROR_CODES as readonly string[]).includes(code)
}

/** Lỗi AI → câu tiếng Việt cụ thể; lỗi khác (403, 404, mạng) giữ thông báo của máy chủ. */
export function aiErrorMessage(error: unknown): string | null {
  if (!error) return null
  if (error instanceof ApiError) {
    return isAiCode(error.code) ? messages.ai.errors[error.code] : error.message
  }
  return messages.errors.network
}
