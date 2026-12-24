import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeSummary } from '../test-data'
import { SummaryCards } from './SummaryCards'

describe('SummaryCards — tỷ lệ tuân thủ', () => {
  it('ghi rõ số việc không hạn vì chúng nằm trong mẫu số', () => {
    render(
      <SummaryCards
        summary={makeSummary({ compliance: { onTime: 12, late: 6, noDue: 2, percent: 60 } })}
      />,
    )
    expect(screen.getByText('12 đúng hạn · 6 trễ · 2 không hạn')).toBeInTheDocument()
    expect(screen.getByText('60%')).toBeInTheDocument()
  })

  it('0% chỉ vì việc xong không đặt hạn: chú thích ngay cạnh số (L9)', () => {
    const { rerender } = render(
      <SummaryCards
        summary={makeSummary({ compliance: { onTime: 0, late: 0, noDue: 1, percent: 0 } })}
      />,
    )
    expect(screen.getByText('việc xong đều không đặt hạn')).toBeInTheDocument()
    rerender(
      <SummaryCards
        summary={makeSummary({ compliance: { onTime: 0, late: 1, noDue: 1, percent: 0 } })}
      />,
    )
    expect(screen.queryByText('việc xong đều không đặt hạn')).not.toBeInTheDocument()
  })

  it('hiện "—" khi chưa có việc Done', () => {
    render(
      <SummaryCards
        summary={makeSummary({ compliance: { onTime: 0, late: 0, noDue: 0, percent: null } })}
      />,
    )
    expect(screen.getByText('0 đúng hạn · 0 trễ · 0 không hạn')).toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
  })
})

describe('SummaryCards — tỷ lệ bị trả lại', () => {
  it('ghi đơn vị là công việc vì server đếm công việc, không đếm lần nghiệm thu', () => {
    render(
      <SummaryCards
        summary={makeSummary({ rework: { rejected: 56, reviewed: 199, percent: 28.1 } })}
      />,
    )
    expect(screen.getByText('56/199 công việc đã qua nghiệm thu')).toBeInTheDocument()
  })
})
