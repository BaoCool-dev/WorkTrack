import { canLockRole } from './lockRules'

describe('canLockRole — chỉ khóa vai trò thấp hơn [CF-01]', () => {
  it('Admin không thấy nút với CEO và Admin', () => {
    expect(canLockRole('admin', 'ceo')).toBe(false)
    expect(canLockRole('admin', 'admin')).toBe(false)
  })
  it('Admin khóa được Manager và Member', () => {
    expect(canLockRole('admin', 'manager')).toBe(true)
    expect(canLockRole('admin', 'member')).toBe(true)
  })
  it('CEO khóa được mọi vai trò, kể cả CEO khác', () => {
    for (const r of ['ceo', 'admin', 'manager', 'member'] as const) {
      expect(canLockRole('ceo', r)).toBe(true)
    }
  })
  it('Manager, Member hoặc chưa đăng nhập → không khóa ai', () => {
    expect(canLockRole('manager', 'member')).toBe(false)
    expect(canLockRole('member', 'member')).toBe(false)
    expect(canLockRole(undefined, 'member')).toBe(false)
  })
})
