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
})
