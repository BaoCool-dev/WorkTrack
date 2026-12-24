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

/**
 * Trả dấu đang có hiệu lực sau khi ghi. Trình duyệt chặn storage thì tab khác chỉ biết ở lần làm mới
 * phiên kế tiếp, không vì thế mà chặn đăng nhập.
 */
export function writeLoginMark(userId: string): string | null {
  const nonce = `${Date.now().toString(36)}${crypto.getRandomValues(new Uint32Array(2)).join('')}`
  const mark = `${userId}.${nonce}`
  try {
    localStorage.setItem(LOGIN_MARK_KEY, mark)
    return mark
  } catch {
    return readLoginMark()
  }
}

/** Đã có lần đăng nhập khác sau dấu này. Mất dấu (xóa dữ liệu trang) thì không tính là đã có. */
export function isMarkReplaced(mark: string | null): boolean {
  const current = readLoginMark()
  return current !== null && current !== mark
}

export function userIdOf(mark: string | null): string | null {
  return mark?.slice(0, mark.lastIndexOf('.')) ?? null
}

export function isMarkOf(mark: string, userId: string): boolean {
  return mark.startsWith(`${userId}.`)
}
