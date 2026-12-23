import { describe, expect, it } from 'vitest'

import { ApiError } from './http'
import { shouldRetryQuery } from './retry'

describe('shouldRetryQuery', () => {
  it('không thử lại lỗi 4xx: 403/404 hiện ngay màn không có quyền / không tìm thấy', () => {
    for (const status of [400, 403, 404, 409, 422]) {
      expect(shouldRetryQuery(0, new ApiError(status, 'X', 'lỗi'))).toBe(false)
    }
  })

  it('lỗi mạng và 5xx thử lại tối đa 3 lần', () => {
    const server = new ApiError(503, 'UNAVAILABLE', 'lỗi')
    expect(shouldRetryQuery(0, server)).toBe(true)
    expect(shouldRetryQuery(2, server)).toBe(true)
    expect(shouldRetryQuery(3, server)).toBe(false)
    expect(shouldRetryQuery(0, new TypeError('Failed to fetch'))).toBe(true)
  })
})
