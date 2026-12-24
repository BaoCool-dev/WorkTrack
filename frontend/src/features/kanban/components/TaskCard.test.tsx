import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { makeSubtask, makeTask } from '@/features/tasks/test-data'

import { TaskCardView } from './TaskCard'

// Thẻ Kanban hiện giờ thực tế (cha + con) so với dự kiến — design-system §6, ngưỡng B5 [CF-08].
describe('Thẻ Kanban — thanh so giờ (CF-08)', () => {
  it('giờ thực tế lấy từ actualMinutes, kèm số việc con xong/tổng', () => {
    render(
      <TaskCardView
        task={makeTask({
          estimatedMinutes: 960,
          actualMinutes: 870,
          subtaskCount: 3,
          subtaskDoneCount: 2,
        })}
      />,
    )
    expect(screen.getByText('14,5/16h')).toBeInTheDocument()
    expect(screen.getByText('2/3 con')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Không vượt định mức' })).toBeInTheDocument()
  })

  it('vượt < 20% là "Vượt nhẹ", ≥ 20% là "Vượt nặng" (B5)', () => {
    const { rerender } = render(
      <TaskCardView task={makeTask({ estimatedMinutes: 960, actualMinutes: 1100 })} />,
    )
    expect(screen.getByRole('img', { name: 'Vượt nhẹ' })).toBeInTheDocument()
    rerender(<TaskCardView task={makeTask({ estimatedMinutes: 960, actualMinutes: 1152 })} />)
    expect(screen.getByRole('img', { name: 'Vượt nặng' })).toBeInTheDocument()
  })

  it('thanh giờ đầy tối đa 100% khi vượt dự kiến', () => {
    const { container } = render(
      <TaskCardView task={makeTask({ estimatedMinutes: 600, actualMinutes: 1200 })} />,
    )
    const fill = container.querySelector('[data-testid="hours-fill"]')
    expect(fill).toHaveStyle({ width: '100%' })
  })

  it('việc con không có SP và dự kiến: chỉ hiện giờ đã log, không gắn mức vượt', () => {
    render(<TaskCardView task={makeSubtask({ actualMinutes: 90 })} />)
    expect(screen.getByText('1,5h')).toBeInTheDocument()
    expect(screen.queryByText(/SP$/)).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('không có việc con thì không hiện "x/y con"', () => {
    render(<TaskCardView task={makeTask()} />)
    expect(screen.queryByText(/con$/)).not.toBeInTheDocument()
  })
})

// QA bổ sung — BVA quanh ngưỡng định mức và 20% (dự kiến 960 phút → ngưỡng 1152) [CF-08].
describe('Thẻ Kanban — biên mức giờ (QA) [CF-08]', () => {
  it.each([
    [960, 'Không vượt định mức'], // đúng bằng dự kiến [TC_LOG_215]
    [961, 'Vượt nhẹ'], // vượt 1 phút
    [1151, 'Vượt nhẹ'], // ngay dưới 20% [TC_LOG_216]
    [1153, 'Vượt nặng'],
  ])('thực tế %i/960 phút → %s', (actualMinutes, label) => {
    render(<TaskCardView task={makeTask({ estimatedMinutes: 960, actualMinutes })} />)
    expect(screen.getByRole('img', { name: label })).toBeInTheDocument()
  })
})

// Nhận xét giảng viên: thẻ quá hạn hiện "Quá hạn N ngày" màu bad; việc đã xong không cảnh báo [CF-06].
describe('Thẻ Kanban — quá hạn (CF-06)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 13, 9, 0, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('hạn 10/12, hôm nay 13/12 → "Quá hạn 3 ngày" màu bad', () => {
    render(<TaskCardView task={makeTask({ dueDate: '2026-12-10' })} />)
    const overdue = screen.getByText('Quá hạn 3 ngày')
    expect(overdue).toHaveClass('text-bad')
    // Cột hẹp ở 1366px: chữ phải xuống dòng, không được cắt thành "Quá h…".
    expect(overdue).not.toHaveClass('truncate')
    expect(overdue.parentElement).toHaveClass('flex-wrap')
  })

  it.each([
    ['hạn đúng hôm nay', '2026-12-13'],
    ['hạn trong tương lai', '2026-12-20'],
    ['không có hạn', null],
  ])('%s → không hiện quá hạn', (_name, dueDate) => {
    render(<TaskCardView task={makeTask({ dueDate })} />)
    expect(screen.queryByText(/Quá hạn/)).not.toBeInTheDocument()
  })

  it('việc đã ở nhóm hoàn thành thì không hiện quá hạn', () => {
    render(
      <TaskCardView
        task={makeTask({
          dueDate: '2026-12-01',
          column: { id: 'c-9', name: 'Hoàn thành', statusGroup: 'done' },
        })}
      />,
    )
    expect(screen.queryByText(/Quá hạn/)).not.toBeInTheDocument()
  })
})

// 19/12: nhãn tách hàng riêng, tối đa 2 chip + "+N"; màu theo thứ tự nhãn của dự án.
describe('Thẻ Kanban — hàng nhãn (19/12)', () => {
  const labels = [
    { id: 'l-1', name: 'Backend' },
    { id: 'l-2', name: 'Kiểm thử' },
    { id: 'l-3', name: 'Mobile' },
  ]

  it('hiện 2 nhãn đầu, nhãn còn lại gom thành "+1" có tên trong title', () => {
    render(<TaskCardView task={makeTask({ labels })} />)
    expect(screen.getByText('Backend')).toBeInTheDocument()
    expect(screen.getByText('Kiểm thử')).toBeInTheDocument()
    expect(screen.queryByText('Mobile')).not.toBeInTheDocument()
    expect(screen.getByText('+1')).toHaveAttribute('title', 'Mobile')
  })

  it('chip nhãn không xuống dòng (trước đây "Kiểm thử" gãy thành chữ dọc)', () => {
    render(<TaskCardView task={makeTask({ labels })} />)
    expect(screen.getByText('Kiểm thử')).toHaveClass('whitespace-nowrap', 'truncate')
  })

  it('màu chip lấy theo bảng thứ tự nhãn được truyền vào', () => {
    const tones = new Map([
      ['l-1', 0],
      ['l-2', 1],
    ])
    render(<TaskCardView task={makeTask({ labels })} tones={tones} />)
    expect(screen.getByText('Backend')).toHaveClass('bg-label-1-bg')
    expect(screen.getByText('Kiểm thử')).toHaveClass('bg-label-2-bg')
  })

  it('không có nhãn thì không có hàng nhãn', () => {
    render(<TaskCardView task={makeTask({ labels: [] })} />)
    expect(screen.queryByText(/^\+\d/)).not.toBeInTheDocument()
  })
})
