import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types/database'
import { sortPayments } from './paymentHistory'

const tx = (id: string, tx_date: string, created_at = ''): Transaction => ({ id, tx_date, created_at }) as Transaction

describe('sortPayments', () => {
  it('puts the newest tx_date first without mutating the input', () => {
    const input = [tx('a', '2026-12-01T10:00:00'), tx('b', '2026-12-05T10:00:00'), tx('c', '2026-12-03T10:00:00')]
    expect(sortPayments(input).map((t) => t.id)).toEqual(['b', 'c', 'a'])
    expect(input.map((t) => t.id)).toEqual(['a', 'b', 'c'])
  })
  it('breaks ties by created_at desc, then id desc', () => {
    const d = '2026-12-05T10:00:00'
    const input = [tx('a', d, '1'), tx('b', d, '2'), tx('c', d, '2')]
    expect(sortPayments(input).map((t) => t.id)).toEqual(['c', 'b', 'a'])
  })
  it('returns an empty copy for an empty list', () => {
    const input: Transaction[] = []
    const out = sortPayments(input)
    expect(out).toEqual([])
    expect(out).not.toBe(input)
  })
  it('keeps a single payment and returns a new array', () => {
    const input = [tx('a', '2026-12-05T10:00:00')]
    const out = sortPayments(input)
    expect(out).toEqual(input)
    expect(out).not.toBe(input)
  })
  it('is stable and deterministic with identical tx_date and created_at (id desc)', () => {
    const d = '2026-12-05T10:00:00'
    const a = [tx('a', d, 'x'), tx('c', d, 'x'), tx('b', d, 'x')]
    const b = [...a].reverse()
    expect(sortPayments(a).map((t) => t.id)).toEqual(['c', 'b', 'a'])
    expect(sortPayments(b).map((t) => t.id)).toEqual(['c', 'b', 'a'])
  })
  it('orders by time of day on the same date', () => {
    const input = [tx('a', '2026-12-05T08:00:00'), tx('b', '2026-12-05T21:30:00'), tx('c', '2026-12-05T12:00:00')]
    expect(sortPayments(input).map((t) => t.id)).toEqual(['b', 'c', 'a'])
  })
  it('handles month and year rollover and day 31', () => {
    const input = [tx('a', '2026-12-31T23:59:00'), tx('b', '2027-01-01T00:01:00'), tx('c', '2026-12-01T00:00:00')]
    expect(sortPayments(input).map((t) => t.id)).toEqual(['b', 'a', 'c'])
  })
  it('prefers tx_date over created_at', () => {
    const input = [tx('old', '2026-12-01T10:00:00', '2026-12-30'), tx('new', '2026-12-09T10:00:00', '2026-12-02')]
    expect(sortPayments(input).map((t) => t.id)).toEqual(['new', 'old'])
  })
  it('keeps the same object references (no cloning of rows)', () => {
    const a = tx('a', '2026-12-01T10:00:00')
    expect(sortPayments([a])[0]).toBe(a)
  })
})
