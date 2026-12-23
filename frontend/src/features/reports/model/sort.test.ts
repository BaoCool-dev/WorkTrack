import { describe, expect, it } from 'vitest'
import { makeSummary } from '../test-data'
import { byDeviation, compareOnTime } from './sort'
import type { AssigneeReport } from './types'

function person(name: string, deviationMinutes: number): AssigneeReport {
  const base = makeSummary()
  return {
    userId: name,
    name,
    creditedStoryPoints: 0,
    summary: { ...base, hours: { ...base.hours, deviationMinutes } },
  }
}

describe('compareOnTime', () => {
  it('tăng dần, null ở cuối', () => {
    const xs: (number | null)[] = [90, null, 40, 0, null, 70]
    expect([...xs].sort(compareOnTime)).toEqual([0, 40, 70, 90, null, null])
  })
})

describe('byDeviation', () => {
  it('xếp theo |độ lệch| giảm dần, thiếu giờ cũng tính', () => {
    const rows = [person('An', 30), person('Bình', -240), person('Chi', 120), person('Dũng', 0)]
    expect(byDeviation(rows).map((r) => r.name)).toEqual(['Bình', 'Chi', 'An', 'Dũng'])
    // Không đổi mảng gốc.
    expect(rows[0]?.name).toBe('An')
  })
})
