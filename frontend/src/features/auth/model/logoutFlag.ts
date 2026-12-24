/**
 * Dấu "đang chờ máy chủ xác nhận đăng xuất", dùng chung cho mọi tab và còn lại sau khi tải lại trang.
 * Chỉ là một cờ, không chứa token hay thông tin người dùng: '1' đang chờ, '0' máy chủ đã xác nhận.
 * Mất cờ (người dùng xóa dữ liệu trang) không có nghĩa là đã xong.
 */
export const LOGOUT_PENDING_KEY = 'wt.auth.logoutPending'

export function hasLogoutFlag(): boolean {
  try {
    return localStorage.getItem(LOGOUT_PENDING_KEY) === '1'
  } catch {
    return false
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
export function setLogoutFlag(): boolean {
  try {
    localStorage.setItem(LOGOUT_PENDING_KEY, '1')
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
