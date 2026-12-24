/**
 * Dấu của lần đăng nhập gần nhất trong trình duyệt này, dạng `<id người dùng>.<mã ngẫu nhiên>`.
 * Cookie phiên là của chung mọi tab nhưng không đọc được bằng JavaScript: dấu này cho các tab khác
 * biết ngay có người vừa đăng nhập. Không chứa token, tên hay email.
 */
export const LOGIN_MARK_KEY = 'wt.auth.login'

export function readLoginMark(): string | null {
  try {
    return localStorage.getItem(LOGIN_MARK_KEY)
  } catch {
    return null
  }
}

/** Trình duyệt chặn storage thì tab khác chỉ biết ở lần làm mới phiên kế tiếp. */
export function writeLoginMark(userId: string): void {
  try {
    const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
    localStorage.setItem(LOGIN_MARK_KEY, `${userId}.${nonce}`)
  } catch {
    // Không ghi được thì thôi, không chặn đăng nhập.
  }
}

export function isMarkOf(mark: string, userId: string): boolean {
  return mark.startsWith(`${userId}.`)
}
