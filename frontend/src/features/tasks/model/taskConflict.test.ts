import { makeTask } from '../test-data'
import { findConflict, taskFieldValues } from './taskConflict'

const DONE = { id: 'c-4', name: 'Done', statusGroup: 'done' as const }

describe('findConflict với nhãn', () => {
  const A = { id: 'l-1', name: 'Backend' }
  const B = { id: 'l-2', name: 'Gấp' }

  it('cùng bộ nhãn, khác thứ tự: không coi là xung đột', () => {
    const base = makeTask({ labels: [A, B] })
    const mine = { ...taskFieldValues(base), title: 'Tên mới' }
    expect(findConflict(base, makeTask({ labels: [B, A] }), mine)).toBeNull()
  })
})

describe('findConflict khi việc vừa sang nhóm hoàn thành (CF-06)', () => {
  it('chỉ sửa tên: trường không bị khóa nên lưu được', () => {
    const base = makeTask()
    const mine = { ...taskFieldValues(base), title: 'Tên mới' }
    expect(findConflict(base, makeTask({ column: DONE }), mine)).toBeNull()
  })

  it('người khác cũng đổi hạn: hạn thuộc nhóm bị khóa, không hứa giữ phần đang nhập', () => {
    const base = makeTask()
    const mine = { ...taskFieldValues(base), dueDate: '2026-12-10' }
    const found = findConflict(base, makeTask({ column: DONE, dueDate: '2026-12-12' }), mine)
    expect(found).toMatchObject({ changed: ['dueDate'], alsoEdited: [], locked: ['dueDate'] })
  })

  it('việc đã hoàn thành từ lúc mở form: không báo khóa', () => {
    const base = makeTask({ column: DONE })
    const mine = { ...taskFieldValues(base), title: 'Tên mới' }
    expect(findConflict(base, base, mine)).toBeNull()
  })
})
