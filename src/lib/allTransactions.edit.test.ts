// JJ-81: what the list shows after an edit, a delete or a rolled-back save. Fake data only.
import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types/database'
import { allTransactions, neighborId } from './allTransactions'

const TODAY = new Date(2026, 11, 20, 12)
const at = (day: number, h = 12, m = 11) => new Date(2026, m, day, h).toISOString()
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 'x', user_id: 'u', tx_date: at(20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const a = tx({ id: 'a', tx_date: at(20, 15), amount: 100 })
const b = tx({ id: 'b', tx_date: at(20, 9), amount: 50 })
const c = tx({ id: 'c', tx_date: at(18), amount: 70 })
const list = (rows: Transaction[]) => allTransactions(rows, 2026, 11, TODAY)

describe('list after an edit', () => {
  it('a new amount updates the row, day total and totals', () => {
    const d = list([{ ...a, amount: 400 }, b, c])
    expect(d.expense).toBe(520)
    expect(d.days[0].expense).toBe(450)
  })
  it('a new day moves the row; another month drops it', () => {
    expect(list([{ ...a, tx_date: at(18, 18) }, b, c]).days.map((g) => g.rows.length)).toEqual([1, 2])
    expect(list([{ ...a, tx_date: at(5, 12, 10) }, b, c]).count).toBe(2)
  })
  it('delete removes the row and empty days; the last row gives an empty month', () => {
    expect(list([a, b]).days).toHaveLength(1)
    expect(list([]).count).toBe(0)
  })
  it('a rolled-back save shows the old row again', () => {
    expect(list([a, b, c]).expense).toBe(220)
  })
})

describe('neighborId', () => {
  it('picks the next row, else the previous, else null', () => {
    const days = list([a, b, c]).days
    expect(neighborId(days, 'a')).toBe('b')
    expect(neighborId(days, 'c')).toBe('b')
    expect(neighborId(days, 'zz')).toBeNull()
    expect(neighborId(list([a]).days, 'a')).toBeNull()
  })
})
