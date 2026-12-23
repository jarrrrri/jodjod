import { beforeEach, describe, expect, it } from 'vitest'
import { togglePayHistory, usePayHistoryOpen } from './paymentHistory'

beforeEach(() => usePayHistoryOpen.setState({ open: new Set() }))

describe('payment history expanded state', () => {
  it('is per card and survives switching cards', () => {
    togglePayHistory('A')
    expect(usePayHistoryOpen.getState().open.has('A')).toBe(true)
    expect(usePayHistoryOpen.getState().open.has('B')).toBe(false)
    togglePayHistory('B')
    togglePayHistory('B')
    expect(usePayHistoryOpen.getState().open.has('A')).toBe(true)
    expect(usePayHistoryOpen.getState().open.has('B')).toBe(false)
  })
  it('collapses on a second toggle', () => {
    togglePayHistory('A')
    togglePayHistory('A')
    expect(usePayHistoryOpen.getState().open.has('A')).toBe(false)
  })
})

describe('payment history store (JJ-49 extras)', () => {
  it('starts empty', () => {
    expect(usePayHistoryOpen.getState().open.size).toBe(0)
  })
  it('expanding A does not expand B, and toggle replaces the Set (new reference)', () => {
    const before = usePayHistoryOpen.getState().open
    togglePayHistory('A')
    const after = usePayHistoryOpen.getState().open
    expect(after).not.toBe(before)
    expect(before.size).toBe(0)
    expect([...after]).toEqual(['A'])
  })
  it('is not persisted: no persist API and nothing written to storage', () => {
    const store = usePayHistoryOpen as unknown as { persist?: unknown }
    expect(store.persist).toBeUndefined()
    const writes: string[] = []
    const g = globalThis as unknown as { localStorage?: unknown }
    const prev = g.localStorage
    g.localStorage = { getItem: () => null, setItem: (k: string) => writes.push(k), removeItem: () => {} }
    togglePayHistory('A')
    g.localStorage = prev
    expect(writes).toEqual([])
  })
})
