import {
  formatDate,
  formatDateRange,
  formatHours,
  formatMinutesAsHours,
  formatNumber,
  formatTimestampDate,
  overdueDays,
  shortName,
} from './format'

describe('formatNumber', () => {
  it('dùng dấu chấm phân cách hàng nghìn kiểu vi-VN', () => {
    expect(formatNumber(5480)).toBe('5.480')
    expect(formatNumber(0)).toBe('0')
  })
})

describe('formatDate', () => {
  it('đổi YYYY-MM-DD sang dd/mm/yyyy, không lệch múi giờ', () => {
    expect(formatDate('2026-12-01')).toBe('01/12/2026')
    expect(formatDate('2027-01-31')).toBe('31/01/2027')
  })
  it('trả null khi trống hoặc sai định dạng', () => {
    expect(formatDate(null)).toBeNull()
    expect(formatDate('')).toBeNull()
    expect(formatDate('01/12/2026')).toBeNull()
  })
})

describe('formatTimestampDate', () => {
  it('định dạng mốc thời gian ISO theo kiểu dd/mm/yyyy', () => {
    expect(formatTimestampDate('2026-11-20T05:00:00Z')).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
  })
})

describe('formatHours', () => {
  it('giờ nguyên và thập phân dấu phẩy, tối đa 1 chữ số', () => {
    expect(formatHours(16)).toBe('16h')
    expect(formatHours(14.5)).toBe('14,5h')
    expect(formatHours(1.25)).toBe('1,3h')
    expect(formatHours(0)).toBe('0h')
  })
  it('đổi phút sang giờ', () => {
    expect(formatMinutesAsHours(960)).toBe('16h')
    expect(formatMinutesAsHours(870)).toBe('14,5h')
  })
})

describe('overdueDays (CF-06)', () => {
  // Giữa trưa giờ máy để không lệch ngày dù chạy ở múi giờ nào.
  const now = new Date(2026, 11, 13, 12, 0, 0)

  it('đúng ngày hạn và trước hạn không tính là quá hạn', () => {
    expect(overdueDays('2026-12-13', now)).toBe(0)
    expect(overdueDays('2026-12-20', now)).toBe(0)
  })

  it('đếm số ngày đã qua hạn, kể cả qua năm', () => {
    expect(overdueDays('2026-12-12', now)).toBe(1)
    expect(overdueDays('2026-11-30', now)).toBe(13)
    expect(overdueDays('2025-12-13', now)).toBe(365)
  })

  it('không có hạn hoặc sai định dạng → 0', () => {
    expect(overdueDays(null, now)).toBe(0)
    expect(overdueDays('13/12/2026', now)).toBe(0)
  })
})

describe('shortName', () => {
  it('lấy 2 từ cuối (tên lót + tên) khi họ tên từ 3 từ trở lên', () => {
    expect(shortName('Nguyễn Thị Hạnh')).toBe('Thị Hạnh')
    expect(shortName('Tôn Nữ Thị Minh Châu')).toBe('Minh Châu')
  })
  it('giữ nguyên tên 1–2 từ', () => {
    expect(shortName('Hạnh')).toBe('Hạnh')
    expect(shortName('Lê Bảo')).toBe('Lê Bảo')
  })
  it('gộp khoảng trắng thừa', () => {
    expect(shortName('  Nguyễn   Thị  Hạnh ')).toBe('Thị Hạnh')
  })
})

describe('formatDateRange', () => {
  it('cùng năm thì chỉ ghi năm ở đầu cuối, khác năm ghi đủ hai đầu', () => {
    expect(formatDateRange('2026-11-03', '2026-11-16')).toBe('03/11 – 16/11/2026')
    expect(formatDateRange('2026-12-28', '2027-01-10')).toBe('28/12/2026 – 10/01/2027')
    expect(formatDateRange('2026-12-01', '2026-12-01')).toBe('01/12 – 01/12/2026')
  })
  it('một đầu sai định dạng → null', () => {
    expect(formatDateRange('', '2026-11-16')).toBeNull()
    expect(formatDateRange('2026-11-03', 'x')).toBeNull()
  })
})
