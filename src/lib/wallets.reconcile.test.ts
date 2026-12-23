import { describe, expect, it } from 'vitest'
import { LOAN_CATEGORY, type Account, type Transaction } from '../types/database'
import { monthSpendSplit } from './billingCycle'
import { isSameMonth, monthSummary, round2 } from './calculators'
import { isLoanPayment } from './loans'
import { monthFlowAll } from './wallets'

// JJ-55: "เงินเข้า / ใช้ไป เดือนนี้" on the wallet page (W1) must tell the same story as the monthly
// summary, from the same rows. All names and amounts are made up.
const today = new Date(2026, 11, 20, 12)
const year = today.getFullYear()
const month = today.getMonth()
const inMonth = new Date(2026, 11, 5, 9).toISOString()
const lastMonth = new Date(2026, 10, 28, 9).toISOString()
const nextMonth = new Date(2027, 0, 3, 9).toISOString()

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0 })
const ewallet = wallet({ id: 'ew', kind: 'ewallet', type: 'e-Wallet', name: 'วอลเล็ต', sort_order: 2 })
const savings = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ', sort_order: 3 })
const old = wallet({ id: 'old', name: 'บัญชีเก่า', sort_order: 4, archived_at: '2026-12-10T00:00:00Z' })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'กองทุนรวม', name: 'กองทุน', sort_order: 5 })
const accounts = [main, ewallet, savings, old, fund]

let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `r${++seq}`, user_id: 'u', tx_date: inMonth, type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const income = (amount: number, over: Partial<Transaction> = {}) => tx({ type: 'INCOME', category: 'รายรับ', amount, ...over })
const spend = (amount: number, over: Partial<Transaction> = {}) => tx({ amount, ...over })
const onCard = (amount: number, over: Partial<Transaction> = {}) => spend(amount, { payment_method: 'CREDIT_CARD', card_id: 'cA', ...over })
const bill = (amount: number, over: Partial<Transaction> = {}) => tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, card_id: 'cA', ...over })
const loan = (amount: number, over: Partial<Transaction> = {}) => spend(amount, { category: LOAN_CATEGORY, metadata: { loan_id: 'L1' }, ...over })
const move = (amount: number, from: string, to: string) =>
  tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount, account_id: from, to_account_id: to, metadata: { transfer: 'wallet' } })
const invest = (amount: number, kind: 'deposit' | 'withdraw') =>
  tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount, account_id: 'fund', metadata: { transfer: kind } })

/**
 * The summary side, written from the JJ-50 / JJ-53 definitions and not from W1:
 * เงินเข้า = `monthSummary().income` with no "รอเข้า"; จ่ายสด/โอน = `monthSpendSplit().cash` (loan
 * payments left out); box-3 cash part = card bill payments + loan payments paid from a wallet.
 */
function summarySide(rows: Transaction[]) {
  const first = new Date(year, month, 1)
  const list = rows.filter((t) => isSameMonth(new Date(t.tx_date), first))
  const sum = (xs: Transaction[]) => round2(xs.reduce((n, t) => n + t.amount, 0))
  const cash = monthSpendSplit(rows, [], year, month, today).cash
  const bills = sum(list.filter((t) => t.type === 'CARD_BILL_PAYMENT'))
  const loans = sum(list.filter((t) => isLoanPayment(t) && t.payment_method === 'CASH_TRANSFER'))
  return { in: monthSummary(rows, year, month, today).income, cash, box3Cash: round2(bills + loans), out: round2(cash + bills + loans) }
}

/** The shared fixture: the ticket's month, with every kind of row W1 must leave out or count. */
const fixture = [
  // Cash / transfer spending ฿5,000 from wallets: default (no account_id), e-wallet, deleted wallet.
  spend(3000),
  spend(1500, { account_id: 'ew' }),
  spend(500, { account_id: 'old' }),
  // Card A bill ฿10,000 from the default wallet, loan installment ฿6,200 from the e-wallet.
  bill(10000),
  loan(6200, { account_id: 'ew' }),
  // Income ฿2,000 with no wallet set.
  income(2000),
  // Never in W1 nor in จ่ายสด/โอน / box-3 cash: card spending, a loan payment put on a card,
  // moves between wallets, investment deposits and withdrawals.
  onCard(4321),
  loan(999, { payment_method: 'CREDIT_CARD', card_id: 'cA' }),
  move(700, 'main', 'save'),
  invest(800, 'deposit'),
  invest(300, 'withdraw'),
  // Other months.
  income(9999, { tx_date: lastMonth }),
  spend(8888, { tx_date: lastMonth }),
  bill(7777, { tx_date: nextMonth }),
  loan(6666, { tx_date: nextMonth }),
]

describe('JJ-55 W1 month flow reconciles with the monthly summary', () => {
  const w1 = monthFlowAll(accounts, fixture, today)
  const summary = summarySide(fixture)

  it('เงินออก ฿21,200 = จ่ายสด/โอน ฿5,000 + box-3 cash part ฿16,200', () => {
    expect(summary).toMatchObject({ cash: 5000, box3Cash: 16200, out: 21200 })
    expect(w1.out).toBe(21200)
    expect(w1.out).toBe(summary.out)
  })

  it('เงินเข้า ฿2,000 with no wallet set = summary เงินเข้า ฿2,000', () => {
    expect(summary.in).toBe(2000)
    expect(w1.in).toBe(2000)
    expect(w1.in).toBe(summary.in)
  })

  it('moves between wallets stay under "transfer", on neither side', () => {
    expect(w1.transfer).toBe(700)
  })

  it('a bill paid from a deleted (archived) wallet still counts on both sides', () => {
    const rows = [bill(1234, { account_id: 'old' }), income(50, { account_id: 'old' })]
    const s = summarySide(rows)
    expect(monthFlowAll(accounts, rows, today)).toMatchObject({ in: s.in, out: s.out })
    expect(s).toMatchObject({ in: 50, out: 1234 })
  })

  it('every row of the fixture alone still matches (no row counted on one side only)', () => {
    for (const row of fixture) {
      const s = summarySide([row])
      expect({ id: row.id, ...monthFlowAll(accounts, [row], today) }).toMatchObject({ id: row.id, in: s.in, out: s.out })
    }
  })

  it('JJ-43: rows imported from a bank statement (account_id set on the default wallet too) still match', () => {
    const statement = { fp: 'fp-fake', line: 'k', at: '', period: '2026-12-15' }
    const rows = fixture.map((t) =>
      t.type === 'TRANSFER' || t.payment_method === 'CREDIT_CARD' ? t : { ...t, account_id: t.account_id ?? 'main', metadata: { ...t.metadata, statement } },
    )
    expect(monthFlowAll(accounts, rows, today)).toMatchObject({ in: w1.in, out: w1.out, transfer: w1.transfer })
    expect(monthFlowAll(accounts, rows, today)).toMatchObject({ in: summarySide(rows).in, out: summarySide(rows).out })
  })

  it('a different month matches too', () => {
    const nov = new Date(2026, 10, 15, 12)
    const flow = monthFlowAll(accounts, fixture, nov)
    const novRows = fixture.filter((t) => isSameMonth(new Date(t.tx_date), nov))
    expect(flow).toMatchObject({ in: 9999, out: 8888 })
    expect(novRows.filter((t) => t.type === 'INCOME').reduce((n, t) => n + t.amount, 0)).toBe(flow.in)
    expect(monthSpendSplit(fixture, [], 2026, 10, today).cash).toBe(flow.out)
  })

  // Rows the app never writes, so they can't match: W1 only counts money in a wallet it knows.
  it('cannot match (documented): a row naming an investment account counts in the summary, not in W1', () => {
    const rows = [income(400, { account_id: 'fund' }), spend(300, { account_id: 'fund' })]
    expect(summarySide(rows)).toMatchObject({ in: 400, out: 300 })
    expect(monthFlowAll(accounts, rows, today)).toMatchObject({ in: 0, out: 0 })
  })

  it('cannot match (documented): a row naming a wallet no longer in the accounts counts in the summary, not in W1', () => {
    const rows = [income(400, { account_id: 'gone' }), bill(300, { account_id: 'gone' })]
    expect(summarySide(rows)).toMatchObject({ in: 400, out: 300 })
    expect(monthFlowAll(accounts, rows, today)).toMatchObject({ in: 0, out: 0 })
  })
})
