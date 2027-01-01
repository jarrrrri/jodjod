// JJ-79. Fake data only.
import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types/database'
import { allTransactions, dayTitle, dayTotalsText, daysForLimit, filterRows, groupByDay, howPaid, kindSign, kindWord, pickedTotals, pickedTotalsText, reopensDebt, txKind, type TxKind } from './allTransactions'
import { monthSummary } from './calculators'

const TODAY = new Date(2026, 11, 20, 12)
const at = (day: number, h = 12, min = 0, m = 11) => new Date(2026, m, day, h, min).toISOString()
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const fmt = (n: number) => `฿${n}`

describe('txKind', () => {
  it('names every type', () => {
    expect(txKind(tx({}))).toBe('expense')
    expect(txKind(tx({ type: 'INCOME' }))).toBe('income')
    expect(txKind(tx({ metadata: { loan_id: 'l' } }))).toBe('loan')
    expect(txKind(tx({ type: 'CARD_BILL_PAYMENT' }))).toBe('billPayment')
    expect(txKind(tx({ type: 'TRANSFER', metadata: { transfer: 'deposit' } }))).toBe('deposit')
    expect(txKind(tx({ type: 'TRANSFER', metadata: { transfer: 'withdraw' } }))).toBe('withdraw')
    expect(txKind(tx({ type: 'TRANSFER', metadata: { transfer: 'wallet' } }))).toBe('wallet')
  })
  it('signs and words', () => {
    const kinds: TxKind[] = ['income', 'withdraw', 'deposit', 'wallet', 'expense', 'loan', 'billPayment']
    expect(kinds.map(kindSign)).toEqual(['+', '+', '−', '', '−', '', ''])
    expect(kindWord('income')).toBe('รับ')
    expect(kindWord('expense')).toBe('จ่าย')
    expect(kindWord('loan')).toBe('ไม่นับเป็นรายจ่าย')
  })
})

describe('howPaid', () => {
  it('income, card, cash and a deleted card', () => {
    expect(howPaid(tx({ type: 'INCOME' }))).toBe('เข้าบัญชี')
    expect(howPaid(tx({ payment_method: 'CREDIT_CARD', card_name_snapshot: 'Fake Card' }))).toBe('Fake Card')
    expect(howPaid(tx({ payment_method: 'CREDIT_CARD', card_name_snapshot: null }))).toBe('บัตร')
    expect(howPaid(tx({ payment_method: 'CREDIT_CARD', card_name_snapshot: '  ' }))).toBe('บัตร')
    expect(howPaid(tx({}))).toBe('โอน/เงินสด')
  })
})

describe('groupByDay', () => {
  const rows = [
    tx({ id: 'a', tx_date: at(18, 9), amount: 50 }),
    tx({ id: 'b', tx_date: at(20, 8), amount: 10 }),
    tx({ id: 'c', tx_date: at(20, 15), amount: 20 }),
    tx({ id: 'd', tx_date: at(20, 15), amount: 5, created_at: '2026-12-20T09:00:00Z' }),
    tx({ id: 'e', tx_date: at(20, 15), type: 'INCOME', amount: 1000, created_at: '2026-12-20T10:00:00Z' }),
    tx({ id: 'f', tx_date: at(18, 20), type: 'CARD_BILL_PAYMENT', amount: 999 }),
  ]
  const { days } = allTransactions(rows, 2026, 11, TODAY)
  it('latest day first, newest time first, ties by created_at', () => {
    expect(days.map((d) => d.rows.map((r) => r.id))).toEqual([['e', 'd', 'c', 'b'], ['f', 'a']])
  })
  it('day totals ignore bill payments', () => {
    expect(days.map((d) => [d.expense, d.income])).toEqual([[35, 1000], [50, 0]])
    expect(dayTotalsText(days[0], fmt)).toBe('จ่าย ฿35 · รับ ฿1000')
    expect(dayTotalsText({ expense: 0, income: 0 }, fmt)).toBe('')
    expect(dayTotalsText(days[1], fmt)).toBe('จ่าย ฿50')
  })
  it('weekday title', () => {
    expect(dayTitle(new Date(2026, 11, 20))).toBe('อาทิตย์ที่ 20 ธ.ค.')
  })
  it('a future-dated row is on top', () => {
    const g = groupByDay(allTransactions([...rows, tx({ tx_date: at(28) })], 2026, 11, TODAY).rows)
    expect(g[0].date.getDate()).toBe(28)
  })
  it('first days for a limit', () => {
    expect(daysForLimit(days, 1)).toBe(1)
    expect(daysForLimit(days, 5)).toBe(2)
    expect(daysForLimit([], 5)).toBe(0)
  })
})

describe('month totals', () => {
  const rows = [
    tx({ amount: 120.5 }),
    tx({ amount: 300, payment_method: 'CREDIT_CARD', card_name_snapshot: 'Fake Card' }),
    tx({ type: 'INCOME', amount: 5000 }),
    tx({ type: 'CARD_BILL_PAYMENT', amount: 700 }),
    tx({ amount: 6200, metadata: { loan_id: 'l' } }),
    tx({ type: 'TRANSFER', amount: 1000, metadata: { transfer: 'deposit' } }),
    tx({ type: 'TRANSFER', amount: 400, metadata: { transfer: 'wallet' } }),
    tx({ amount: 77, tx_date: at(5, 12, 0, 10) }),
  ]
  it('equal monthSummary; count is every row of the month', () => {
    const r = allTransactions(rows, 2026, 11, TODAY)
    const s = monthSummary(rows, 2026, 11, TODAY)
    expect(r.income).toBe(s.income)
    expect(r.expense).toBe(s.expense)
    expect(r.expense).toBe(420.5)
    expect(r.count).toBe(7)
  })
  it('empty month', () => {
    expect(allTransactions(rows, 2026, 8, TODAY)).toMatchObject({ income: 0, expense: 0, count: 0, days: [] })
  })
})

describe('filter chips (JJ-80)', () => {
  const rows = [
    tx({ amount: 120 }),
    tx({ type: 'INCOME', amount: 5000, tx_date: at(19) }),
    tx({ type: 'CARD_BILL_PAYMENT', amount: 700 }),
    tx({ amount: 6200, metadata: { loan_id: 'l' } }),
    tx({ type: 'TRANSFER', amount: 1000, metadata: { transfer: 'deposit' } }),
    tx({ type: 'TRANSFER', amount: 50, metadata: { transfer: 'withdraw' } }),
    tx({ type: 'TRANSFER', amount: 400, metadata: { transfer: 'wallet' } }),
  ]
  const kinds = (f: Parameters<typeof filterRows>[1]) => filterRows(rows, f).map(txKind)
  it('all keeps every row', () => expect(filterRows(rows, 'all')).toHaveLength(7))
  it('expense / income', () => {
    expect(kinds('expense')).toEqual(['expense'])
    expect(kinds('income')).toEqual(['income'])
  })
  it('other = bill payment, loan, savings, wallet', () => {
    expect(kinds('other')).toEqual(['billPayment', 'loan', 'deposit', 'withdraw', 'wallet'])
  })
  it('days without matching rows are hidden; totals unchanged', () => {
    const r = allTransactions(rows, 2026, 11, TODAY, 'expense')
    expect(r.days).toHaveLength(1)
    expect(dayTotalsText(r.days[0], fmt)).toBe('จ่าย ฿120')
    expect(r.count).toBe(7)
    expect(r.income).toBe(5000)
    expect(allTransactions(rows, 2026, 11, TODAY, 'income').days.map((d) => dayTotalsText(d, fmt))).toEqual(['รับ ฿5000'])
    expect(allTransactions(rows, 2026, 11, TODAY, 'other').days.map((d) => dayTotalsText(d, fmt))).toEqual([''])
  })
  it('empty result', () => {
    expect(allTransactions([tx({})], 2026, 11, TODAY, 'income').days).toEqual([])
  })
})

describe('reopensDebt (JJ-171)', () => {
  it('expense and income do not reopen debt', () => {
    expect(reopensDebt([tx({}), tx({ type: 'INCOME' })])).toBe(false)
  })
  it('card bill payment reopens debt', () => {
    expect(reopensDebt([tx({}), tx({ type: 'CARD_BILL_PAYMENT' })])).toBe(true)
  })
  it('loan payment reopens debt', () => {
    expect(reopensDebt([tx({ metadata: { loan_id: 'l1' } })])).toBe(true)
  })
  it('mixed selection with a card bill payment reopens debt', () => {
    expect(reopensDebt([tx({ type: 'CARD_BILL_PAYMENT' }), tx({ metadata: { loan_id: 'l1' } })])).toBe(true)
  })
  it('wallet transfer does not reopen debt', () => {
    expect(reopensDebt([tx({ type: 'TRANSFER', metadata: { transfer: 'wallet' } })])).toBe(false)
  })
  it('empty selection does not reopen debt', () => {
    expect(reopensDebt([])).toBe(false)
  })
})

describe('pickedTotals (JJ-171)', () => {
  it('splits as the filter chips do (ticket example)', () => {
    const rows = [tx({ amount: 100.1 }), tx({ amount: 200.2 }), tx({ type: 'INCOME', amount: 1000 }), tx({ type: 'CARD_BILL_PAYMENT', amount: 500 }), tx({ amount: 250.5, metadata: { loan_id: 'l1' } })]
    const s = pickedTotals(rows)
    expect(s).toEqual({ expense: 300.3, income: 1000, other: 750.5 })
    expect(pickedTotalsText(s, fmt)).toBe('จ่าย ฿300.3 · รับ ฿1000 · ชำระบัตร/โอนเก็บ ฿750.5')
  })
  it('rounds float sums', () => {
    expect(pickedTotals([tx({ amount: 0.1 }), tx({ amount: 0.2 })]).expense).toBe(0.3)
  })
  it('counts deposit, withdraw and wallet moves as the third group', () => {
    const t = (transfer: string) => tx({ type: 'TRANSFER', amount: 10, metadata: { transfer } as Transaction['metadata'] })
    expect(pickedTotals([t('deposit'), t('withdraw'), t('wallet')])).toEqual({ expense: 0, income: 0, other: 30 })
  })
  it('leaves zero groups out and is empty for no rows', () => {
    expect(pickedTotalsText(pickedTotals([tx({ type: 'INCOME', amount: 500 }), tx({ amount: 284 })]), fmt)).toBe('จ่าย ฿284 · รับ ฿500')
    expect(pickedTotals([])).toEqual({ expense: 0, income: 0, other: 0 })
    expect(pickedTotalsText(pickedTotals([]), fmt)).toBe('')
  })
})
