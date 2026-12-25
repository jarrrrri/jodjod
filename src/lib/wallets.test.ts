import { describe, expect, it } from 'vitest'
import type { Account, Transaction } from '../types/database'
import { cashSummary, monthSummary, round2 } from './calculators'
import { accountBalance, baseFor } from './accounts'
import {
  checkSpend,
  monthFlowAll,
  walletBalance,
  walletColor,
  walletGroups,
  walletMonthFlow,
  walletMonthTransfers,
  walletOf,
  transferEffect,
  walletsTotal,
  WALLET_COLORS,
  WALLET_DEFAULTS,
  WALLET_KIND_LABEL,
  nextDefaultWallet,
} from './wallets'

// All names and amounts are made up.
const today = new Date(2026, 11, 20, 12)
const lastMonth = new Date(2026, 10, 10, 12)

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0 })
const savings = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ', sort_order: 2 })
const ewallet = wallet({ id: 'ew', kind: 'ewallet', type: 'e-Wallet', name: 'วอลเล็ต', sort_order: 3 })
const cash = wallet({ id: 'cash', kind: 'cash', type: 'เงินสด', name: 'เงินสด', sort_order: 4 })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'กองทุนรวม', name: 'กองทุน', sort_order: 5 })

let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: today.toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const income = (amount: number, over: Partial<Transaction> = {}) => tx({ type: 'INCOME', category: 'รายรับ', amount, ...over })
const spend = (amount: number, over: Partial<Transaction> = {}) => tx({ amount, ...over })
const bill = (amount: number, over: Partial<Transaction> = {}) => tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, card_id: 'c1', ...over })
const move = (amount: number, from: string | null, to: string | null, over: Partial<Transaction> = {}) =>
  tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount, account_id: from, to_account_id: to, metadata: { transfer: 'wallet' }, ...over })
const deposit = (amount: number, account: string | null, over: Partial<Transaction> = {}) =>
  tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount, account_id: account, metadata: { transfer: 'deposit' }, ...over })
const withdraw = (amount: number, account: string | null, over: Partial<Transaction> = {}) =>
  tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount, account_id: account, metadata: { transfer: 'withdraw' }, ...over })
const onCard = (amount: number) => spend(amount, { payment_method: 'CREDIT_CARD', card_id: 'c1' })

describe('walletBalance', () => {
  it('adds cash income and takes away cash spending of its own rows', () => {
    const list = [income(3000, { account_id: 'ew' }), spend(500, { account_id: 'ew' }), income(999), spend(999, { account_id: 'cash' })]
    expect(walletBalance({ ...ewallet, base_amount: 100 }, list)).toBe(2600)
  })
  it('counts rows with no wallet as the default wallet’s', () => {
    const list = [income(3000), spend(500), bill(1200), income(50, { account_id: 'ew' })]
    expect(walletBalance(main, list)).toBe(1300)
    expect(walletBalance(ewallet, list)).toBe(50)
  })
  it('takes a bill payment from the row’s wallet', () => {
    expect(walletBalance(ewallet, [bill(700, { account_id: 'ew' })])).toBe(-700)
    expect(walletBalance(main, [bill(700, { account_id: 'ew' })])).toBe(0)
  })
  it('ignores card spending and card income', () => {
    const list = [onCard(900), income(200, { payment_method: 'CREDIT_CARD', card_id: 'c1' })]
    expect(walletBalance(main, list)).toBe(0)
  })
  it('moves money between wallets', () => {
    const list = [move(400, 'ew', 'cash')]
    expect(walletBalance(ewallet, list)).toBe(-400)
    expect(walletBalance(cash, list)).toBe(400)
    expect(walletBalance(main, list)).toBe(0)
  })
  it('takes a wallet transfer with no source from the default wallet', () => {
    expect(walletBalance(main, [move(400, null, 'cash')])).toBe(-400)
  })
  it('only takes money out when the wallet it went to is gone', () => {
    const list = [move(400, 'ew', null)]
    expect(walletBalance(ewallet, list)).toBe(-400)
    expect(walletBalance(main, list)).toBe(0)
  })
  it('moves deposits and withdrawals between the default wallet and the account', () => {
    const list = [deposit(5000, 'save'), withdraw(1000, 'save')]
    expect(walletBalance(main, list)).toBe(-4000)
    expect(walletBalance(savings, list)).toBe(4000)
  })
  it('counts a deposit or withdrawal of a deleted account on the default wallet only', () => {
    expect(walletBalance(main, [deposit(5000, null)])).toBe(-5000)
    expect(walletBalance(main, [withdraw(1000, null)])).toBe(1000)
    expect(walletBalance(main, [deposit(5000, null), withdraw(1000, null)])).toBe(-4000)
  })
  it('counts deposits into investments out of the default wallet', () => {
    expect(walletBalance(main, [deposit(2000, 'fund')])).toBe(-2000)
  })
  it('is never the balance of an investment', () => {
    expect(walletBalance({ ...fund, base_amount: 10 }, [deposit(2000, 'fund')])).toBe(10)
  })
  it('is the example of the ticket: ฿28,450', () => {
    const start = { ...main, base_amount: 42000 }
    const list = [income(3000), spend(61), spend(890), spend(599), spend(5500), move(5000, 'main', 'save'), move(1500, 'main', 'ew'), move(3000, 'main', 'cash')]
    expect(walletBalance(start, list)).toBe(28450)
    const wallets = [start, savings, ewallet, cash]
    const before = walletsTotal(wallets, list.filter((t) => t.metadata.transfer !== 'wallet'))
    expect(walletsTotal(wallets, list)).toBe(before)
    expect(before).toBe(37950)
  })
})

describe('the default wallet against the old cash left', () => {
  // Made-up history over three months: income, cash spending, card spending, bill payments,
  // deposits and withdrawals, some of them into accounts deleted since.
  const months = [new Date(2026, 9, 15, 12), lastMonth, today]
  const history = months.flatMap((d, i) => {
    const at = { tx_date: d.toISOString() }
    return [
      income(30000 + i * 1000, at),
      spend(450 + i, at),
      spend(1200, at),
      onCard(2500),
      bill(3000 + i * 10, at),
      deposit(5000, 'save', at),
      withdraw(800 + i, 'save', at),
      deposit(1000, i === 1 ? null : 'fund', at),
      withdraw(300, i === 2 ? null : 'fund', at),
    ]
  })
  it('equals the cash left of every month added up', () => {
    const cashLeft = months.reduce((n, d) => n + cashSummary(history, [], d).cashLeft, 0)
    expect(walletBalance(main, history)).toBe(Math.round(cashLeft * 100) / 100)
    expect(walletBalance(main, history)).toBe(64320)
  })
})

describe('wallet transfers in the summaries', () => {
  it('are neither income nor spending, nor savings', () => {
    const list = [income(1000), spend(100), move(500, 'main', 'ew'), deposit(200, 'save')]
    const month = monthSummary(list, 2026, 11, today)
    expect(month).toMatchObject({ income: 1000, expense: 100, transferred: 200 })
    expect(cashSummary(list, [], today).cashLeft).toBe(700)
  })
})

describe('walletMonthFlow', () => {
  it('adds up money in and out this month, transfers left out', () => {
    const list = [income(3000), spend(200), bill(300), income(999, { tx_date: lastMonth.toISOString() }), move(500, 'main', 'ew'), deposit(100, 'save'), onCard(50)]
    expect(walletMonthFlow(main, list, today)).toEqual({ in: 3000, out: 500 })
    expect(walletMonthFlow(ewallet, list, today)).toEqual({ in: 0, out: 0 })
  })
})

describe('walletsTotal', () => {
  it('adds every wallet, savings included, investments not', () => {
    const list = [income(1000), move(300, 'main', 'save'), deposit(200, 'fund')]
    expect(walletsTotal([{ ...main, base_amount: 100 }, { ...savings, base_amount: 50 }, { ...fund, base_amount: 5000 }], list)).toBe(950)
  })
})

describe('monthFlowAll', () => {
  it('adds up all wallets and the money moved between them this month', () => {
    const list = [income(1000), income(200, { account_id: 'ew' }), spend(300, { account_id: 'cash' }), move(500, 'main', 'ew'), move(70, 'ew', 'cash', { tx_date: lastMonth.toISOString() })]
    expect(monthFlowAll([main, ewallet, cash, fund], list, today)).toEqual({ in: 1200, out: 300, transfer: 500 })
  })
})

describe('walletOf', () => {
  const wallets = [main, ewallet, cash, savings, fund]
  it('finds the wallet of a row, the default one when it has none', () => {
    expect(walletOf(spend(1, { account_id: 'ew' }), wallets)?.id).toBe('ew')
    expect(walletOf(spend(1), wallets)?.id).toBe('main')
    expect(walletOf(bill(1), wallets)?.id).toBe('main')
    expect(walletOf(move(1, 'cash', 'ew'), wallets)?.id).toBe('cash')
  })
  it('gives deposits and withdrawals to the default wallet', () => {
    expect(walletOf(deposit(1, 'save'), wallets)?.id).toBe('main')
    expect(walletOf(withdraw(1, 'fund'), wallets)?.id).toBe('main')
  })
  it('has none for card spending, investments or deleted wallets', () => {
    expect(walletOf(onCard(1), wallets)).toBeUndefined()
    expect(walletOf(spend(1, { account_id: 'fund' }), wallets)).toBeUndefined()
    expect(walletOf(spend(1, { account_id: 'gone' }), wallets)).toBeUndefined()
  })
})

describe('walletGroups', () => {
  it('splits spending wallets from savings, in order, without investments', () => {
    const groups = walletGroups([savings, cash, fund, ewallet, main])
    expect(groups.map((g) => [g.label, g.wallets.map((w) => w.id)])).toEqual([
      ['กระเป๋าใช้จ่าย', ['main', 'ew', 'cash']],
      ['เงินเก็บ', ['save']],
    ])
  })

  it('JJ-39: the default wallet is first in its group, the others stay in sort_order', () => {
    const second = { ...ewallet, is_default: true }
    const first = { ...main, is_default: false }
    expect(walletGroups([savings, cash, fund, second, first])[0].wallets.map((w) => w.id)).toEqual(['ew', 'main', 'cash'])
    const saveDefault = { ...savings, is_default: true }
    const groups = walletGroups([saveDefault, cash, { ...main, is_default: false }])
    expect(groups.map((g) => g.wallets.map((w) => w.id))).toEqual([['main', 'cash'], ['save']])
  })

  it('JJ-39: nextDefaultWallet still gives the first by sort_order after the default is removed', () => {
    const accounts = [{ ...ewallet, is_default: true }, main, cash, savings].map((a) => ({ ...a, is_default: a.id === 'ew' }))
    expect(nextDefaultWallet(accounts, 'ew')?.id).toBe('main')
  })
})

describe('checkSpend', () => {
  const list = [income(1000)]
  it('allows up to the balance', () => {
    expect(checkSpend(main, 1000, list)).toEqual({ status: 'ok' })
  })
  it('stops more than the balance', () => {
    expect(checkSpend(main, 1000.5, list)).toEqual({ status: 'short', balance: 1000, message: 'ยอดใน บัญชีหลัก มีแค่ ฿1,000' })
  })
  it('allows it with a warning when the wallet is below zero already', () => {
    expect(checkSpend(main, 50, [spend(1200)])).toEqual({
      status: 'negative',
      balance: -1200,
      message: 'ยอดใน บัญชีหลัก ติดลบอยู่ ฿1,200 ลองแก้ยอดยกมาให้ตรงกับยอดจริง',
    })
  })
})

describe('wallet constants', () => {
  it('has a label and defaults for every kind, and 6 colours', () => {
    expect(WALLET_KIND_LABEL).toEqual({ bank: 'บัญชีธนาคาร', ewallet: 'e-Wallet', cash: 'เงินสด', save: 'บัญชีเงินเก็บ' })
    expect(WALLET_COLORS).toHaveLength(6)
    expect(WALLET_DEFAULTS.save).toEqual({ color: 3, showInChat: false })
    expect(walletColor({ color: 9 })).toBe(WALLET_COLORS[0])
  })
})

describe('accountBalance of a savings wallet', () => {
  it('is its walletBalance', () => {
    const list = [deposit(5000, 'save'), withdraw(1000, 'save'), move(300, 'main', 'save'), move(100, 'save', 'cash'), spend(50, { account_id: 'save' })]
    const s = { ...savings, base_amount: 2000 }
    expect(accountBalance(s, list)).toBe(walletBalance(s, list))
    expect(accountBalance(s, list)).toBe(6150)
    expect(accountBalance({ ...s, base_amount: baseFor(10000, s, list) }, list)).toBe(10000)
  })
  it('of an investment leaves wallet transfers out', () => {
    expect(accountBalance({ ...fund, base_amount: 100 }, [deposit(2000, 'fund'), withdraw(500, 'fund'), move(1, 'fund', 'main')])).toBe(1600)
  })
})

// ---- Edge cases (tester) ---------------------------------------------------------------------------------

describe('rows with no account_id', () => {
  const wallets = [main, ewallet, cash, savings]
  it('belong to the default wallet only, whatever the type', () => {
    const list = [income(500), spend(120), bill(80), income(7, { payment_method: 'CREDIT_CARD', card_id: 'c1' })]
    expect(walletBalance(main, list)).toBe(300)
    for (const w of [ewallet, cash, savings]) expect(walletBalance(w, list)).toBe(0)
    expect(walletsTotal(wallets, list)).toBe(300)
  })
  it('are the default wallet’s when the row is a deposit or withdrawal of a deleted account, and nobody else’s', () => {
    const list = [deposit(900, null), withdraw(400, null)]
    expect(walletBalance(main, list)).toBe(-500)
    for (const w of [ewallet, cash, savings]) expect(walletBalance(w, list)).toBe(0)
    // the money that left the default wallet is in no wallet any more
    expect(walletsTotal(wallets, list)).toBe(-500)
  })
  it('count a bill payment with no wallet as the default wallet’s, and with a wallet as that wallet’s only', () => {
    expect(walletBalance(main, [bill(10)])).toBe(-10)
    expect(walletBalance(main, [bill(10, { account_id: 'cash' })])).toBe(0)
    expect(walletBalance(cash, [bill(10, { account_id: 'cash' })])).toBe(-10)
  })
})

describe('a TRANSFER with no metadata.transfer', () => {
  // Old rows always had one, but metadata is free-form jsonb.
  const bare = (amount: number, account: string | null) => tx({ type: 'TRANSFER', amount, account_id: account, metadata: {} })
  it('reads as a deposit', () => {
    expect(walletBalance(main, [bare(300, 'save')])).toBe(-300)
    expect(walletBalance(savings, [bare(300, 'save')])).toBe(300)
    expect(walletBalance(main, [bare(300, null)])).toBe(-300)
  })
  it('belongs to the default wallet in walletOf', () => {
    expect(walletOf(bare(1, 'save'), [main, savings])?.id).toBe('main')
  })
  it('is not a wallet move in the monthly flow or the transfer total', () => {
    expect(monthFlowAll([main, savings], [bare(300, 'save')], today)).toEqual({ in: 0, out: 0, transfer: 0 })
  })
})

describe('amounts', () => {
  it('keeps satang exact: 0.1 + 0.2 is 0.3', () => {
    expect(walletBalance({ ...main, base_amount: 0.1 }, [income(0.2)])).toBe(0.3)
    expect(walletBalance(main, [income(0.1), income(0.2)])).toBe(0.3)
  })
  it('adds up many small rows without drift', () => {
    const list = Array.from({ length: 100 }, () => income(0.01))
    expect(walletBalance(main, list)).toBe(1)
  })
  it('is exactly 0 when everything is spent, not -0 or a rounding crumb', () => {
    const b = walletBalance(main, [income(10.1), spend(3.3), spend(6.8)])
    expect(b).toBe(0)
    expect(Object.is(b, -0)).toBe(false)
  })
  it('handles a base with satang and a negative base', () => {
    expect(walletBalance({ ...main, base_amount: -250.75 }, [income(1000.5)])).toBe(749.75)
  })
  it('ignores a row of 0', () => {
    expect(walletBalance(main, [income(0), spend(0), move(0, 'main', 'ew'), deposit(0, 'save')])).toBe(0)
  })
  it('keeps a wallet transfer of satang whole on both sides', () => {
    const list = [move(10.05, 'main', 'ew')]
    expect(walletBalance(main, list) + walletBalance(ewallet, list)).toBe(0)
    expect(walletBalance(ewallet, list)).toBe(10.05)
  })
})

describe('walletMonthTransfers', () => {
  it('adds up what transfers moved each way, and nothing else', () => {
    const rows = [income(100), spend(50), move(300, 'main', 'ew'), deposit(900, 'save'), withdraw(700, 'save')]
    expect(walletMonthTransfers(main, rows, today)).toEqual({ in: 700, out: 1200 })
    expect(walletMonthTransfers(ewallet, rows, today)).toEqual({ in: 300, out: 0 })
  })

  it('counts only the month of today', () => {
    expect(walletMonthTransfers(main, [move(300, 'main', 'ew')], new Date(2020, 0, 1))).toEqual({ in: 0, out: 0 })
  })
})

describe('walletMonthFlow edges', () => {
  const at = (y: number, m: number, d: number, h = 12, min = 0) => ({ tx_date: new Date(y, m, d, h, min).toISOString() })
  it('counts the last minute of a month in that month, not the next', () => {
    const list = [income(100, at(2026, 10, 30, 23, 59)), income(10, at(2026, 11, 1, 0, 0))]
    expect(walletMonthFlow(main, list, new Date(2026, 10, 15))).toEqual({ in: 100, out: 0 })
    expect(walletMonthFlow(main, list, new Date(2026, 11, 15))).toEqual({ in: 10, out: 0 })
  })
  it('does not mix the same month of two years, across the new year', () => {
    const list = [income(5, at(2025, 11, 31, 23, 59)), income(7, at(2026, 0, 1, 0, 0)), income(9, at(2026, 11, 31))]
    expect(walletMonthFlow(main, list, new Date(2026, 11, 31))).toEqual({ in: 9, out: 0 })
    expect(walletMonthFlow(main, list, new Date(2026, 0, 31))).toEqual({ in: 7, out: 0 })
    expect(walletMonthFlow(main, list, new Date(2025, 11, 1))).toEqual({ in: 5, out: 0 })
  })
  it('handles 29 February of a leap year and 31 January', () => {
    const list = [income(1, at(2028, 1, 29)), income(2, at(2028, 0, 31)), income(4, at(2028, 2, 1))]
    expect(walletMonthFlow(main, list, new Date(2028, 1, 1))).toEqual({ in: 1, out: 0 })
    expect(walletMonthFlow(main, list, new Date(2028, 0, 31))).toEqual({ in: 2, out: 0 })
  })
  it('is zero for no rows, and for a wallet nothing touched', () => {
    expect(walletMonthFlow(main, [], today)).toEqual({ in: 0, out: 0 })
    expect(walletMonthFlow(cash, [income(5), spend(3)], today)).toEqual({ in: 0, out: 0 })
  })
  it('keeps satang', () => {
    expect(walletMonthFlow(main, [income(0.1), income(0.2), spend(0.1), spend(0.2)], today)).toEqual({ in: 0.3, out: 0.3 })
  })
  it('counts a bill payment as out but a deposit or withdrawal as neither', () => {
    expect(walletMonthFlow(main, [bill(50), deposit(900, 'save'), withdraw(700, 'save')], today)).toEqual({ in: 0, out: 50 })
  })
})

describe('monthFlowAll edges', () => {
  it('is all zeros for no rows and for no wallets', () => {
    expect(monthFlowAll([main], [], today)).toEqual({ in: 0, out: 0, transfer: 0 })
    expect(monthFlowAll([], [income(5)], today)).toEqual({ in: 0, out: 0, transfer: 0 })
  })
  it('counts a transfer once, and keeps satang', () => {
    expect(monthFlowAll([main, ewallet], [move(0.1, 'main', 'ew'), move(0.2, 'ew', 'main')], today).transfer).toBe(0.3)
  })
  it('counts a wallet transfer whose ends are both gone', () => {
    expect(monthFlowAll([main], [move(300, null, null)], today)).toEqual({ in: 0, out: 0, transfer: 300 })
  })
  it('leaves investments out of in and out', () => {
    expect(monthFlowAll([main, fund], [income(100, { account_id: 'fund' })], today)).toEqual({ in: 0, out: 0, transfer: 0 })
  })
})

describe('moves between wallets change nothing in the totals', () => {
  const wallets = [{ ...main, base_amount: 10000 }, { ...ewallet, base_amount: 200.5 }, savings, cash]
  const base = [income(3000), spend(450.25), bill(1000), onCard(700), deposit(500, 'save'), withdraw(120, 'save')]
  const moves = [move(1234.56, 'main', 'ew'), move(50, 'ew', 'cash'), move(0.01, 'cash', 'save'), move(9, 'save', 'main')]
  const all = [...base, ...moves]
  it('walletsTotal', () => {
    expect(walletsTotal(wallets, all)).toBe(walletsTotal(wallets, base))
  })
  it('cashLeft', () => {
    expect(cashSummary(all, [], today).cashLeft).toBe(cashSummary(base, [], today).cashLeft)
  })
  it('the old cash left of the default wallet moves, but never by more than what left it', () => {
    expect(walletBalance(wallets[0], all)).toBe(walletBalance(wallets[0], base) - 1234.56 + 9)
  })
  it('monthSummary: income, expense, transferred and every day', () => {
    const a = monthSummary(base, 2026, 11, today)
    const b = monthSummary(all, 2026, 11, today)
    expect(b).toMatchObject({ income: a.income, expense: a.expense, transferred: a.transferred })
    expect(b.days.map((d) => [d.income, d.expense])).toEqual(a.days.map((d) => [d.income, d.expense]))
  })
  it('monthSummary on a day with only a wallet transfer', () => {
    const only = monthSummary([move(500, 'main', 'ew')], 2026, 11, today)
    expect(only).toMatchObject({ income: 0, expense: 0, transferred: 0 })
  })
  it('monthFlowAll in and out', () => {
    const a = monthFlowAll(wallets, base, today)
    const b = monthFlowAll(wallets, all, today)
    expect([b.in, b.out]).toEqual([a.in, a.out])
    expect(a.transfer).toBe(0)
    expect(b.transfer).toBe(1293.57)
  })
})

describe('a wallet transfer whose destination was deleted', () => {
  it('leaves the money out of every wallet, and nothing else changes', () => {
    const list = [income(1000), move(300, 'main', null)]
    expect(walletBalance(main, list)).toBe(700)
    expect(walletsTotal([main, ewallet], list)).toBe(700)
    expect(walletOf(list[1], [main, ewallet])?.id).toBe('main')
    expect(cashSummary(list, [], today).cashLeft).toBe(1000)
  })
  it('and one whose source was deleted is taken from the default wallet (the row cannot tell them apart)', () => {
    expect(walletBalance(main, [move(300, null, 'ew')])).toBe(-300)
    expect(walletBalance(ewallet, [move(300, null, 'ew')])).toBe(300)
  })
  it('to itself is a no-op', () => {
    expect(walletBalance(ewallet, [move(300, 'ew', 'ew')])).toBe(0)
  })
  it('is shown as a move by walletMonthFlow: not at all', () => {
    expect(walletMonthFlow(main, [move(300, 'main', null)], today)).toEqual({ in: 0, out: 0 })
  })
})

describe('checkSpend edges', () => {
  it('is ok for exactly the balance, and for 0 on an empty wallet', () => {
    expect(checkSpend(ewallet, 0, [])).toEqual({ status: 'ok' })
    expect(checkSpend(ewallet, 250.55, [income(250.55, { account_id: 'ew' })])).toEqual({ status: 'ok' })
  })
  it('is short by one satang on an empty wallet, and says what it holds', () => {
    expect(checkSpend(ewallet, 0.01, [])).toEqual({ status: 'short', balance: 0, message: 'ยอดใน วอลเล็ต มีแค่ ฿0' })
  })
  it('compares against the rounded balance, not 0.1 + 0.2', () => {
    expect(checkSpend(ewallet, 0.3, [income(0.1, { account_id: 'ew' }), income(0.2, { account_id: 'ew' })])).toEqual({ status: 'ok' })
  })
  it('is negative, not short, for any amount when the balance is below zero', () => {
    const owes = [spend(1200.5)]
    const result = checkSpend(main, 999999, owes)
    expect(result).toMatchObject({ status: 'negative', balance: -1200.5 })
    expect(checkSpend(main, 0, owes).status).toBe('negative')
    expect(checkSpend(main, 0.01, owes).status).toBe('negative')
  })
  it('is negative by one satang', () => {
    expect(checkSpend({ ...main, base_amount: -0.01 }, 5, [])).toMatchObject({ status: 'negative', balance: -0.01 })
  })
  it('leaves out transfers that went out of the wallet through a deleted destination', () => {
    expect(checkSpend(ewallet, 100, [move(100, 'ew', null)])).toMatchObject({ status: 'negative', balance: -100 })
  })
  it('uses the base amount', () => {
    expect(checkSpend({ ...ewallet, base_amount: 500 }, 500, [])).toEqual({ status: 'ok' })
    expect(checkSpend({ ...ewallet, base_amount: 500 }, 500.01, [])).toMatchObject({ status: 'short', balance: 500 })
  })
})

describe('round2 as the balances use it', () => {
  it('rounds half up for positive amounts', () => {
    expect(round2(1.005)).toBe(1.01)
    expect(round2(2.675)).toBe(2.68)
  })
  // BUG (low, calculators.ts round2, not new in JJ-13): Math.round rounds -x.xx5 toward +infinity, so
  // round2(-1.005) is -1 while round2(1.005) is 1.01. Sums of 2-place amounts never land on a half satang,
  // so it does not show in balances today. Remove `.fails` when round2 rounds symmetrically.
  it.fails('rounds half away from zero for negative amounts too', () => {
    expect(round2(-1.005)).toBe(-1.01)
    expect(round2(-2.675)).toBe(-2.68)
  })
  it('is stable on values already at 2 places', () => {
    expect(round2(1234.56)).toBe(1234.56)
    expect(round2(0)).toBe(0)
  })
  it('gives a balance of exactly 0 after float noise: 0.3 less 0.1 less 0.2', () => {
    const b = walletBalance(main, [income(0.3), spend(0.1), spend(0.2)])
    expect(b === 0).toBe(true)
  })
  // BUG (low): float noise below zero rounds to -0 (round2(-1e-17)), which prints as a negative zero in
  // some formats. checkSpend is not affected (-0 < 0 is false). Remove `.fails` when round2 returns +0.
  it.fails('never gives -0', () => {
    expect(Object.is(round2(-0.001), -0)).toBe(false)
  })
})

describe('accountBalance of a savings wallet, edges', () => {
  it('is walletBalance with a deposit of a deleted account and a wallet transfer to a deleted wallet', () => {
    const s = { ...savings, base_amount: 10.1 }
    const list = [deposit(500, null), move(30.2, 'save', null), move(5, 'main', 'save'), withdraw(1, 'save')]
    expect(accountBalance(s, list)).toBe(walletBalance(s, list))
    expect(accountBalance(s, list)).toBe(-16.1 + 0)
  })
  it('is walletBalance for the default wallet and a wallet that holds nothing', () => {
    const list = [income(10), deposit(3, 'save')]
    expect(accountBalance(main, list)).toBe(walletBalance(main, list))
    expect(accountBalance(cash, list)).toBe(walletBalance(cash, list))
  })
})

describe('transferEffect (JJ-130: TransferSheet "เหลือใช้ได้" before → after)', () => {
  const accounts = [main, savings, ewallet, cash, fund]
  const before = [income(10000, { account_id: 'main' }), deposit(2000, 'save')]
  const after = (row: Transaction) => walletsTotal(accounts, [...before, row])

  it('a deposit into an investment takes the amount off the wallets total', () => {
    expect(transferEffect(accounts, fund, 'deposit', 3000)).toBe(-3000)
    expect(after(deposit(3000, 'fund'))).toBe(round2(walletsTotal(accounts, before) - 3000))
  })

  it('a withdrawal from an investment adds the amount back', () => {
    expect(transferEffect(accounts, fund, 'withdraw', 1500.25)).toBe(1500.25)
    expect(after(withdraw(1500.25, 'fund'))).toBe(round2(walletsTotal(accounts, before) + 1500.25))
  })

  it('moving money between two wallets changes nothing', () => {
    expect(transferEffect(accounts, savings, 'deposit', 500)).toBe(0)
    expect(after(deposit(500, 'save'))).toBe(walletsTotal(accounts, before))
  })

  it('no amount, no change', () => {
    expect(transferEffect(accounts, fund, 'deposit', 0)).toBe(0)
  })
})
