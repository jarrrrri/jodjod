import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, Transaction } from '../types/database'
import { allCardsSummary } from './allCardsSummary'
import { cycleView } from './billingCycle'
import { cardView } from './calculators'

// Fake data only: the JJ-50 worked example, today 20 Dec 2569. Months are 0-based.
const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number, y = 2026) => new Date(y, m, day, 12).toISOString()
const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (cardId: string, amount: number, date: string) => tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId })
const pay = (cardId: string, amount: number, date: string) =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: date, card_id: cardId, metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })

const A = card({ id: 'A', card_name: 'A', statement_day: 3, due_day: 23, initial_balance: 9300 })
const B = card({ id: 'B', card_name: 'B', statement_day: 24, due_day: 10, credit_limit: 30000 })
const C = card({ id: 'C', card_name: 'C', statement_day: 10, due_day: 25, credit_limit: 20000, created_at: at(11, 18) })
const example: Transaction[] = [
  charge('A', 400, at(11, 1)),
  charge('A', 300, at(11, 3)),
  charge('A', 1000, at(11, 4)),
  charge('A', 800, at(11, 20)),
  charge('B', 3000, at(10, 10)),
  pay('B', 3000, at(11, 8)),
  charge('B', 1000, at(11, 5)),
  charge('B', 1500, at(11, 15)),
  charge('C', 400, at(11, 19)),
  tx({ amount: 3000, tx_date: at(11, 2) }),
  tx({ amount: 2000, tx_date: at(11, 12) }),
]
const views = (cards: CreditCard[], rows: Transaction[], today = TODAY, insts: Installment[] = []) =>
  cards.map((c) => cycleView(cardView(c, insts, [], rows, today), rows, today))
const names = (list: { card: { id: string } }[]) => list.map((v) => v.card.id)

describe('allCardsSummary, worked example', () => {
  const s = allCardsSummary(views([A, B, C], example), example, 2026, 11, TODAY)

  it('(ก) ฿10,000 still to pay, 1 card, due 23 Dec; next 23 Dec ฿10,000', () => {
    expect(s.toPay).toEqual({ total: 10000, count: 1, firstDue: new Date(2026, 11, 23), lastDue: new Date(2026, 11, 23), next: { date: new Date(2026, 11, 23), amount: 10000 } })
  })
  it('(ข) 5,000 / 700 / 0 / ~4,700, total ฿10,400', () => {
    expect(s.split).toEqual({ cash: 5000, billed: 700, installments: 0, unbilled: 4700, total: 10400 })
  })
  it('(ค) B (paid, 10 Dec) then A (23 Dec, ฿10,000 in 3 days); C has no bill', () => {
    expect(names(s.bills)).toEqual(['B', 'A'])
    expect(s.bills[0]).toMatchObject({ state: 'paid', dueDate: new Date(2026, 11, 10) })
    expect(s.bills[1]).toMatchObject({ state: 'unpaid', due: 10000, dueIn: 3, exact: false })
  })
  it('(ง) B 24 Dec ~2,500 → A 3 Jan ~1,800 → C 10 Jan ~400', () => {
    expect(s.nextStatements.map((v) => [v.card.id, v.nextStatementDate, v.cycleSpend, v.nextDueDate])).toEqual([
      ['B', new Date(2026, 11, 24), 2500, new Date(2027, 0, 10)],
      ['A', new Date(2027, 0, 3), 1800, new Date(2027, 0, 23)],
      ['C', new Date(2027, 0, 10), 400, new Date(2027, 0, 25)],
    ])
  })
  it('(จ) per card this month, most first; รวมทุกใบ = billed + installments + unbilled', () => {
    expect(s.perCard.map((r) => [r.view.card.id, r.spend])).toEqual([
      ['A', 2500],
      ['B', 2500],
      ['C', 400],
    ])
    expect(s.perCardTotal).toBe(s.split.billed + s.split.installments + s.split.unbilled)
  })
  it('each card\'s "ต้องจ่าย" is the cycle view\'s due (same as carousel and detail)', () => {
    const vA = views([A], example)[0]
    expect(s.perCard.find((r) => r.view.card.id === 'A')!.view.due).toBe(vA.due)
  })
  it('is the current month', () => expect(s.isCurrent).toBe(true))
})

describe('allCardsSummary, edge cases', () => {
  it('every bill paid: nothing to pay, no next bill', () => {
    const rows = [...example, pay('A', 10000, at(11, 19))]
    const s = allCardsSummary(views([A, B, C], rows), rows, 2026, 11, TODAY)
    expect(s.toPay).toMatchObject({ total: 0, count: 0, firstDue: null, lastDue: null, next: null })
    expect(s.bills.every((v) => v.state === 'paid')).toBe(true)
  })

  it('overdue bill sorts first in (ค)', () => {
    const late = new Date(2026, 11, 24, 12)
    const D = card({ id: 'D', statement_day: 1, due_day: 15, initial_balance: 2000 })
    const s = allCardsSummary(views([A, D], example, late), example, 2026, 11, late)
    expect(names(s.bills)).toEqual(['D', 'A'])
    expect(s.bills[0]).toMatchObject({ state: 'overdue', dueIn: -9 })
  })

  it('two cards due the same day: next bill adds both', () => {
    const D = card({ id: 'D', statement_day: 3, due_day: 23, initial_balance: 500 })
    const s = allCardsSummary(views([A, D], example), example, 2026, 11, TODAY)
    expect(s.toPay).toMatchObject({ total: 10500, count: 2, next: { date: new Date(2026, 11, 23), amount: 10500 } })
  })

  it('bills on different days: range first–last, next is the nearest', () => {
    const D = card({ id: 'D', statement_day: 15, due_day: 5, initial_balance: 700 })
    const s = allCardsSummary(views([A, D], example), example, 2026, 11, TODAY)
    expect(s.toPay).toMatchObject({ count: 2, firstDue: new Date(2026, 11, 23), lastDue: new Date(2027, 0, 5), next: { amount: 10000 } })
  })

  it('a deleted card (not in the views) leaves every section', () => {
    const rows = example.filter((t) => t.card_id !== 'A')
    const s = allCardsSummary(views([B, C], rows), rows, 2026, 11, TODAY)
    expect(names(s.bills)).toEqual(['B'])
    expect(names(s.nextStatements)).toEqual(['B', 'C'])
    expect(s.toPay.total).toBe(0)
  })

  it('no cards: empty lists', () => {
    const s = allCardsSummary([], example, 2026, 11, TODAY)
    expect(s).toMatchObject({ bills: [], nextStatements: [], perCard: [], perCardTotal: 0 })
    expect(s.split.cash).toBe(5000)
  })

  it('past month: not current, no unbilled part; per card is that month only', () => {
    const s = allCardsSummary(views([A, B, C], example), example, 2026, 10, TODAY)
    expect(s.isCurrent).toBe(false)
    expect(s.split).toMatchObject({ unbilled: 0, billed: 3000 })
    expect(s.perCard.map((r) => [r.view.card.id, r.spend])).toEqual([
      ['B', 3000],
      ['A', 0],
      ['C', 0],
    ])
  })

  it('installment periods billed this month count in the card\'s spend', () => {
    const plan: Installment = { id: 'i1', user_id: 'u', card_id: 'A', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '' }
    const rows = example.filter((t) => t.card_id !== 'B' && t.card_id !== 'C')
    const s = allCardsSummary(views([A], rows, TODAY, [plan]), rows, 2026, 11, TODAY)
    expect(s.split.installments).toBe(3500)
    expect(s.perCard[0].spend).toBe(2500 + 3500)
    expect(s.perCardTotal).toBe(s.split.billed + s.split.installments + s.split.unbilled)
  })
})
