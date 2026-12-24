// What the bank statement review screen (JJ-44) works out from the rows of `buildBankRows`.
import type { Account, Transaction } from '../../types/database'
import { round2 } from '../calculators'
import { dayMonth, shortDate } from '../format'
import { StatementError } from '../statement/types'
import { walletBalance, walletEffect } from '../wallets'
import type { BankRow, WalletMatch } from './match'
import type { BankStatement } from './types'

/** Wallets that have statements: bank accounts and savings, not e-wallets or cash. */
export const hasStatements = (w: Pick<Account, 'kind'>) => w.kind === 'bank' || w.kind === 'save'

/** The file is another account's: this wallet is known as another one, or another wallet is known as this one. */
export const isWrongAccount = (m: WalletMatch) => m.status === 'other' || (m.status === 'unknown' && m.owner !== null)

/** How a row will be saved. The same order as `importBankStatement`: a chosen wallet, then a card, then income or spending. */
export type SaveAs = 'xfer' | 'card' | 'in' | 'out'
export const saveAs = (r: Pick<BankRow, 'income' | 'toWalletId' | 'cardId'>): SaveAs => (r.toWalletId ? 'xfer' : r.income ? 'in' : r.cardId ? 'card' : 'out')

/** The app can't tell what this row is, so ticking it asks first: which wallet, or which card. */
export const needsChoice = (r: BankRow) => (r.flag === 'self' && !r.toWalletId) || (r.flag === 'pay' && !r.cardId)

/** What the row editor opens on, from what the row looks like: an own transfer or a card payment still asks which wallet or card. */
export const openingChoice = (r: BankRow): SaveAs => (r.flag === 'self' ? 'xfer' : r.flag === 'pay' && !r.income ? 'card' : saveAs(r))

/** New rows, and the ones the app has already (`done`, `dup`). */
export const rowGroups = (rows: BankRow[]) => {
  const saved = (r: BankRow) => r.flag === 'done' || r.flag === 'dup'
  return { fresh: rows.filter((r) => !saved(r)), saved: rows.filter(saved) }
}

const isChosen = (r: BankRow) => r.on && r.flag !== 'done'
export const chosenRows = (rows: BankRow[]) => rows.filter(isChosen)

/** Money in and out of the ticked rows, both positive. */
export function chosenFlow(rows: BankRow[]) {
  const sum = (income: boolean) => round2(chosenRows(rows).filter((r) => r.income === income).reduce((n, r) => n + r.amount, 0))
  return { in: sum(true), out: sum(false) }
}

/**
 * A wallet added during this import starts at the statement's opening balance instead of the balance
 * typed in the form (PO answer d), as long as nothing was recorded in it yet.
 */
export const startsAtOpening = (addedNow: boolean, wallet: Account, transactions: Transaction[]) => addedNow && !transactions.some((t) => walletEffect(wallet, t) !== 0)

/**
 * "เทียบยอด": the wallet's balance in the app at the end of the statement's period once the ticked
 * rows are saved, next to the bank's closing balance. Items dated after the period don't count.
 * `diff` is app − bank, 0 when they agree.
 */
export function compareBalance(statement: Pick<BankStatement, 'openingBalance' | 'closingBalance' | 'periodTo'>, wallet: Account, rows: BankRow[], transactions: Transaction[], addedNow: boolean) {
  const end = new Date(`${statement.periodTo}T23:59:59.999`)
  const before = startsAtOpening(addedNow, wallet, transactions) ? statement.openingBalance : walletBalance(wallet, transactions.filter((t) => new Date(t.tx_date) <= end))
  const flow = chosenFlow(rows)
  const app = round2(before + flow.in - flow.out)
  return { app, bank: statement.closingBalance, diff: round2(app - statement.closingBalance) }
}

/** 1–20 ธ.ค. 69 · 28 พ.ย. – 5 ธ.ค. 69 · 28 ธ.ค. 69 – 5 ม.ค. 70 */
export function periodLabel(from: string, to: string): string {
  const a = new Date(`${from}T12:00:00`)
  const b = new Date(`${to}T12:00:00`)
  if (from === to) return shortDate(b)
  if (a.getFullYear() !== b.getFullYear()) return `${shortDate(a)} – ${shortDate(b)}`
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${shortDate(b)}` : `${dayMonth(a)} – ${shortDate(b)}`
}

/**
 * The wallet a saved row was imported into, or null for a row of a card statement. A bank line's key
 * is `date|time|amount|balance` (card ones have no `|`); a transfer in has the wallet as its destination.
 */
export function importedWalletId(t: Pick<Transaction, 'type' | 'account_id' | 'to_account_id' | 'metadata'>): string | null {
  const amount = t.metadata.statement?.line.split('|')[2]
  if (amount === undefined) return null
  return (t.type === 'TRANSFER' && !amount.startsWith('-') ? t.to_account_id : t.account_id) ?? null
}

const ERRORS: Record<string, string> = {
  not_pdf: 'ไฟล์นี้ไม่ใช่ PDF หรือเปิดไม่ได้ ลองดาวน์โหลดใหม่จากอีเมลหรือแอปธนาคาร',
  unknown_bank: 'ยังอ่าน Statement ของธนาคารนี้ไม่ได้ ตอนนี้รองรับกสิกรไทยและไทยพาณิชย์',
  no_lines: 'ไม่พบรายการในไฟล์นี้ ลองเลือก Statement บัญชีอีกครั้ง',
  locked: 'ไฟล์นี้ล็อกด้วยรหัส กรอกรหัสเปิดไฟล์แล้วลองอีกครั้ง',
  wrong: 'รหัสเปิดไฟล์ไม่ถูกต้อง ลองอีกครั้ง',
}

/** `reason`: what the password prompt ended with, if it did. */
export const bankReadError = (err: unknown, reason: 'locked' | 'wrong' | null) => ERRORS[reason ?? (err instanceof StatementError ? err.code : 'not_pdf')] ?? ERRORS.not_pdf
