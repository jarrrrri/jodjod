import { describe, expect, it } from 'vitest'
import { cycleView } from '../../lib/billingCycle'
import { allocatePayment, cardView } from '../../lib/calculators'
import type { CreditCard, Transaction } from '../../types/database'
import { askText, billAmount, billToAsk, leftLabel, paidInFullLine } from './billAsk'

// Fake data only, from the JJ-50 worked example. Months are 0-based: 11 = December.
const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number, y = 2026) => new Date(y, m, day, 12).toISOString()
const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
} as Transaction)
const charge = (cardId: string, amount: number, date: string) => tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId })
const pay = (cardId: string, amount: number, date: string) =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: date, card_id: cardId, metadata: { payment: { pay_type: 'full', installment_amount: 0, installments: [] } } })

const A = card({ id: 'A', card_name: 'A', statement_day: 3, due_day: 23, initial_balance: 9300 })
const B = card({ id: 'B', card_name: 'B', statement_day: 24, due_day: 10, credit_limit: 30000 })
const C = card({ id: 'C', card_name: 'C', statement_day: 10, due_day: 25, credit_limit: 20000 })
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
]
const views = (rows: Transaction[], today = TODAY, cards = [A, B, C]) => cards.map((c) => cycleView(cardView(c, [], [], rows, today), rows, today))
const viewOf = (id: string, rows: Transaction[], today = TODAY) => views(rows, today).find((v) => v.card.id === id)!

describe('leftLabel', () => {
  it('is whole baht with ~', () => {
    expect(leftLabel(25800)).toBe('~฿25,800')
    expect(leftLabel(25800.6)).toBe('~฿25,801')
    expect(leftLabel(0)).toBe('~฿0')
  })
  it('puts a minus sign after ~ when negative', () => expect(leftLabel(-1200.4)).toBe('~−฿1,200'))
})

describe('billAmount', () => {
  it('has ~ only when the bill is an estimate', () => {
    expect(billAmount({ exact: false }, 10000)).toBe('~฿10,000')
    expect(billAmount({ exact: true }, 10000.5)).toBe('฿10,000.50')
  })
})

describe('billToAsk', () => {
  it('asks about A, due in 3 days (worked example)', () => {
    const ask = billToAsk(views(example))
    expect(ask?.card.id).toBe('A')
    expect(askText(ask!)).toBe('บิล A ~฿10,000 ครบ 23 ธ.ค. (อีก 3 วัน) จ่ายแล้วหรือยัง?')
  })

  it('does not ask 4 days or more before the due date', () => {
    expect(billToAsk(views(example, new Date(2026, 11, 19, 12)))).toBeUndefined()
  })

  it('says "วันนี้" on the due date', () => {
    expect(askText(billToAsk(views(example, new Date(2026, 11, 23, 9)))!)).toContain('ครบ 23 ธ.ค. (วันนี้)')
  })

  it('asks about what is left after a part-payment', () => {
    const ask = billToAsk(views([...example, pay('A', 4000, at(11, 18))]))
    expect(ask?.due).toBe(6000)
    expect(askText(ask!)).toContain('~฿6,000')
  })

  it('stops asking once the bill is paid in full', () => {
    expect(billToAsk(views([...example, pay('A', 10000, at(11, 20))]))).toBeUndefined()
  })

  it('keeps asking, in neutral words, when overdue until the next statement date', () => {
    const late = billToAsk(views(example, new Date(2026, 11, 27, 12)))
    expect(late?.card.id).toBe('A')
    expect(late?.state).toBe('overdue')
    expect(askText(late!)).toBe('บิล A ~฿10,000 (ครบไปเมื่อ 23 ธ.ค.) จ่ายแล้วหรือยัง?')
    // 3 Jan: A's next statement; the unpaid amount is part of the new bill, due 23 Jan.
    expect(billToAsk(views(example, new Date(2027, 0, 3, 12)))).toBeUndefined()
  })

  it('asks about the nearest due date first, then the next one', () => {
    // D: same bill shape as A but due on the 21st.
    const D = card({ id: 'D', card_name: 'D', statement_day: 1, due_day: 21, initial_balance: 500 })
    const rows = [...example]
    const both = [A, D].map((c) => cycleView(cardView(c, [], [], rows, TODAY), rows, TODAY))
    expect(billToAsk(both)?.card.id).toBe('D')
    const paid = [...rows, pay('D', 500, at(11, 20))]
    expect(billToAsk([A, D].map((c) => cycleView(cardView(c, [], [], paid, TODAY), paid, TODAY)))?.card.id).toBe('A')
  })

  it('never asks with no card, or for a card with no bill', () => {
    expect(billToAsk([])).toBeUndefined()
    expect(billToAsk(views(example).filter((v) => v.card.id === 'C'))).toBeUndefined()
  })
})

describe('paidInFullLine', () => {
  it('names the bill month and spending this cycle under the payment that paid it off', () => {
    const p = pay('A', 10000, at(11, 20))
    const rows = [...example, p]
    expect(paidInFullLine(p, views(rows), rows)).toBe('บิล ธ.ค. จ่ายครบแล้ว · ยอดรูดรอบนี้ ~฿1,800 ยังไม่ต้องจ่าย')
  })

  it('shows only under the latest payment of the cycle', () => {
    const first = pay('A', 4000, at(11, 18))
    const second = pay('A', 6000, at(11, 20))
    const rows = [...example, first, second]
    expect(paidInFullLine(first, views(rows), rows)).toBeNull()
    expect(paidInFullLine(second, views(rows), rows)).toContain('จ่ายครบแล้ว')
  })

  it('is not shown while part of the bill is left', () => {
    const p = pay('A', 4000, at(11, 18))
    const rows = [...example, p]
    expect(paidInFullLine(p, views(rows), rows)).toBeNull()
  })

  it('lowers spending this cycle by an overpayment', () => {
    const p = pay('A', 11000, at(11, 20))
    const rows = [...example, p]
    expect(paidInFullLine(p, views(rows), rows)).toContain('ยอดรูดรอบนี้ ~฿800')
  })

  it('is not shown for a payment of an earlier cycle, or of a deleted card', () => {
    // B was paid on 8 Dec for its 24 Nov bill; on 25 Dec that bill is gone.
    const old = example.find((t) => t.type === 'CARD_BILL_PAYMENT')!
    expect(paidInFullLine(old, views(example, new Date(2026, 11, 25, 12)), example)).toBeNull()
    expect(paidInFullLine(pay('X', 100, at(11, 20)), views(example), example)).toBeNull()
  })

  it('B: paid on 8 Dec, so its payment row says so on 20 Dec', () => {
    const p = example.find((t) => t.type === 'CARD_BILL_PAYMENT')!
    expect(paidInFullLine(p, views(example), example)).toBe('บิล พ.ย. จ่ายครบแล้ว · ยอดรูดรอบนี้ ~฿2,500 ยังไม่ต้องจ่าย')
  })
})

describe('pay in full from the chat', () => {
  it('uses the same allocation as PaySheet "เต็มบิล" for what is left', () => {
    const v = viewOf('A', [...example, pay('A', 4000, at(11, 18))])
    expect(allocatePayment(v.card, v.due, 'full')).toEqual({ pay_type: 'full', installment_amount: 0, installments: [] })
  })
})
