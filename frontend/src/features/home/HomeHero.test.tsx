import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { messages } from '@/shared/lib/messages'
import { tipOfDay, weekdayMessage } from './greeting'
import { HomeHero } from './HomeHero'

const t = messages.home

describe('weekdayMessage (giờ Việt Nam)', () => {
  it('thứ Hai → câu đầu tuần', () => {
    // 14/12/2026 là thứ Hai; 03:00Z = 10:00 giờ VN
    expect(weekdayMessage(new Date('2026-12-14T03:00:00Z'))).toBe(t.weekday.monday)
  })

  it('thứ Tư → câu giữa tuần', () => {
    expect(weekdayMessage(new Date('2026-12-16T03:00:00Z'))).toBe(t.weekday.midweek)
  })

  it('thứ Sáu → nhắc log giờ', () => {
    expect(weekdayMessage(new Date('2026-12-18T03:00:00Z'))).toBe(t.weekday.friday)
  })

  it('Chủ nhật → câu cuối tuần', () => {
    expect(weekdayMessage(new Date('2026-12-20T03:00:00Z'))).toBe(t.weekday.weekend)
  })

  it('tính theo giờ VN chứ không theo UTC', () => {
    // 13/12 18:00Z (Chủ nhật UTC) = 14/12 01:00 giờ VN (thứ Hai)
    expect(weekdayMessage(new Date('2026-12-13T18:00:00Z'))).toBe(t.weekday.monday)
  })
})

describe('tipOfDay', () => {
  it('ngày cố định chọn đúng mẹo theo ngày trong năm', () => {
    expect(tipOfDay('admin', new Date('2026-01-01T05:00:00Z'))).toBe(t.tips.admin[0])
    expect(tipOfDay('admin', new Date('2026-01-02T05:00:00Z'))).toBe(t.tips.admin[1])
  })

  it('giữ nguyên mẹo trong cả ngày (giờ VN)', () => {
    const morning = tipOfDay('member', new Date('2026-12-15T00:30:00Z')) // 07:30 VN
    const night = tipOfDay('member', new Date('2026-12-15T16:30:00Z')) // 23:30 VN
    expect(night).toBe(morning)
  })
})

function renderHero(pendingAccounts?: number) {
  return render(
    <MemoryRouter>
      <HomeHero name="Nguyễn Thị Hạnh" role="admin" pendingAccounts={pendingAccounts} />
    </MemoryRouter>,
  )
}

describe('HomeHero — dòng "Cần chú ý"', () => {
  it('ẩn khi không có tài khoản chờ kích hoạt', () => {
    renderHero(0)
    expect(screen.queryByText(new RegExp(t.attention))).not.toBeInTheDocument()
  })

  it('hiện kèm liên kết lọc tài khoản chờ kích hoạt', () => {
    renderHero(3)
    const link = screen.getByRole('link', { name: t.pendingActivation('3') })
    expect(link).toHaveAttribute('href', '/admin/users?status=pending')
  })
})
