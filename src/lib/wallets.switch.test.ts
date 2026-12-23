// JJ-38 (tester): moving the default wallet must not move money, for every row type, across months,
// with decimals and after several switches. Also checks pinDefaultRows against the WHERE clauses of
// set_default_wallet in migration 0012. All wallets and amounts are made up.
import { describe, expect, it } from 'vitest'
import { PAYMENT_CATEGORY, type Account, type Transaction, type TxType } from '../types/database'
import { accountBalance } from './accounts'
import { monthFlowAll, pinDefaultRows, walletBalance, walletMonthFlow, walletOf, walletsTotal } from './wallets'

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
let n = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '2026-12-20T10:00:00', ...over,
})

/** Moves the default flag to `newId`, like set_default_wallet does after pinning. */
const flagTo = (accounts: Account[], newId: string) => accounts.map((a) => ({ ...a, is_default: a.id === newId }))
/** set_default_wallet: pin the old default's rows, then move the flag. */
function switchTo(accounts: Account[], rows: Transaction[], newId: string) {
  const old = accounts.find((a) => a.is_default)!
  if (old.id === newId) return { accounts, rows }
  return { accounts: flagTo(accounts, newId), rows: pinDefaultRows(rows, old.id) }
}

const months = [new Date('2026-11-15T12:00:00'), new Date('2026-12-15T12:00:00'), new Date('2027-01-15T12:00:00')]
/** Everything a user can see of the money: every balance (investments too), monthly flows, the total, where rows show. */
function snapshot(accounts: Account[], rows: Transaction[]) {
  return {
    balances: Object.fromEntries(accounts.map((a) => [a.id, accountBalance(a, rows)])),
    flows: accounts.filter((a) => a.kind !== 'invest').map((a) => [a.id, months.map((m) => walletMonthFlow(a, rows, m))]),
    all: months.map((m) => monthFlowAll(accounts, rows, m)),
    total: walletsTotal(accounts, rows),
    shownIn: rows.map((t) => walletOf(t, accounts)?.id ?? null),
  }
}

const a = wallet({ id: 'a', name: 'เอ', is_default: true, base_amount: 1000.5, sort_order: 0 })
const b = wallet({ id: 'b', name: 'บี', kind: 'ewallet', base_amount: 500.25, sort_order: 1 })
const c = wallet({ id: 'c', name: 'ซี', kind: 'save', base_amount: 0.1, sort_order: 2 })
const cash = wallet({ id: 'cash', name: 'เงินสด', kind: 'cash', base_amount: 0, sort_order: 3 })
const fund = wallet({ id: 'fund', name: 'กองทุน', kind: 'invest', base_amount: 10000 })
const accounts = [a, b, c, cash, fund]

/** One of every row type, both directions, deleted receivers and investments, in Nov, Dec and Jan, with decimals. */
const everyRow = () => [
  // Before the switch (November) and on 31 Dec / 1 Jan around the year end.
  tx({ tx_date: '2026-11-30T23:59:00', type: 'INCOME', category: 'รายรับ', amount: 0.1 }),
  tx({ tx_date: '2026-11-29T08:00:00', amount: 0.2 }),
  tx({ tx_date: '2026-12-31T23:30:00', amount: 1234.56 }),
  tx({ tx_date: '2027-01-01T00:10:00', type: 'INCOME', category: 'รายรับ', amount: 99.99, account_id: 'b' }),
  tx({ amount: 0 }),
  tx({ amount: 40.4, account_id: 'c' }),
  tx({ amount: 999, payment_method: 'CREDIT_CARD', card_id: 'card' }),
  tx({ type: 'INCOME', category: 'รายรับ', amount: 50, payment_method: 'CREDIT_CARD' }),
  // Card bill payments from the default (no wallet), from a named wallet, from savings.
  tx({ type: 'CARD_BILL_PAYMENT', category: PAYMENT_CATEGORY, amount: 250.75, card_id: 'card' }),
  tx({ type: 'CARD_BILL_PAYMENT', category: PAYMENT_CATEGORY, amount: 25, account_id: 'b', card_id: 'card' }),
  tx({ tx_date: '2026-11-02T09:00:00', type: 'CARD_BILL_PAYMENT', category: PAYMENT_CATEGORY, amount: 12.34, account_id: 'c', card_id: 'card' }),
  // Wallet transfers: from the default (null), from the default named, into the default named, into a deleted receiver.
  tx({ type: 'TRANSFER', amount: 70.07, to_account_id: 'b', metadata: { transfer: 'wallet' } }),
  tx({ type: 'TRANSFER', amount: 60, account_id: 'a', to_account_id: 'c', metadata: { transfer: 'wallet' } }),
  tx({ type: 'TRANSFER', amount: 20, account_id: 'b', to_account_id: 'a', metadata: { transfer: 'wallet' } }),
  tx({ type: 'TRANSFER', amount: 15, account_id: 'c', to_account_id: null, metadata: { transfer: 'wallet' } }),
  tx({ type: 'TRANSFER', amount: 33.3, account_id: null, to_account_id: null, metadata: { transfer: 'wallet' } }),
  tx({ type: 'TRANSFER', amount: 8, account_id: 'cash', to_account_id: 'b', metadata: { transfer: 'wallet' } }),
  // Deposits and withdrawals: investment, savings wallet, deleted investment, and a legacy row with no transfer kind.
  tx({ type: 'TRANSFER', amount: 200, account_id: 'fund', metadata: { transfer: 'deposit' } }),
  tx({ tx_date: '2027-01-02T10:00:00', type: 'TRANSFER', amount: 80.8, account_id: 'fund', metadata: { transfer: 'withdraw' } }),
  tx({ type: 'TRANSFER', amount: 35, account_id: 'c', metadata: { transfer: 'deposit' } }),
  tx({ type: 'TRANSFER', amount: 45, account_id: null, metadata: { transfer: 'deposit' } }),
  tx({ type: 'TRANSFER', amount: 5.5, account_id: null, metadata: { transfer: 'withdraw' } }),
  tx({ type: 'TRANSFER', amount: 7, account_id: 'fund', metadata: {} }),
]

describe('JJ-38 switch keeps every number the user sees', () => {
  it.each([['b'], ['c'], ['cash']])('a -> %s, for every row type, every month and the investment', (to) => {
    const rows = everyRow()
    const before = snapshot(accounts, rows)
    const after = switchTo(accounts, rows, to)
    expect(snapshot(after.accounts, after.rows)).toEqual(before)
  })

  it('a -> b -> a, and a -> b -> c -> cash -> a, end where they started', () => {
    const rows = everyRow()
    const before = snapshot(accounts, rows)
    let s = { accounts, rows }
    for (const to of ['b', 'a']) {
      s = switchTo(s.accounts, s.rows, to)
      expect(snapshot(s.accounts, s.rows)).toEqual(before)
    }
    for (const to of ['b', 'c', 'cash', 'a']) {
      s = switchTo(s.accounts, s.rows, to)
      expect(snapshot(s.accounts, s.rows)).toEqual(before)
    }
  })

  it('switching to the current default changes no row', () => {
    const rows = everyRow()
    const s = switchTo(accounts, rows, 'a')
    expect(s.rows).toBe(rows)
    expect(s.accounts).toBe(accounts)
  })

  it('rows with no wallet added after the switch count into the new default, and stay there after switching back', () => {
    let s = switchTo(accounts, everyRow(), 'b')
    const before = snapshot(s.accounts, s.rows)
    const later = [
      tx({ tx_date: '2027-01-05T10:00:00', amount: 10.01 }),
      tx({ tx_date: '2027-01-05T11:00:00', type: 'TRANSFER', amount: 100, account_id: 'fund', metadata: { transfer: 'deposit' } }),
    ]
    s = { ...s, rows: [...s.rows, ...later] }
    expect(walletBalance(s.accounts.find((w) => w.id === 'b')!, s.rows)).toBe(before.balances.b - 10.01 - 100)
    expect(walletBalance(s.accounts.find((w) => w.id === 'a')!, s.rows)).toBe(before.balances.a)
    expect(accountBalance(fund, s.rows)).toBe(before.balances.fund + 100)
    const mid = snapshot(s.accounts, s.rows)
    const back = switchTo(s.accounts, s.rows, 'a')
    expect(snapshot(back.accounts, back.rows)).toEqual(mid)
    expect(back.rows.slice(-2).map((t) => [t.account_id, t.to_account_id])).toEqual([['b', null], ['fund', 'b']])
  })

  it('deleting the default (switch, then hide it) keeps every other wallet and the investment, and drops it from the total', () => {
    const rows = everyRow()
    const before = snapshot(accounts, rows)
    const s = switchTo(accounts, rows, 'b')
    const hidden = s.accounts.map((w) => (w.id === 'a' ? { ...w, archived_at: '2026-12-22T00:00:00Z' } : w))
    const after = snapshot(hidden, s.rows)
    expect(after.balances).toEqual(before.balances)
    expect(after.total).toBe(Math.round((before.total - before.balances.a) * 100) / 100)
    expect(after.shownIn).toEqual(before.shownIn)
  })

  it('A 0.10 + 0.20 spent from the default: 0.30 stays with A after the switch, not 0.30000000000000004', () => {
    const list = [tx({ amount: 0.1 }), tx({ amount: 0.2 })]
    const z = [wallet({ id: 'z', is_default: true, base_amount: 0 }), wallet({ id: 'y', base_amount: 0 })]
    const s = switchTo(z, list, 'y')
    expect(walletBalance(s.accounts[0], s.rows)).toBe(-0.3)
    expect(walletBalance(s.accounts[1], s.rows)).toBe(0)
  })

  it('an empty history switches to an empty history', () => {
    const s = switchTo(accounts, [], 'b')
    expect(s.rows).toEqual([])
    expect(snapshot(s.accounts, s.rows).balances).toEqual(snapshot(accounts, []).balances)
  })
})

/**
 * The two UPDATEs of set_default_wallet in 0012, written as a filter, to check pinDefaultRows does
 * exactly what the database does for every combination of columns.
 */
function sqlPin(t: Transaction, old: string): Transaction {
  let r = t
  const kind = t.metadata.transfer ?? ''
  if (
    r.account_id == null &&
    (((r.type === 'INCOME' || r.type === 'EXPENSE') && r.payment_method === 'CASH_TRANSFER') ||
      r.type === 'CARD_BILL_PAYMENT' ||
      (r.type === 'TRANSFER' && kind === 'wallet'))
  ) {
    r = { ...r, account_id: old }
  }
  if (r.type === 'TRANSFER' && r.to_account_id == null && kind !== 'wallet') r = { ...r, to_account_id: old }
  return r
}

describe('pinDefaultRows matches set_default_wallet of 0012', () => {
  const types: TxType[] = ['INCOME', 'EXPENSE', 'CARD_BILL_PAYMENT', 'TRANSFER']
  const methods = ['CASH_TRANSFER', 'CREDIT_CARD'] as const
  const ids = [null, 'x'] as const
  const kinds = [undefined, 'deposit', 'withdraw', 'wallet'] as const
  const combos: Transaction[] = []
  for (const type of types)
    for (const payment_method of methods)
      for (const account_id of ids)
        for (const to_account_id of ids)
          for (const transfer of kinds) combos.push(tx({ type, payment_method, account_id, to_account_id, metadata: transfer ? { transfer } : {} }))

  it(`for all ${4 * 2 * 2 * 2 * 4} combinations of type, method, account_id, to_account_id and transfer kind`, () => {
    const ts = pinDefaultRows(combos, 'old').map((t) => [t.id, t.account_id, t.to_account_id])
    const sql = combos.map((t) => sqlPin(t, 'old')).map((t) => [t.id, t.account_id, t.to_account_id])
    expect(ts).toEqual(sql)
  })
})
