import { isMarkReplaced } from './loginMark'

/**
 * Dấu "đang chờ máy chủ xác nhận đăng xuất", dùng chung cho mọi tab và còn lại sau khi tải lại trang.
 * Không chứa token hay tên người dùng: '1' hoặc '1:<dấu đăng nhập>' đang chờ, '0' máy chủ đã xác nhận.
 * Cờ chỉ có hiệu lực với đúng lần đăng nhập nó muốn hủy: có người đăng nhập sau đó thì cờ tự hết hiệu lực.
 * Mất cờ (người dùng xóa dữ liệu trang) không có nghĩa là đã xong.
 */
export const LOGOUT_PENDING_KEY = 'wt.auth.logoutPending'

export interface PendingLogout {
  /** Dấu của lần đăng nhập cần hủy; null khi trình duyệt chưa có dấu nào. */
  mark: string | null
}

export function parsePendingLogout(value: string | null): PendingLogout | null {
  if (value !== '1' && !value?.startsWith('1:')) return null
  const mark = value.slice(2) || null
  return isMarkReplaced(mark) ? null : { mark }
}

export function readPendingLogout(): PendingLogout | null {
  try {
    return parsePendingLogout(localStorage.getItem(LOGOUT_PENDING_KEY))
  } catch {
    return null
  }
}

/** Tab khác đã đăng xuất xong với máy chủ. */
export function isLogoutConfirmed(): boolean {
  try {
    return localStorage.getItem(LOGOUT_PENDING_KEY) === '0'
  } catch {
    return false
  }
}

/** Trả false khi trình duyệt chặn storage: khi đó chỉ nhớ được trong tab này. */
export function setLogoutFlag(mark: string | null): boolean {
  try {
    localStorage.setItem(LOGOUT_PENDING_KEY, mark ? `1:${mark}` : '1')
    return true
  } catch {
    return false
  }
}

export function confirmLogoutFlag(): void {
  try {
    localStorage.setItem(LOGOUT_PENDING_KEY, '0')
  } catch {
    // Storage bị chặn thì cũng chưa từng đặt được cờ.
  }
}
