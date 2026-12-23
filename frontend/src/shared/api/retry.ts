import { ApiError } from './http'

const MAX_RETRIES = 3

/**
 * Quy tắc thử lại mặc định của TanStack Query: lỗi 4xx (403 không có quyền, 404 không tìm thấy,
 * 422 dữ liệu sai…) là câu trả lời cuối cùng của server, thử lại chỉ bắt người dùng nhìn skeleton
 * thêm vài giây. Chỉ thử lại lỗi mạng và 5xx, tối đa 3 lần như mặc định của thư viện.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
  return failureCount < MAX_RETRIES
}
