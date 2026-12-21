import { formatDateRange } from '@/shared/lib/format'
import { messages } from '@/shared/lib/messages'
import { Select } from '@/shared/ui'
import type { Sprint } from '../model/types'

const t = messages.reports.sprint
const status = messages.projects.sprints.status

/**
 * Ô chọn chu kỳ ở trang báo cáo (CF-13). value '' = "Toàn dự án" (không gửi sprint_id).
 * Danh sách do trang truyền vào để trang tự quyết lựa chọn mặc định (chu kỳ đang chạy).
 */
export function SprintSelect({
  sprints,
  value,
  onChange,
  disabled = false,
}: {
  sprints: readonly Sprint[]
  value: string
  onChange: (sprintId: string) => void
  disabled?: boolean
}) {
  const picked = sprints.find((s) => s.id === value)
  const range = picked ? formatDateRange(picked.startDate, picked.endDate) : null
  const options = [
    { value: '', label: t.all },
    ...sprints.map((s) => ({
      value: s.id,
      label: t.option(s.name, formatDateRange(s.startDate, s.endDate) ?? '', status[s.status]),
    })),
  ]
  return (
    <Select
      label={t.label}
      value={value}
      active={value !== ''}
      disabled={disabled}
      hint={range ? t.hint(range) : undefined}
      // Tên chu kỳ dài vẫn có thể bị cắt trong ô: tooltip hiện đủ nhãn đang chọn.
      title={options.find((o) => o.value === value)?.label}
      options={options}
      onChange={(e) => {
        onChange(e.target.value)
      }}
    />
  )
}
