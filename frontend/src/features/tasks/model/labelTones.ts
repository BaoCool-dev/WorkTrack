import type { Label } from './types'

const byName = (a: Label, b: Label) => a.name.localeCompare(b.name, 'vi')

/**
 * Thứ tự màu nhãn (quyết định 19/12/2026, phương án A): nhãn chung trước, nhãn riêng dự án sau,
 * mỗi nhóm theo tên. Nhãn thứ i lấy màu thứ i → 7 nhãn đầu không trùng màu, và một nhãn chung
 * có cùng màu ở mọi dự án và mọi màn hình (Kanban, bảng việc, chi tiết việc).
 */
export function labelToneMap(labels: readonly Label[]): Map<string, number> {
  const company = labels.filter((l) => l.scope === 'company').sort(byName)
  const own = labels.filter((l) => l.scope !== 'company').sort(byName)
  return new Map([...company, ...own].map((l, i) => [l.id, i]))
}
