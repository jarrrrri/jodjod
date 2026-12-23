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
