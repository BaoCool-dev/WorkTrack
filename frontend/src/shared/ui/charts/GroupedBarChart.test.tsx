import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { messages } from '@/shared/lib/messages'

import { GroupedBarChart, type BarGroup } from './GroupedBarChart'

const series = [
  { key: 'estimated', label: 'Dự kiến', tone: 'accentSoft' as const },
  { key: 'actual', label: 'Thực tế', tone: 'accent' as const },
]
const groups: BarGroup[] = Array.from({ length: 12 }, (_, i) => ({
  key: `p-${String(i)}`,
  label: `Dự án số ${String(i)} có tên rất dài để kiểm tra`,
  values: { estimated: (i + 1) * 60, actual: i * 60 },
}))

// 19/12: thanh ngang, sắp giảm dần theo chuỗi đầu, hiện 10 hàng đầu, có "Xem tất cả".
describe('GroupedBarChart thanh ngang (19/12)', () => {
  it('sắp theo Dự kiến giảm dần, hiện tên đầy đủ, mặc định 10 hàng', () => {
    render(<GroupedBarChart label="Giờ" series={series} groups={groups} format={String} />)
    const names = screen.getAllByTitle(/^Dự án số/).map((el) => el.textContent)
    expect(names).toHaveLength(10)
    expect(names[0]).toBe('Dự án số 11 có tên rất dài để kiểm tra')
    expect(names[9]).toBe('Dự án số 2 có tên rất dài để kiểm tra')
  })

  it('"Xem tất cả" mở hết, "Thu gọn" về 10', async () => {
    const user = userEvent.setup()
    render(<GroupedBarChart label="Giờ" series={series} groups={groups} format={String} />)
    await user.click(screen.getByRole('button', { name: messages.common.showAll(12) }))
    expect(screen.getAllByTitle(/^Dự án số/)).toHaveLength(12)
    await user.click(screen.getByRole('button', { name: messages.common.showLess }))
    expect(screen.getAllByTitle(/^Dự án số/)).toHaveLength(10)
  })

  it('ít hơn giới hạn thì không có nút Xem tất cả; aria-label vẫn đủ mọi nhóm', () => {
    render(
      <GroupedBarChart label="Giờ" series={series} groups={groups.slice(0, 3)} format={String} />,
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByRole('img')).toHaveAccessibleName(
      /Dự án số 0.*Dự án số 2|Dự án số 2.*Dự án số 0/,
    )
  })

  it('tên dài xuống tối đa 2 dòng, không cắt "…" trên một dòng (SUS: chữ không bị cắt)', () => {
    render(
      <GroupedBarChart label="Giờ" series={series} groups={groups.slice(0, 2)} format={String} />,
    )
    for (const el of screen.getAllByTitle(/^Dự án số/)) {
      expect(el).toHaveClass('line-clamp-2', 'break-words')
      expect(el).not.toHaveClass('truncate')
    }
  })
})
