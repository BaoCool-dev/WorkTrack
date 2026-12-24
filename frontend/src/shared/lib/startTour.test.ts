import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Giả lập driver.js: không vẽ lớp phủ thật trong jsdom, chỉ ghi lại cấu hình được truyền vào.
const driverMock = vi.hoisted(() => vi.fn())
vi.mock('driver.js', () => ({ driver: driverMock }))
vi.mock('driver.js/dist/driver.css', () => ({}))

import { messages } from './messages'
import { startTour, type TourStep } from './startTour'

const steps: TourStep[] = [
  { target: 'a', title: 'Bước A', description: 'Mô tả A' },
  { target: 'missing', title: 'Bước thiếu', description: 'Không có trên trang' },
  { target: 'b', title: 'Bước B', description: 'Mô tả B' },
]

function fakeDriver() {
  const d = { drive: vi.fn(), destroy: vi.fn(), isActive: vi.fn(() => true) }
  driverMock.mockReturnValue(d)
  return d
}

interface PassedConfig {
  steps: { element: string; popover: { title: string; description: string } }[]
  onDestroyed: () => void
  [key: string]: unknown
}
const passedConfig = () => driverMock.mock.calls[0]?.[0] as PassedConfig

beforeEach(() => {
  driverMock.mockReset()
  document.body.innerHTML = '<div data-tour="a"></div><div data-tour="b"></div>'
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('startTour — bọc driver.js', () => {
  it('lọc bước không có phần tử, cấu hình đúng chữ tiếng Việt rồi chạy', async () => {
    const d = fakeDriver()
    const result = await startTour(steps)
    expect(result.status).toBe('started')
    const cfg = passedConfig()
    expect(cfg.steps.map((s) => s.element)).toEqual(['[data-tour="a"]', '[data-tour="b"]'])
    expect(cfg.steps[0]?.popover).toEqual({ title: 'Bước A', description: 'Mô tả A' })
    expect(cfg).toMatchObject({
      skipMissingElement: true,
      disableActiveInteraction: true,
      showProgress: true,
      progressText: '{{current}}/{{total}}',
      nextBtnText: 'Tiếp',
      prevBtnText: 'Quay lại',
      doneBtnText: 'Xong',
      closeBtnLabel: 'Đóng',
      popoverClass: 'wt-tour',
      animate: true,
    })
    expect(messages.guide.tour.next).toBe('Tiếp')
    expect(d.drive).toHaveBeenCalledOnce()
  })

  it('không còn bước nào có phần tử → không chạy driver', async () => {
    document.body.innerHTML = ''
    expect(await startTour(steps)).toEqual({ status: 'empty' })
    expect(driverMock).not.toHaveBeenCalled()
  })

  it('người dùng bật giảm chuyển động → animate false', async () => {
    fakeDriver()
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }))
    await startTour(steps)
    expect(passedConfig().animate).toBe(false)
  })

  it('destroy() đóng tour đang chạy; đóng xong gọi onClosed', async () => {
    const d = fakeDriver()
    const onClosed = vi.fn()
    const result = await startTour(steps, { onClosed })
    if (result.status !== 'started') throw new Error('tour chưa chạy')
    result.handle.destroy()
    expect(d.destroy).toHaveBeenCalledOnce()
    passedConfig().onDestroyed()
    expect(onClosed).toHaveBeenCalledOnce()
  })

  it('canStart trả false (vừa mở hộp thoại lúc đang tải) → bỏ qua, không vẽ', async () => {
    expect(await startTour(steps, { canStart: () => false })).toEqual({ status: 'skipped' })
    expect(driverMock).not.toHaveBeenCalled()
  })

  it('tải driver.js lỗi → trả failed, không ném lỗi ra trang', async () => {
    vi.resetModules()
    vi.doMock('driver.js', () => {
      throw new Error('Failed to fetch dynamically imported module')
    })
    const fresh = await import('./startTour')
    await expect(fresh.startTour(steps)).resolves.toEqual({ status: 'failed' })
    vi.doUnmock('driver.js')
  })
})
