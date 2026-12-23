import { act, renderHook } from '@testing-library/react'
import { createRef } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { StartTourOptions, TourResult } from '@/shared/lib/startTour'

const startTourMock = vi.hoisted(() => vi.fn())
vi.mock('@/shared/lib/startTour', () => ({ startTour: startTourMock }))

import { useGuideTour } from './useGuideTour'

const STEPS = [{ target: 'x', title: 'X', description: 'x' }]

function setup() {
  const button = document.createElement('button')
  document.body.append(button)
  const ref = createRef<HTMLButtonElement>()
  ;(ref as { current: HTMLButtonElement | null }).current = button
  const view = renderHook(() => useGuideTour(ref))
  return { view, button }
}

beforeEach(() => {
  startTourMock.mockReset()
  document.body.innerHTML = ''
})

describe('useGuideTour', () => {
  it('tải lỗi hoặc không còn bước nào → gọi onUnavailable để mở lại panel', async () => {
    for (const status of ['failed', 'empty'] as const) {
      startTourMock.mockResolvedValueOnce({ status } satisfies TourResult)
      const { view } = setup()
      const onUnavailable = vi.fn()
      await act(() => view.result.current(STEPS, onUnavailable))
      expect(onUnavailable).toHaveBeenCalledOnce()
      view.unmount()
    }
  })

  it('onStarted chỉ gọi khi tour đã hiện; bị bỏ qua thì không gọi gì', async () => {
    const onUnavailable = vi.fn()
    const onStarted = vi.fn()
    const { view } = setup()
    for (const status of ['skipped', 'failed'] as const) {
      startTourMock.mockResolvedValueOnce({ status } satisfies TourResult)
      await act(() => view.result.current(STEPS, onUnavailable, { onStarted }))
      expect(onStarted).not.toHaveBeenCalled()
    }
    expect(onUnavailable).toHaveBeenCalledOnce()
    startTourMock.mockResolvedValueOnce({ status: 'started', handle: { destroy: vi.fn() } })
    await act(() => view.result.current(STEPS, onUnavailable, { onStarted }))
    expect(onStarted).toHaveBeenCalledOnce()
  })

  it('gỡ component (rời trang) → destroy tour đang chạy', async () => {
    const destroy = vi.fn()
    startTourMock.mockResolvedValue({ status: 'started', handle: { destroy } })
    const { view } = setup()
    await act(() => view.result.current(STEPS, vi.fn()))
    expect(destroy).not.toHaveBeenCalled()
    view.unmount()
    expect(destroy).toHaveBeenCalledOnce()
  })

  it('rời trang khi driver.js còn đang tải → tour vừa mở bị đóng ngay', async () => {
    const destroy = vi.fn()
    let resolve: (r: TourResult) => void = () => {}
    startTourMock.mockReturnValue(
      new Promise<TourResult>((r) => {
        resolve = r
      }),
    )
    const { view } = setup()
    const pending = view.result.current(STEPS, vi.fn())
    view.unmount()
    resolve({ status: 'started', handle: { destroy } })
    await pending
    expect(destroy).toHaveBeenCalledOnce()
  })

  it('tour đóng → trả focus về nút "?"', async () => {
    let opts: StartTourOptions = {}
    startTourMock.mockImplementation((_s: unknown, o: StartTourOptions) => {
      opts = o
      return Promise.resolve({ status: 'started', handle: { destroy: vi.fn() } })
    })
    const { view, button } = setup()
    await act(() => view.result.current(STEPS, vi.fn()))
    expect(button).not.toHaveFocus()
    opts.onClosed?.()
    expect(button).toHaveFocus()
  })
})
