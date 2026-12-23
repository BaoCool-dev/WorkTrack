import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { messages } from '@/shared/lib/messages'
import { HoursLevelMark } from './HoursLevelMark'

const t = messages.kanban.hoursLevel

describe('HoursLevelMark', () => {
  it('mặc định chỉ có ký hiệu, nhãn nằm ở aria-label', () => {
    render(<HoursLevelMark level="warn" labelled />)
    expect(screen.getByRole('img', { name: t.warn })).toBeInTheDocument()
    expect(screen.queryByText(t.warn)).not.toBeInTheDocument()
  })

  it('showText hiện chữ mức cạnh ký hiệu, không xuống dòng', () => {
    render(<HoursLevelMark level="bad" labelled showText />)
    const text = screen.getByText(t.bad)
    expect(text).toHaveClass('whitespace-nowrap')
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
