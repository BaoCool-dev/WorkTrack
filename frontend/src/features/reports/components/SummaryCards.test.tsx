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
