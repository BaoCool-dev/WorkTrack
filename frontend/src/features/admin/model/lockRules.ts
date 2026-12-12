import type { Role } from '@/features/auth'

// Chỉ khóa/mở được tài khoản có vai trò thấp hơn mình (quyết định 2026-12-12):
// CEO khóa/mở được mọi vai trò (kể cả CEO khác); Admin chỉ khóa/mở Manager và Member.
// Đây chỉ là ẩn nút cho gọn — backend (requireLockableRole) mới là nơi chặn thật, trả 403.
export function canLockRole(viewer: Role | undefined, target: Role): boolean {
  if (viewer === 'ceo') return true
  if (viewer === 'admin') return target === 'manager' || target === 'member'
  return false
}
