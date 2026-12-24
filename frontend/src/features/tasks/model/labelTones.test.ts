import { describe, expect, it } from 'vitest'

import { labelToneMap } from './labelTones'
import type { Label } from './types'

const label = (
  id: string,
  name: string,
  scope: Label['scope'] = 'company',
  createdAt = '2026-11-20T00:00:00Z',
): Label => ({
  id,
  name,
  scope,
  projectId: scope === 'company' ? null : 'p1',
  taskCount: 0,
  createdAt,
})

describe('labelToneMap: màu nhãn theo thứ tự (19/12)', () => {
  it('5 nhãn mẫu ra 5 màu khác nhau, theo tên', () => {
    const map = labelToneMap([
      label('t', 'Thiết kế'),
      label('b', 'Backend'),
      label('m', 'Mobile'),
      label('f', 'Frontend'),
      label('k', 'Kiểm thử'),
    ])
    expect(['b', 'f', 'k', 'm', 't'].map((id) => map.get(id))).toEqual([0, 1, 2, 3, 4])
  })

  it('nhãn chung luôn đứng trước nhãn riêng dự án, nên màu nhãn chung không đổi giữa các dự án', () => {
    const map = labelToneMap([label('a', 'Ảnh', 'project'), label('z', 'Zalo')])
    expect(map.get('z')).toBe(0)
    // Nhãn riêng đếm từ màu cuối bảng để thêm nhãn chung không làm nó đổi màu (24/12, L7).
    expect(map.get('a')).toBe(6)
  })

  it('thêm nhãn mới không làm nhãn cũ đổi màu, dù tên xếp trước (L7)', () => {
    const old = [
      label('b', 'Backend'),
      label('f', 'Frontend'),
      label('r', 'Riêng', 'project', '2026-12-01T00:00:00Z'),
    ]
    const before = labelToneMap(old)
    const after = labelToneMap([
      ...old,
      label('a', 'API', 'company', '2026-12-24T01:00:00.5Z'),
      label('d', 'Dữ liệu', 'project', '2026-12-24T02:00:00Z'),
    ])
    for (const id of ['b', 'f', 'r']) expect(after.get(id)).toBe(before.get(id))
  })

  it('tối đa 7 nhãn thì không trùng màu, kể cả khi có nhãn riêng dự án', () => {
    const map = labelToneMap([
      ...['a', 'b', 'c', 'd'].map((x) => label(x, x)),
      ...['x', 'y', 'z'].map((x) => label(x, x, 'project')),
    ])
    const tones = [...map.values()].map((n) => ((n % 7) + 7) % 7)
    expect(new Set(tones).size).toBe(7)
  })
})
