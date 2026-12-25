// JJ-43: importBankStatement saves the ticked rows of a bank statement in the wallet and the wallet
// balance follows. All names, account numbers and amounts are made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, CreditCard, Transaction } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}) }))
vi.mock('../services/accountService', () => ({ addAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)

const { importBankStatement, useData } = await import('./data')
const { useUi } = await import('./ui')
const transactionService = await import('../services/transactionService')
const accountService = await import('../services/accountService')
const { walletBalance, walletsTotal, monthFlowAll } = await import('../lib/wallets')
const { cardView } = await import('../lib/calculators')
const { buildBankRows, UNREADABLE_REASON } = await import('../lib/bankStatement/match')
type BankLine = import('../lib/bankStatement/types').BankLine
type BankStatement = import('../lib/bankStatement/types').BankStatement
type BankRow = import('../lib/bankStatement/match').BankRow

const today = new Date(2026, 11, 20, 12)
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 2500 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', sort_order: 2 })
const cardx: CreditCard = {
  id: 'cx', user_id: 'u', bank_name: 'SCB', card_name: 'CardX สมมติ', last_four_digits: '9876', card_color: '#000', credit_limit: 50000, initial_balance: 5000,
  interest_rate: 16, statement_day: 10, due_day: 28, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}

const s100 = (n: number) => Math.round(n * 100)
const line = (date: string, time: string, amount: number, balance: number, description: string): BankLine => ({
  date, time, amount, balance, description, kind: amount > 0 ? 'in' : 'out', key: `${date}|${time}|${s100(amount)}|${s100(balance)}`,
})
// Example 5 of the ticket: opening 2,500.00, in 1,000.00, out 300.00 + 450.50, closing 2,749.50.
const IN = line('2026-12-02', '09:00', 1000, 3500, 'รับโอนจาก ผู้จ่ายสมมติ')
const OUT1 = line('2026-12-05', '10:00', -300, 3200, 'ร้านสมมติ')
const OUT2 = line('2026-12-08', '18:30', -450.5, 2749.5, 'จ่ายบิล ร้านตัวอย่าง')
const statement = (lines: BankLine[] = [IN, OUT1, OUT2], over: Partial<BankStatement> = {}): BankStatement => ({
  fingerprint: 'fp-en', bank: 'scb', accountLast4: '1234', periodFrom: '2026-12-01', periodTo: '2026-12-15',
  openingBalance: 2500, closingBalance: 2749.5, lines, balanceChecks: true, ...over,
})

const state = () => useData.getState()
const acc = (id: string) => state().accounts.find((a) => a.id === id)!
const rowsFor = (s: BankStatement, walletId = 'main') => {
  const d = state()
  const r = buildBankRows(s, acc(walletId), { transactions: d.transactions, cards: d.cards, custom: d.categories })
  if (!r.ok) throw new Error(r.reason)
  return r.rows
}
const run = (s: BankStatement, rows: BankRow[] = rowsFor(s), walletId = 'main') => importBankStatement({ statement: s, walletId, rows })

beforeEach(() => {
  vi.clearAllMocks()
  useUi.setState({ today })
  useData.setState({ accounts: [main, ew], cards: [cardx], installments: [], transactions: [], subscriptions: [], loans: [], categories: [], user: { id: 'u' } as never, status: 'ready' } as never)
})

describe('importBankStatement', () => {
  it('saves every row in the wallet (default wallet too) with the right type, method and statement key', async () => {
    const s = statement()
    expect(await run(s)).toEqual({ ok: true, saved: 3 })
    const txs = state().transactions
    expect(txs.map((t) => [t.type, t.payment_method, t.account_id, t.card_id, t.amount])).toEqual([
      ['INCOME', 'CASH_TRANSFER', 'main', null, 1000],
      ['EXPENSE', 'CASH_TRANSFER', 'main', null, 300],
      ['EXPENSE', 'CASH_TRANSFER', 'main', null, 450.5],
    ])
    expect(txs.map((t) => t.metadata.statement)).toEqual([IN, OUT1, OUT2].map((l) => ({ fp: 'fp-en', line: l.key, at: expect.any(String), until: '2026-12-15' })))
    expect(new Set(txs.map((t) => t.metadata.message_id)).size).toBe(1)
    expect(txs.map((t) => new Date(t.tx_date).getHours())).toEqual([12, 12, 12])
    expect(new Date(txs[2].tx_date).getDate()).toBe(8)
    expect(transactionService.addTransactions).toHaveBeenCalledTimes(1)
  })

  it('example 5: the wallet shows 2,749.50, totals and the month flow include the rows', async () => {
    await run(statement())
    const { accounts, transactions } = state()
    expect(walletBalance(acc('main'), transactions)).toBe(2749.5)
    expect(walletsTotal(accounts, transactions)).toBe(2749.5)
    expect(monthFlowAll(accounts, transactions, today)).toEqual({ in: 1000, out: 750.5, transfer: 0 })
  })

  it('the 450.50 row left unticked: 3,200.00', async () => {
    const s = statement()
    const rows = rowsFor(s).map((r) => (r.line.key === OUT2.key ? { ...r, on: false } : r))
    expect(await run(s, rows)).toEqual({ ok: true, saved: 2 })
    expect(walletBalance(acc('main'), state().transactions)).toBe(3200)
  })

  it('a dup row left unticked whose typed twin exists: still 2,749.50', async () => {
    useData.setState({ transactions: [{ id: 'typed', user_id: 'u', tx_date: new Date(2026, 11, 7, 20).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าวสมมติ', amount: 450.5, payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '' }] })
    const s = statement()
    const rows = rowsFor(s)
    expect(rows.map((r) => r.flag ?? null)).toEqual([null, null, 'dup'])
    expect(await run(s, rows)).toEqual({ ok: true, saved: 2 })
    expect(walletBalance(acc('main'), state().transactions)).toBe(2749.5)
  })

  it('an unknown wallet gets the bank and last 4', async () => {
    await run(statement())
    expect(acc('main')).toMatchObject({ statement_bank: 'scb', account_last4: '1234' })
    expect(accountService.updateAccount).toHaveBeenCalledWith('main', { statement_bank: 'scb', account_last4: '1234' })
  })

  it('a different saved pair is never overwritten', async () => {
    useData.setState({ accounts: [{ ...main, statement_bank: 'kbank', account_last4: '9999' }, ew] })
    expect(await run(statement())).toEqual({ ok: true, saved: 3 })
    expect(acc('main')).toMatchObject({ statement_bank: 'kbank', account_last4: '9999' })
    expect(accountService.updateAccount).not.toHaveBeenCalled()
  })

  it('re-import saves 0, also with the old rows (a double tap)', async () => {
    const s = statement()
    const first = rowsFor(s)
    await run(s, first)
    expect(await run(s)).toEqual({ ok: true, saved: 0 })
    expect(await run(s, first)).toEqual({ ok: true, saved: 0 })
    expect(state().transactions).toHaveLength(3)
    expect(walletBalance(acc('main'), state().transactions)).toBe(2749.5)
  })

  it('the Thai copy after the English copy (other fingerprint, same keys) saves 0', async () => {
    await run(statement())
    const th = statement([IN, OUT1, OUT2].map((l) => ({ ...l, description: 'รายการภาษาไทย' })), { fingerprint: 'fp-th' })
    const rows = rowsFor(th).map((r) => ({ ...r, on: true }))
    expect(await run(th, rows)).toEqual({ ok: true, saved: 0 })
    expect(state().transactions).toHaveLength(3)
  })

  it('repeated key: first import saves both, re-import 0', async () => {
    const r1 = line('2026-12-03', '10:00', 100, 2600, 'รับสมมติ')
    const r2 = line('2026-12-03', '10:00', -100, 2500, 'จ่ายสมมติ')
    const s = statement([r1, r2, { ...r1 }], { closingBalance: 2600 })
    expect(await run(s)).toEqual({ ok: true, saved: 3 })
    expect(await run(s)).toEqual({ ok: true, saved: 0 })
    expect(walletBalance(acc('main'), state().transactions)).toBe(2600)
  })

  it('balanceChecks false: nothing saved, a reason returned', async () => {
    const ok = statement()
    const rows = rowsFor(ok)
    expect(await run({ ...ok, balanceChecks: false }, rows)).toEqual({ ok: false, reason: UNREADABLE_REASON })
    expect(state().transactions).toEqual([])
    expect(acc('main').statement_bank).toBeUndefined()
    expect(transactionService.addTransactions).not.toHaveBeenCalled()
    expect(accountService.updateAccount).not.toHaveBeenCalled()
  })

  it('saving the rows fails: rows and the wallet pair are taken back', async () => {
    vi.mocked(transactionService.addTransactions).mockRejectedValueOnce(new Error('offline'))
    const res = await run(statement())
    expect(res.ok).toBe(false)
    expect(state().transactions).toEqual([])
    expect(acc('main').statement_bank ?? null).toBeNull()
    expect(acc('main').account_last4 ?? null).toBeNull()
    expect(walletBalance(acc('main'), state().transactions)).toBe(2500)
  })

  it('saving the wallet pair fails: the rows are taken back too', async () => {
    vi.mocked(accountService.updateAccount).mockRejectedValueOnce(new Error('offline'))
    expect((await run(statement())).ok).toBe(false)
    expect(state().transactions).toEqual([])
    expect(acc('main').statement_bank ?? null).toBeNull()
  })

  it('a ticked self row with another wallet chosen is a wallet transfer, both balances right', async () => {
    const out = line('2026-12-05', '09:15', -300, 2200, 'PromptPay x1111 นาย ทดสอบ ตัวอย่าง')
    const into = line('2026-12-06', '12:00', 1000, 3200, 'รับโอนจาก KBANK x2222 นาย ทดสอบ ตัวอย่าง')
    const s = statement([out, into], { holderName: 'นาย ทดสอบ ตัวอย่าง', closingBalance: 3200 })
    const rows = rowsFor(s)
    expect(rows.map((r) => r.flag)).toEqual(['self', 'self'])
    expect(await run(s, rows.map((r) => ({ ...r, on: true, toWalletId: 'ew' })))).toEqual({ ok: true, saved: 2 })
    const txs = state().transactions
    expect(txs.map((t) => [t.type, t.account_id, t.to_account_id, t.metadata.transfer])).toEqual([
      ['TRANSFER', 'main', 'ew', 'wallet'],
      ['TRANSFER', 'ew', 'main', 'wallet'],
    ])
    expect(walletBalance(acc('main'), txs)).toBe(3200)
    expect(walletBalance(acc('ew'), txs)).toBe(-700)
    expect(walletsTotal(state().accounts, txs)).toBe(2500)
    expect(monthFlowAll(state().accounts, txs, today)).toEqual({ in: 0, out: 0, transfer: 1300 })
    // Saved here, so done on the next import.
    expect(rowsFor(s).map((r) => r.flag)).toEqual(['done', 'done'])
  })

  it('a self row whose other wallet is gone is skipped, never saved as spending', async () => {
    const out = line('2026-12-05', '09:15', -300, 2200, 'PromptPay x1111 นาย ทดสอบ ตัวอย่าง')
    const s = statement([out], { holderName: 'นาย ทดสอบ ตัวอย่าง', closingBalance: 2200 })
    expect(await run(s, rowsFor(s).map((r) => ({ ...r, on: true, toWalletId: 'gone' })))).toEqual({ ok: true, saved: 0 })
    expect(state().transactions).toHaveLength(0)
  })

  it('the mirror line of a transfer saved from the other wallet is a dup, even without the holder name', async () => {
    const out = line('2026-12-05', '09:15', -300, 2200, 'PromptPay x1111 นาย ทดสอบ ตัวอย่าง')
    const a = statement([out], { holderName: 'นาย ทดสอบ ตัวอย่าง', closingBalance: 2200 })
    await run(a, rowsFor(a).map((r) => ({ ...r, on: true, toWalletId: 'ew' })))
    const mirror = line('2026-12-05', '09:16', 300, 300, 'รับโอน ผู้ส่งสมมติ')
    const b = statement([mirror], { openingBalance: 0, closingBalance: 300, accountLast4: '9999' })
    expect(rowsFor(b, 'ew').map((r) => r.flag)).toEqual(['dup'])
  })

  it('a pay row is a card bill payment from the wallet; only that card changes', async () => {
    const before = cardView(cardx, [], [], [], today).normalSigned
    const pay = line('2026-12-12', '11:00', -3000, -500, 'ชำระบัตรเครดิต CARDX')
    const s = statement([pay], { closingBalance: -500 })
    const rows = rowsFor(s)
    expect(rows[0]).toMatchObject({ flag: 'pay', cardId: 'cx', on: true })
    expect(await run(s, rows)).toEqual({ ok: true, saved: 1 })
    const [t] = state().transactions
    expect(t).toMatchObject({ type: 'CARD_BILL_PAYMENT', card_id: 'cx', card_name_snapshot: 'CardX สมมติ', account_id: 'main', payment_method: 'CASH_TRANSFER', amount: 3000 })
    // `period` on a card's row means that card's own statement was imported.
    expect(t.metadata.statement).toEqual({ fp: 'fp-en', line: pay.key, at: expect.any(String), until: '2026-12-15' })
    expect(walletBalance(acc('main'), state().transactions)).toBe(-500)
    expect(cardView(cardx, [], [], state().transactions, today).normalSigned).toBe(before - 3000)
    expect(monthFlowAll(state().accounts, state().transactions, today)).toEqual({ in: 0, out: 3000, transfer: 0 })
  })

  it('pay rows carry no split and never move installment periods (JJ-117)', async () => {
    // Statement day 10; 1,000 x 10 with 2 paid, on top of 5,000 of normal spending.
    const plan = { id: 'p1', user_id: 'u', card_id: 'cx', item_name: 'ของผ่อนสมมติ', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 2, start_date: '2026-10-05', created_at: '2026-10-05T00:00:00Z' }
    useData.setState({ installments: [plan] } as never)
    const a = line('2026-12-12', '11:00', -6000, -3500, 'ชำระบัตรเครดิต CARDX')
    const b = line('2026-12-14', '11:00', -500, -4000, 'ชำระบัตรเครดิต CARDX')
    // Newest first in the file: still split oldest first.
    const s = statement([b, a])
    expect(await run(s, rowsFor(s))).toEqual({ ok: true, saved: 2 })
    const paid = (n: number) => state().transactions.find((t) => t.amount === n)!.metadata.payment!
    for (const n of [6000, 500]) expect(paid(n)).toMatchObject({ installment_amount: 0, installments: [] })
    const periods = (rows: Transaction[]) => cardView(cardx, [plan as never], [], rows, today).installments[0].paid
    expect(periods(state().transactions)).toBe(periods([]))
  })

  it('a pay row whose card was deleted during the review is not saved as spending', async () => {
    const s = statement([line('2026-12-12', '11:00', -3000, -500, 'ชำระบัตรเครดิต CARDX')])
    const rows = rowsFor(s)
    useData.setState({ cards: [] })
    expect(await run(s, rows)).toEqual({ ok: true, saved: 0 })
    expect(state().transactions).toEqual([])
  })

  it('a pay row with no card picked is saved as an expense', async () => {
    const pay = line('2026-12-12', '11:00', -3000, -500, 'KTC CREDIT CARD PAYMENT')
    const s = statement([pay])
    const rows = rowsFor(s)
    expect(rows[0]).toMatchObject({ flag: 'pay', cardId: null, on: false })
    await run(s, [{ ...rows[0], on: true }])
    expect(state().transactions[0]).toMatchObject({ type: 'EXPENSE', card_id: null, account_id: 'main' })
  })

  it('into a non-default wallet: account_id is that wallet, the default wallet is untouched', async () => {
    await run(statement(), rowsFor(statement(), 'ew'), 'ew')
    expect(state().transactions.every((t) => t.account_id === 'ew')).toBe(true)
    expect(walletBalance(acc('ew'), state().transactions)).toBe(249.5)
    expect(walletBalance(acc('main'), state().transactions)).toBe(2500)
  })

  it('a wallet added in this import starts at the opening balance and ends at the closing one', async () => {
    useData.setState({ accounts: [main, wallet({ id: 'new', base_amount: 9999 })] })
    const s = statement()
    expect(await importBankStatement({ statement: s, walletId: 'new', rows: rowsFor(s, 'new'), addedNow: true })).toEqual({ ok: true, saved: 3 })
    expect(acc('new')).toMatchObject({ base_amount: 2500, statement_bank: 'scb', account_last4: '1234' })
    expect(walletBalance(acc('new'), state().transactions)).toBe(2749.5)
  })

  it('an existing wallet keeps its opening balance', async () => {
    useData.setState({ accounts: [main, wallet({ id: 'old', base_amount: 9999 })] })
    await run(statement(), rowsFor(statement(), 'old'), 'old')
    expect(acc('old').base_amount).toBe(9999)
  })

  it('a wallet added now: its typed balance comes back when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(transactionService.addTransactions).mockRejectedValueOnce(new Error('offline'))
    useData.setState({ accounts: [main, wallet({ id: 'new', base_amount: 9999 })] })
    const s = statement()
    expect((await importBankStatement({ statement: s, walletId: 'new', rows: rowsFor(s, 'new'), addedNow: true })).ok).toBe(false)
    expect(acc('new')).toMatchObject({ base_amount: 9999, statement_bank: null })
  })

  it('an unknown wallet id: refused', async () => {
    expect(await run(statement(), [], 'gone')).toEqual({ ok: false, reason: expect.any(String) })
  })
})
