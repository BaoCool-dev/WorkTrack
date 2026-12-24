import { messages } from './messages'

/** Mọi câu trong messages kèm đường dẫn; câu là hàm thì lấy mã nguồn để soi phần chữ cố định. */
function texts(node: unknown, path = ''): [string, string][] {
  if (typeof node === 'string') return [[path, node]]
  if (typeof node === 'function') return [[path, String(node)]]
  if (node === null || typeof node !== 'object') return []
  return Object.entries(node).flatMap(([k, v]) => texts(v, path ? `${path}.${k}` : k))
}

// L8: cột đầu mặc định tên "Tồn đọng" và đổi tên được; vai trò gọi thống nhất theo messages.roles.
it.each([
  ['Backlog', /backlog/i],
  ['Manager', /\bManager\b/],
  ['Admin', /\bAdmin\b/],
])('câu chữ cho người dùng không còn gọi "%s"', (_name, pattern) => {
  expect(texts(messages).filter(([, s]) => pattern.test(s))).toEqual([])
})

it('chưa có việc đang làm thì dẫn tới dự án, nơi có nút Nhận việc', () => {
  for (const s of [messages.home.doingEmpty, messages.tasks.mine.emptyHint]) {
    expect(s).toMatch(/dự án/i)
    expect(s).toContain('Nhận việc')
    expect(s).not.toContain(messages.shell.nav.myTasks)
  }
})
