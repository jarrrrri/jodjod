import { describe, expect, it } from 'vitest'
import { atDayTime } from './format'

describe('atDayTime', () => {
  const date = new Date(2026, 11, 31, 10, 0, 30)

  it('moves only the day, keeping the time to the second', () => {
    expect(atDayTime(date, '2026-12-24', '10:00')).toEqual(new Date(2026, 11, 24, 10, 0, 30))
  })
  it('moves to a shorter month and to another year', () => {
    expect(atDayTime(date, '2026-02-28', '10:00')).toEqual(new Date(2026, 1, 28, 10, 0, 30))
    expect(atDayTime(date, '2027-01-01', '10:00')).toEqual(new Date(2027, 0, 1, 10, 0, 30))
  })
  it('stays on the picked local day just after midnight', () => {
    expect(atDayTime(date, '2026-12-23', '00:05')).toEqual(new Date(2026, 11, 23, 0, 5))
  })
  it('uses noon when the time is cleared, and leaves the original alone', () => {
    expect(atDayTime(date, '2026-12-23', '')).toEqual(new Date(2026, 11, 23, 12, 0))
    expect(date).toEqual(new Date(2026, 11, 31, 10, 0, 30))
  })
})
