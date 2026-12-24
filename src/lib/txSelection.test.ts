import { describe, expect, it } from 'vitest'
import { allPicked, pickedRows, toggleAll, toggleId } from './txSelection'

const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

describe('JJ-100 select mode', () => {
  it('toggleId ticks and unticks without changing the old set', () => {
    const none = new Set<string>()
    const one = toggleId(none, 'a')
    expect([...one]).toEqual(['a'])
    expect(none.size).toBe(0)
    expect(toggleId(one, 'a').size).toBe(0)
  })

  it('"เลือกทั้งหมด" ticks every row, then "ไม่เลือกเลย" none', () => {
    const all = toggleAll(new Set(['b']), rows)
    expect(allPicked(all, rows)).toBe(true)
    expect(toggleAll(all, rows).size).toBe(0)
  })

  it('an empty list is never all picked', () => {
    expect(allPicked(new Set(), [])).toBe(false)
  })

  it('pickedRows keeps list order and drops ids no longer in the list', () => {
    expect(pickedRows(new Set(['c', 'gone', 'a']), rows)).toEqual([{ id: 'a' }, { id: 'c' }])
    expect(allPicked(new Set(['a', 'b', 'gone']), rows)).toBe(false)
  })
})
