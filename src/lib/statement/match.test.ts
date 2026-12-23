import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, Subscription, Transaction } from '../../types/database'
import { cardView } from '../calculators'
import { buildRows, FLAG_LABEL, importedBefore, normalFromStatement } from './match'
import type { Statement, StatementLine } from './types'

const today = new Date(2026, 11, 20, 12)
const card: CreditCard = {
  id: 'c1', user_id: 'u', bank_name: 'TTB', card_name: 'ttb so fast', last_four_digits: '1234', card_color: '#000', credit_limit: 50000,
  initial_balance: 0, interest_rate: 16, statement_day: 10, due_day: 3, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
const netflix: Subscription = {
  id: 's1', user_id: 'u', card_id: 'c1', service_name: 'Netflix', monthly_amount: 419, billing_day: 15, is_active: true, auto_record: true,
  cycle_months: 1, billed_through: null, kind: 'out', category: 'บิล', category_id: null, start_month: null, created_at: '',
} as unknown as Subscription
const sofa: Installment = { id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'โซฟา', total_amount: 15000, monthly_amount: 1500, total_months: 10, paid_months: 3, created_at: '' }
const line = (over: Partial<StatementLine>): StatementLine => ({ txDate: '2026-12-01', postDate: '2026-12-01', description: 'SHOP', amount: 100, kind: 'purchase', ...over })
const statement = (lines: StatementLine[], total = 0): Statement => ({
  fingerprint: 'fp1', bank: 'ttb', statementDate: '2026-12-10', cards: [{ last4: '1234', previousBalance: null, totalBalance: total, balanceChecks: null, lines }],
})
const tx = (over: Partial<Transaction>): Transaction => ({
  id: crypto.randomUUID(), user_id: 'u', tx_date: new Date(2026, 11, 2, 9).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว',
  amount: 100, payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: null, is_edited: false, metadata: {}, created_at: '', ...over,
})

describe('buildRows', () => {
  const view = (txs: Transaction[] = []) => cardView(card, [sofa], [netflix], txs, today)

  it('ticks purchases, and guesses their category', () => {
    const [row] = buildRows(statement([line({ description: 'GRAB FOOD BANGKOK', amount: 289 })]), [view()], { transactions: [], subscriptions: [netflix], custom: [] })
    expect(row).toMatchObject({ on: true, amount: 289, date: '2026-12-01', category: { category: 'อาหาร' } })
    expect(row.flag).toBeUndefined()
  })

  it('leaves out what the app already counts', () => {
    const rows = buildRows(
      statement([
        line({ description: 'NETFLIX.COM', amount: 419 }),
        line({ description: 'SC IPP PRINCIPLE 1 004/010', amount: 1500, kind: 'installment' }),
        line({ description: 'Payment via ttb touch', amount: -2000, kind: 'payment' }),
        line({ description: 'Cash Back INT Bot', amount: -1.5, kind: 'credit' }),
        line({ description: 'Cash advance via ttb', amount: 5000, kind: 'cash_advance' }),
        line({ description: 'SOME SHOP', amount: 100 }),
      ]),
      [view([tx({})])],
      { transactions: [tx({})], subscriptions: [netflix], custom: [] },
    )
    expect(rows.map((r) => [r.flag, r.flagRef, r.on, r.payment, r.locked])).toEqual([
      ['sub', 'Netflix', false, false, false],
      ['inst', 'โซฟา', false, false, false],
      ['pay', undefined, false, true, false],
      ['credit', undefined, false, false, true],
      ['cash', undefined, false, false, false],
      ['dup', 'ข้าว', false, false, false],
    ])
  })

  it('leaves out a purchase turned into an installment, and its reversal', () => {
    const rows = buildRows(
      statement([
        line({ txDate: '2026-11-15', postDate: '2026-11-16', description: 'SOME TRAVEL', amount: 9000 }),
        line({ txDate: '2026-11-15', postDate: '2026-11-17', description: 'REV-FC PLAN ON DEMAND: SOME TRAVEL', amount: -9000, kind: 'credit' }),
        line({ txDate: '2026-11-15', postDate: '2026-12-01', description: 'FIRST CHOICE PLAN ON DEMAND: SOME TRAVEL', amount: 3000, kind: 'installment', installment: { period: 1, of: 3, part: 'principal' } }),
        // Same amount, another day: a purchase of its own.
        line({ txDate: '2026-11-20', description: 'SOME TRAVEL', amount: 9000 }),
      ]),
      [view()],
      { transactions: [], subscriptions: [], custom: [] },
    )
    expect(rows.map((r) => [r.flag, r.on, r.locked])).toEqual([
      ['converted', false, false],
      ['converted', false, true],
      ['plan', false, false],
      [undefined, true, false],
    ])
    expect(FLAG_LABEL.converted()).toBe('แปลงเป็นผ่อนแล้ว')
    expect(FLAG_LABEL.plan()).toBe('งวดผ่อน ดูด้านบน')
  })

  it('pairs each reversal with one purchase only', () => {
    const buy = line({ txDate: '2026-11-15', description: 'SHOP', amount: 500 })
    const rows = buildRows(
      statement([buy, buy, line({ txDate: '2026-11-15', description: 'REV-FC PLAN ON DEMAND: SHOP', amount: -500, kind: 'credit' })]),
      [view()],
      { transactions: [], subscriptions: [], custom: [] },
    )
    expect(rows.map((r) => r.flag)).toEqual(['converted', undefined, 'converted'])
  })

  it('knows rows imported from the same file', () => {
    const s = statement([line({})])
    const done = tx({ amount: 999, metadata: { statement: { fp: 'fp1', line: '0:0', at: '', period: '' } } })
    expect(importedBefore(s, [done])).toBe(true)
    expect(buildRows(s, [view([done])], { transactions: [done], subscriptions: [], custom: [] })[0]).toMatchObject({ flag: 'done', on: false })
  })
})

describe('normalFromStatement', () => {
  it('takes billed installments out of the balance and adds what came after', () => {
    const s = statement([line({ kind: 'installment', amount: 1500 }), line({ amount: 500 })], 12000)
    const later = tx({ amount: 300, tx_date: new Date(2026, 11, 15, 9).toISOString() })
    const v = cardView(card, [sofa], [], [later], today)
    expect(normalFromStatement(s, 0, v, [later])).toBe(10800)
  })

  it('keeps installments in when the card has none in the app', () => {
    const s = statement([line({ kind: 'installment', amount: 1500 })], 12000)
    expect(normalFromStatement(s, 0, cardView(card, [], [], [], today), [])).toBe(12000)
  })

  it('takes installments out when the import adds the card\'s first installments', () => {
    const s = statement([line({ kind: 'installment', amount: 1500 })], 12000)
    expect(normalFromStatement(s, 0, cardView(card, [], [], [], today), [], true)).toBe(10500)
  })

  it('a payment on the statement day pays the statement; a charge that day is already on it (JJ-58)', () => {
    const s = statement([line({ amount: 500 })], 12000)
    const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString()
    const pay = (date: string) => tx({ type: 'CARD_BILL_PAYMENT', amount: 1000, tx_date: date, payment_method: 'CASH_TRANSFER', metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })
    const v = cardView(card, [], [], [], today)
    expect(normalFromStatement(s, 0, v, [pay(at(10, 0))])).toBe(11000)
    expect(normalFromStatement(s, 0, v, [pay(at(9, 23))])).toBe(12000)
    expect(normalFromStatement(s, 0, v, [tx({ amount: 300, tx_date: at(10, 22) })])).toBe(12000)
  })

  describe('a statement-day payment the statement already prints', () => {
    // Fake: 12,000 owed, 1,000 paid on statement day 10 Dec, posted that day: printed, total 11,000.
    const printedLine = line({ txDate: '2026-12-10', postDate: '2026-12-10', description: 'PAYMENT', amount: -1000, kind: 'payment' })
    const s = statement([printedLine], 11000)
    const pay = (date: string, over: Partial<Transaction> = {}) =>
      tx({ type: 'CARD_BILL_PAYMENT', amount: 1000, tx_date: date, payment_method: 'CASH_TRANSFER', metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } }, ...over })
    const v = cardView(card, [], [], [], today)

    it('A: logged in the app that day too: not subtracted again', () => {
      expect(normalFromStatement(s, 0, v, [pay(new Date(2026, 11, 10, 9).toISOString())])).toBe(11000)
    })

    it('B: re-import, the row saved from this file is skipped', () => {
      const saved = pay(new Date('2026-12-10T12:00:00').toISOString())
      saved.metadata = { ...saved.metadata, statement: { fp: s.fingerprint, line: '0:0', at: '', period: '2026-12-10' } }
      expect(normalFromStatement(s, 0, v, [saved])).toBe(11000)
    })

    it('each printed line matches one app payment; a second one that day and a different amount still count', () => {
      const nine = new Date(2026, 11, 10, 9).toISOString()
      expect(normalFromStatement(s, 0, v, [pay(nine), pay(nine)])).toBe(10000)
      expect(normalFromStatement(s, 0, v, [pay(nine, { amount: 700 })])).toBe(10300)
      // Not printed (posted the next day): still subtracted.
      const nextDay = statement([{ ...printedLine, postDate: '2026-12-11' }], 12000)
      expect(normalFromStatement(nextDay, 0, v, [pay(nine)])).toBe(11000)
    })
  })
})

describe('buildRows: installment plans', () => {
  const plan = [
    line({ description: 'SC IPP PRINCIPLE 0001 006/010', amount: 3000, kind: 'installment', installment: { ref: '0001', period: 6, of: 10, part: 'principal' } }),
    line({ description: 'LOAN INSTALMENT INTEREST', amount: 500, kind: 'installment', installment: { ref: '0001', period: 6, of: 10, part: 'interest' } }),
  ]
  it('points plan lines to the plans section once the card is chosen', () => {
    const rows = buildRows(statement(plan), [cardView(card, [], [], [], today)], { transactions: [], subscriptions: [], custom: [] })
    expect(rows.map((r) => [r.flag, r.on])).toEqual([['plan', false], ['plan', false]])
  })
  it('keeps the old label while no card is chosen', () => {
    expect(buildRows(statement(plan), [null], { transactions: [], subscriptions: [], custom: [] }).map((r) => r.flag)).toEqual(['inst', 'inst'])
  })
})

describe('JJ-21 edge cases: buildRows with plans', () => {
  const data = { transactions: [], subscriptions: [], custom: [] }
  const principal = line({ description: 'PLAN ONE 002/006', amount: 800, kind: 'installment', installment: { ref: 'P1', period: 2, of: 6, part: 'principal' } })

  it('flags an interest line with no principal as an old-style installment row, and a principal-only plan as plan', () => {
    const orphan = line({ description: 'PLAN ONE INT', amount: 40, kind: 'installment', installment: { ref: 'P1', period: 3, of: 6, part: 'interest' } })
    const rows = buildRows(statement([principal, orphan]), [cardView(card, [], [], [], today)], data)
    expect(rows.map((r) => [r.flag, r.on])).toEqual([['plan', false], ['inst', false]])
  })

  it('still ticks ordinary purchases next to plan rows', () => {
    const rows = buildRows(statement([principal, line({ description: 'FAKE CAFE', amount: 90 })]), [cardView(card, [], [], [], today)], data)
    expect(rows.map((r) => [r.flag, r.on])).toEqual([['plan', false], [undefined, true]])
  })

  it('tracksInstallments false keeps the installment lines in the card balance, true takes them out', () => {
    const s = statement([principal], 5000)
    const v = cardView(card, [], [], [], today)
    expect(normalFromStatement(s, 0, v, [], false)).toBe(5000)
    expect(normalFromStatement(s, 0, v, [], true)).toBe(4200)
  })
})
