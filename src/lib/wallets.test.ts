import { describe, expect, it } from 'vitest'
import type { Account, Transaction } from '../types/database'
import { cashSummary, monthSummary } from './calculators'
import { accountBalance, baseFor } from './accounts'
import {
  checkSpend,
  monthFlowAll,
  walletBalance,
  walletColor,
  walletGroups,
  walletMonthFlow,
  walletOf,
  walletsTotal,
  WALLET_COLORS,
  WALLET_DEFAULTS,
  WALLET_KIND_LABEL,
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
    expect(month).toMatchObject({ income: 1000, expense: 100, transferred: 200, transferCount: 1 })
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
})

describe('checkSpend', () => {
  const list = [income(1000)]
  it('allows up to the balance', () => {
    expect(checkSpend(main, 1000, list)).toEqual({ status: 'ok' })
  })
  it('stops more than the balance', () => {
    expect(checkSpend(main, 1000.5, list)).toEqual({ status: 'short', balance: 1000, message: 'ยอดใน บัญชีหลัก ไม่พอ มีแค่ ฿1,000' })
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
