import { http } from '@/shared/api/http'
import type { ActivationInfo, CurrentUser, SessionResponse } from '../model/types'

const BASE = '/api/v1/auth'

// Các endpoint /auth công khai dùng auth:false — không gắn Bearer, không tự làm mới khi 401.
export const authApi = {
  login: (email: string, password: string) =>
    http<SessionResponse>(`${BASE}/login`, {
      method: 'POST',
      json: { email, password },
      auth: false,
      // Hạn chờ như refresh: cũng giữ khóa chung của các tab.
      signal: AbortSignal.timeout(30_000),
    }),
  // Có hạn chờ: lệnh này giữ khóa chung của các tab, treo mãi thì mọi tab cùng kẹt.
  refresh: () =>
    http<SessionResponse>(`${BASE}/refresh`, {
      method: 'POST',
      auth: false,
      signal: AbortSignal.timeout(30_000),
    }),
  // Hạn chờ như refresh: cũng giữ khóa chung của các tab.
  logout: () =>
    http<undefined>(`${BASE}/logout`, {
      method: 'POST',
      auth: false,
      signal: AbortSignal.timeout(30_000),
    }),
  me: () => http<CurrentUser>(`${BASE}/me`),
  verifyActivation: (token: string) =>
    http<ActivationInfo>(`${BASE}/activation/verify`, {
      method: 'POST',
      json: { token },
      auth: false,
    }),
  activate: (token: string, password: string) =>
    http<undefined>(`${BASE}/activation`, {
      method: 'POST',
      json: { token, password },
      auth: false,
    }),
}
