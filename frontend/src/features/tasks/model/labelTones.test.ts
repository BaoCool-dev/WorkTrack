import { describe, expect, it } from 'vitest'

import { labelToneMap } from './labelTones'
import type { Label } from './types'

const label = (id: string, name: string, scope: Label['scope'] = 'company'): Label => ({
  id,
  name,
  scope,
  projectId: scope === 'company' ? null : 'p1',
  taskCount: 0,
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
    expect(map.get('a')).toBe(1)
  })
})
