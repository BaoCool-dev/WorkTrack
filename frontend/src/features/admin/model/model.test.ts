import { departmentHeadcounts, descendantsOf, flattenDepartments } from './departmentTree'
import { nameSchema, userFormSchema } from './schemas'
import type { Department } from './types'

const base = {
  email: 'an@congty.vn',
  fullName: 'Nguyễn Văn An',
  role: 'member',
  departmentId: '',
  jobTitleId: '',
}

describe('userFormSchema [CF-02]', () => {
  it('hợp lệ → cắt khoảng trắng, "" thành null', () => {
    const r = userFormSchema.parse({ ...base, email: '  an@congty.vn ', departmentId: 'd1' })
    expect(r).toEqual({
      email: 'an@congty.vn',
      fullName: 'Nguyễn Văn An',
      role: 'member',
      departmentId: 'd1',
      jobTitleId: null,
    })
  })

  it.each([
    [{ email: '' }, 'Vui lòng nhập email.'],
    [{ email: 'khong-phai-email' }, 'Email chưa đúng định dạng.'],
    [{ fullName: '   ' }, 'Vui lòng nhập họ tên.'],
    [{ fullName: 'Ặ'.repeat(101) }, 'Họ tên tối đa 100 ký tự.'],
  ])('%o → %s', (patch, msg) => {
    const r = userFormSchema.safeParse({ ...base, ...patch })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.message).toBe(msg)
  })

  it('họ tên đúng 100 ký tự có dấu vẫn hợp lệ (đếm ký tự, không đếm byte)', () => {
    expect(userFormSchema.safeParse({ ...base, fullName: 'Ặ'.repeat(100) }).success).toBe(true)
  })

  it('vai trò lạ bị từ chối', () => {
    expect(userFormSchema.safeParse({ ...base, role: 'root' }).success).toBe(false)
  })
})

describe('nameSchema', () => {
  it('tên rỗng hoặc quá 100 ký tự bị từ chối', () => {
    expect(nameSchema.safeParse({ name: ' ' }).error?.issues[0]?.message).toBe('Vui lòng nhập tên.')
    expect(nameSchema.safeParse({ name: 'a'.repeat(101) }).error?.issues[0]?.message).toBe(
      'Tên tối đa 100 ký tự.',
    )
    expect(nameSchema.safeParse({ name: 'a'.repeat(100) }).success).toBe(true)
    expect(nameSchema.parse({ name: ' Kỹ thuật ', parentId: '' })).toEqual({
      name: 'Kỹ thuật',
      parentId: null,
    })
  })

  it('chuẩn hóa NFC rồi mới đếm ký tự; gộp khoảng trắng thừa', () => {
    // "ệ" dạng tách (e + dấu nặng + dấu mũ) = 3 code unit, sau NFC còn 1 ký tự.
    const decomposed = 'ệ'.repeat(100)
    expect(nameSchema.parse({ name: decomposed }).name).toBe('ệ'.repeat(100))
    expect(nameSchema.parse({ name: '  Phòng   Kỹ  thuật ' }).name).toBe('Phòng Kỹ thuật')
  })
})

const d = (id: string, name: string, parentId: string | null = null): Department => ({
  id,
  name,
  parentId,
  memberCount: 0,
})

describe('cây phòng ban [CF-02]', () => {
  const items = [
    d('be', 'Backend', 'kt'),
    d('kt', 'Kỹ thuật'),
    d('fe', 'Frontend', 'kt'),
    d('kd', 'Kinh doanh'),
    d('go', 'Nhóm Go', 'be'),
  ]

  it('cha trước con, anh em theo tên, có độ sâu', () => {
    expect(flattenDepartments(items).map((r) => `${'-'.repeat(r.depth)}${r.name}`)).toEqual([
      'Kinh doanh',
      'Kỹ thuật',
      '-Backend',
      '--Nhóm Go',
      '-Frontend',
    ])
  })

  it('cha không tồn tại → hiện ở gốc, không mất', () => {
    expect(flattenDepartments([d('x', 'Mồ côi', 'khong-co')])).toEqual([
      { ...d('x', 'Mồ côi', 'khong-co'), depth: 0 },
    ])
  })

  it('con cháu gồm chính nó', () => {
    expect([...descendantsOf(items, 'kt')].sort()).toEqual(['be', 'fe', 'go', 'kt'])
    expect([...descendantsOf(items, 'fe')]).toEqual(['fe'])
  })
})

describe('departmentHeadcounts — tổng nhân sự theo cây [CF-02]', () => {
  const m = (id: string, parentId: string | null, memberCount: number): Department => ({
    ...d(id, id, parentId),
    memberCount,
  })
  const items = [
    m('kt', null, 2),
    m('be', 'kt', 3),
    m('go', 'be', 4),
    m('fe', 'kt', 5),
    m('kd', null, 6),
  ]

  it('phòng có con cộng đệ quy mọi phòng con cháu', () => {
    const h = departmentHeadcounts(items)
    expect(h.get('kt')).toEqual({ direct: 2, descendants: 12, total: 14 })
    expect(h.get('be')).toEqual({ direct: 3, descendants: 4, total: 7 })
  })

  it('phòng lá: tổng = trực tiếp', () => {
    const h = departmentHeadcounts(items)
    expect(h.get('go')).toEqual({ direct: 4, descendants: 0, total: 4 })
    expect(h.get('kd')).toEqual({ direct: 6, descendants: 0, total: 6 })
  })

  it('parentId trỏ vòng → không treo, không cộng lặp', () => {
    const h = departmentHeadcounts([m('a', 'b', 1), m('b', 'a', 2)])
    expect(h.get('a')?.total).toBeLessThanOrEqual(3)
    expect(h.get('b')?.total).toBeLessThanOrEqual(3)
  })
})
