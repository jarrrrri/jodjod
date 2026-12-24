// Fake data only.
import { describe, expect, it } from 'vitest'
import type { Account, Transaction } from '../../types/database'
import { StatementError } from '../statement/types'
import type { BankRow, WalletMatch } from './match'
import { bankReadError, chosenFlow, chosenRows, compareBalance, hasStatements, importedWalletId, isWrongAccount, needsChoice, openingChoice, periodLabel, rowGroups, saveAs, startsAtOpening } from './review'

const row = (over: Partial<BankRow> = {}): BankRow => ({
  id: '0', line: { date: '2026-12-02', description: 'x', amount: 100, balance: 100, kind: 'in', key: 'k' }, title: 'x', amount: 100, date: '2026-12-02',
  income: true, category: { category: 'รายรับ', category_id: null }, on: true, cardId: null, toWalletId: null, ...over,
})
const wallet = (over: Partial<Account> = {}): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'x', name: 'W', institution: null, base_amount: 0, value_updated_at: null, sort_order: 0, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: 't', user_id: 'u', tx_date: '2026-12-05T12:00:00', type: 'INCOME', category: 'รายรับ', category_id: null, item_title: 'x', amount: 100, payment_method: 'CASH_TRANSFER',
  card_id: null, card_name_snapshot: null, account_id: 'w', is_edited: false, metadata: {}, created_at: '', ...over,
})

it('hasStatements: bank and savings only', () => {
  expect((['bank', 'save', 'ewallet', 'cash'] as const).map((kind) => hasStatements({ kind }))).toEqual([true, true, false, false])
})

it('isWrongAccount: another pair saved, or another wallet has the file’s pair', () => {
  const owner = wallet({ id: 'o' })
  const cases: [WalletMatch, boolean][] = [
    [{ status: 'other', owner: null }, true],
    [{ status: 'unknown', owner }, true],
    [{ status: 'unknown', owner: null }, false],
    [{ status: 'same', owner }, false],
  ]
  for (const [m, want] of cases) expect(isWrongAccount(m)).toBe(want)
})

it('saveAs, needsChoice and openingChoice', () => {
  expect(saveAs(row({ income: false, toWalletId: 'b', cardId: 'c' }))).toBe('xfer')
  expect(saveAs(row())).toBe('in')
  expect(saveAs(row({ income: false, cardId: 'c' }))).toBe('card')
  expect(saveAs(row({ income: false }))).toBe('out')
  expect([row({ flag: 'self' }), row({ flag: 'self', toWalletId: 'b' }), row({ flag: 'pay' }), row({ flag: 'pay', cardId: 'c' }), row()].map(needsChoice)).toEqual([true, false, true, false, false])
  expect([row({ flag: 'self' }), row({ flag: 'pay', income: false }), row()].map(openingChoice)).toEqual(['xfer', 'card', 'in'])
})

it('rows are grouped, chosen and added up; `done` rows never count', () => {
  const rows = [row({ id: 'a' }), row({ id: 'b', flag: 'done' }), row({ id: 'c', flag: 'dup', on: false }), row({ id: 'd', income: false, amount: 30.1, flag: 'pay' }), row({ id: 'e', income: false, amount: 0.2 }), row({ id: 'f', income: false, amount: 5, on: false })]
  const { fresh, saved } = rowGroups(rows)
  expect(fresh.map((r) => r.id)).toEqual(['a', 'd', 'e', 'f'])
  expect(saved.map((r) => r.id)).toEqual(['b', 'c'])
  expect(chosenRows(rows).map((r) => r.id)).toEqual(['a', 'd', 'e'])
  expect(chosenFlow(rows)).toEqual({ in: 100, out: 30.3 })
})

it('startsAtOpening: only a wallet added now with nothing in it', () => {
  expect(startsAtOpening(true, wallet(), [])).toBe(true)
  expect(startsAtOpening(true, wallet(), [tx({ account_id: 'other' })])).toBe(true)
  expect(startsAtOpening(true, wallet(), [tx()])).toBe(false)
  expect(startsAtOpening(false, wallet(), [])).toBe(false)
})

describe('compareBalance (JJ-43 example 5)', () => {
  const s = { openingBalance: 2500, closingBalance: 2749.5, periodTo: '2026-12-15' }
  const w = wallet({ base_amount: 2500 })
  const rows = [row({ amount: 1000 }), row({ income: false, amount: 300 }), row({ income: false, amount: 450.5 })]
  it('all ticked agrees; one unticked shows the gap', () => {
    expect(compareBalance(s, w, rows, [], false)).toEqual({ app: 2749.5, bank: 2749.5, diff: 0 })
    expect(compareBalance(s, w, [rows[0], rows[1], { ...rows[2], on: false }], [], false)).toEqual({ app: 3200, bank: 2749.5, diff: 450.5 })
  })
  it('counts items up to the last day of the period only', () => {
    expect(compareBalance(s, w, rows, [tx({ amount: 999, tx_date: '2026-12-16T09:00:00' })], false).diff).toBe(0)
    expect(compareBalance(s, w, rows, [tx({ amount: 999, tx_date: '2026-12-15T23:00:00' })], false).diff).toBe(999)
  })
  it('a wallet added now starts at the opening balance, not at what was typed', () => {
    expect(compareBalance(s, wallet({ base_amount: 9 }), rows, [], true).diff).toBe(0)
    expect(compareBalance(s, wallet({ base_amount: 9 }), rows, [], false).diff).toBe(-2491)
  })
})

it('periodLabel', () => {
  expect(periodLabel('2026-12-01', '2026-12-20')).toBe('1–20 ธ.ค. 69')
  expect(periodLabel('2026-11-28', '2026-12-05')).toBe('28 พ.ย. – 5 ธ.ค. 69')
  expect(periodLabel('2026-12-28', '2027-01-05')).toBe('28 ธ.ค. 69 – 5 ม.ค. 70')
  expect(periodLabel('2026-12-05', '2026-12-05')).toBe('5 ธ.ค. 69')
})

it('importedWalletId: the wallet of a bank row, null for others', () => {
  const at = (line: string, over: Partial<Transaction> = {}) => importedWalletId(tx({ metadata: { statement: { fp: 'f', at: '', line } }, ...over }))
  const xfer = { type: 'TRANSFER', account_id: 'a', to_account_id: 'b' } as const
  expect(importedWalletId(tx())).toBeNull()
  expect(at('0-1')).toBeNull()
  expect(at('2026-12-02|09:00|10000|10000')).toBe('w')
  expect(at('2026-12-02|09:00|10000|10000', xfer)).toBe('b')
  expect(at('2026-12-02|09:00|-10000|0', xfer)).toBe('a')
})

it('bankReadError: what the password prompt said wins', () => {
  expect(bankReadError(new StatementError('unknown_bank'), null)).toContain('กสิกรไทย')
  expect(bankReadError(new StatementError('no_lines'), null)).toContain('ไม่พบรายการ')
  expect(bankReadError(new Error('x'), 'wrong')).toContain('ไม่ถูกต้อง')
  expect(bankReadError(new Error('x'), 'locked')).toContain('ล็อก')
  expect(bankReadError(new Error('x'), null)).toContain('ไม่ใช่ PDF')
})
