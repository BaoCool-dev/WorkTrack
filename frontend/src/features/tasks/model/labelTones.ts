import { LABEL_TONES } from '@/shared/ui'
import type { Label } from './types'

const LAST_TONE = LABEL_TONES.length - 1

/** Tạo trước đứng trước; tạo cùng lúc (dữ liệu mẫu) thì theo tên. */
const byCreated = (a: Label, b: Label) =>
  Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.name.localeCompare(b.name, 'vi')

/**
 * Màu nhãn theo thứ tự tạo (19/12/2026 phương án A; sửa 24/12/2026, L7): nhãn chung lấy màu từ đầu
 * bảng (0, 1, 2…), nhãn riêng dự án từ cuối bảng (6, 5, 4…). Nhờ vậy thêm nhãn mới, chung hay riêng,
 * không làm nhãn cũ đổi màu; nhãn chung cùng màu ở mọi dự án; tổng tối đa 7 nhãn thì không trùng màu.
 */
export function labelToneMap(labels: readonly Label[]): Map<string, number> {
  const company = labels.filter((l) => l.scope === 'company').sort(byCreated)
  const own = labels.filter((l) => l.scope !== 'company').sort(byCreated)
  return new Map([
    ...company.map((l, i) => [l.id, i] as const),
    ...own.map((l, i) => [l.id, LAST_TONE - i] as const),
  ])
}
