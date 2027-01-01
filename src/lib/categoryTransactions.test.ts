import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types/database'
import { categoryKey, categoryTransactions } from './categoryTransactions'

let n = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`,
  user_id: 'u',
  tx_date: new Date(2026, 11, 10, 12).toISOString(),
  type: 'EXPENSE',
  category: 'อื่นๆ',
  category_id: null,
  item_title: 'x',
  amount: 100,
  payment_method: 'CASH_TRANSFER',
  card_id: null,
  card_name_snapshot: null,
  account_id: null,
  is_edited: false,
  metadata: {},
  created_at: '',
  ...over,
})

const year = 2026
const month = 11
const today = new Date(2026, 11, 20)

describe('categoryKey', () => {
  it('uses the own category id when set, else the built-in name', () => {
    expect(categoryKey({ category: 'อื่นๆ', category_id: 'c1' })).toBe('c1')
    expect(categoryKey({ category: 'อาหาร', category_id: null })).toBe('อาหาร')
  })
})

describe('categoryTransactions', () => {
  it('keeps own-category and อื่นๆ rows apart', () => {
    const A = tx({ id: 'A', category: 'อื่นๆ', category_id: 'c1', amount: 300 })
    const B = tx({ id: 'B', category: 'อื่นๆ', category_id: null, amount: 100 })
    const own = categoryTransactions([A, B], year, month, today, { category: 'อื่นๆ', category_id: 'c1' })
    expect(own.amount).toBe(300)
    expect(own.count).toBe(1)
    expect(own.percent).toBe(75)
    expect(own.days.flatMap((d) => d.rows).map((r) => r.id)).toEqual(['A'])

    const builtIn = categoryTransactions([A, B], year, month, today, { category: 'อื่นๆ', category_id: null })
    expect(builtIn.amount).toBe(100)
    expect(builtIn.count).toBe(1)
    expect(builtIn.percent).toBe(25)
    expect(builtIn.days.flatMap((d) => d.rows).map((r) => r.id)).toEqual(['B'])
  })

  it('leaves out loan, card bill, transfer and income rows', () => {
    const rows = [
      tx({ category: 'อาหาร', amount: 200 }),
      tx({ category: 'อาหาร', amount: 500, metadata: { loan_id: 'L1' } }),
      tx({ category: 'อาหาร', type: 'CARD_BILL_PAYMENT', amount: 900 }),
      tx({ category: 'อาหาร', type: 'TRANSFER', amount: 50 }),
      tx({ category: 'อาหาร', type: 'INCOME', amount: 1000 }),
    ]
    const r = categoryTransactions(rows, year, month, today, { category: 'อาหาร', category_id: null })
    expect(r.amount).toBe(200)
    expect(r.count).toBe(1)
    expect(r.percent).toBe(100)
    expect(r.days.flatMap((d) => d.rows)).toHaveLength(1)
  })

  it('returns zeros for an empty month, never NaN', () => {
    const other = tx({ category: 'อาหาร', tx_date: new Date(2026, 10, 5, 12).toISOString() })
    const r = categoryTransactions([other], year, month, today, { category: 'อาหาร', category_id: null })
    expect(r.amount).toBe(0)
    expect(r.count).toBe(0)
    expect(r.percent).toBe(0)
    expect(r.days).toHaveLength(0)
    expect(Number.isNaN(r.percent)).toBe(false)

    const empty = categoryTransactions([], year, month, today, { category: 'อาหาร', category_id: null })
    expect(empty.percent).toBe(0)
  })

  it('lists days newest first', () => {
    const rows = [
      tx({ category: 'อาหาร', tx_date: new Date(2026, 11, 3, 12).toISOString() }),
      tx({ category: 'อาหาร', tx_date: new Date(2026, 11, 15, 12).toISOString() }),
    ]
    const r = categoryTransactions(rows, year, month, today, { category: 'อาหาร', category_id: null })
    expect(r.days[0].date.getDate()).toBe(15)
    expect(r.days[1].date.getDate()).toBe(3)
  })
})
