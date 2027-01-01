import type { Transaction } from '../types/database'
import { isSameMonth, monthSummary, round2 } from './calculators'
import { MONTHS_SHORT } from './format'
import { isLoanPayment } from './loans'

/**
 * Data of the all-transactions page (JJ-79): what each row is, rows grouped by day and the month
 * totals. Totals come from `monthSummary`, so they match the summary and its pie.
 */

/** Only 'expense' counts in "จ่าย" and only 'income' in "รับ"; the rest are shown but never added. */
export type TxKind = 'income' | 'expense' | 'loan' | 'billPayment' | 'deposit' | 'withdraw' | 'wallet'

export function txKind(t: Pick<Transaction, 'type' | 'metadata'>): TxKind {
  if (t.type === 'INCOME') return 'income'
  if (t.type === 'CARD_BILL_PAYMENT') return 'billPayment'
  if (t.type === 'TRANSFER') return t.metadata.transfer === 'wallet' ? 'wallet' : t.metadata.transfer === 'withdraw' ? 'withdraw' : 'deposit'
  return t.metadata.loan_id ? 'loan' : 'expense'
}

/** '+' money in (income, back from savings), '−' money put away, '' otherwise. */
export const kindSign = (k: TxKind) => (k === 'income' || k === 'withdraw' ? '+' : k === 'deposit' || k === 'expense' ? '−' : '')

/** Word for screen readers. */
export const kindWord = (k: TxKind) => (k === 'income' ? 'รับ' : k === 'expense' ? 'จ่าย' : 'ไม่นับเป็นรายจ่าย')

/** "เข้าบัญชี" / card name (`cardName`, from `cardLabel`; else the snapshot, "บัตร" when empty) / "โอน/เงินสด". */
export function howPaid(t: Pick<Transaction, 'type' | 'payment_method' | 'card_name_snapshot'>, cardName?: string) {
  if (t.type === 'INCOME') return 'เข้าบัญชี'
  if (t.payment_method === 'CREDIT_CARD') return cardName ?? (t.card_name_snapshot?.trim() || 'บัตร')
  return 'โอน/เงินสด'
}

export interface DayGroup {
  /** Local date as yyyy-mm-dd. */
  key: string
  date: Date
  rows: Transaction[]
  expense: number
  income: number
}

const WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** "อาทิตย์ที่ 20 ธ.ค." */
export const dayTitle = (d: Date) => `${WEEKDAYS[d.getDay()]}ที่ ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`

/** Rows of the month, newest first (ties: newest `created_at` first). */
export function monthRows(transactions: Transaction[], year: number, month: number) {
  const first = new Date(year, month, 1)
  return transactions
    .filter((t) => isSameMonth(new Date(t.tx_date), first))
    .sort((a, b) => new Date(b.tx_date).getTime() - new Date(a.tx_date).getTime() || b.created_at.localeCompare(a.created_at))
}

/** Rows (already newest first) grouped by day, latest day first; only days that have rows. */
export function groupByDay(rows: Transaction[]): DayGroup[] {
  const groups = new Map<string, DayGroup>()
  for (const t of rows) {
    const date = new Date(t.tx_date)
    const key = keyOf(date)
    const g = groups.get(key) ?? { key, date: new Date(date.getFullYear(), date.getMonth(), date.getDate()), rows: [], expense: 0, income: 0 }
    g.rows.push(t)
    const k = txKind(t)
    if (k === 'expense') g.expense = round2(g.expense + t.amount)
    if (k === 'income') g.income = round2(g.income + t.amount)
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => b.date.getTime() - a.date.getTime())
}

/** Filter chips of the page (JJ-80): one at a time. */
export type TxFilter = 'all' | 'expense' | 'income' | 'other'

export const TX_FILTERS: { id: TxFilter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'expense', label: 'รายจ่าย' },
  { id: 'income', label: 'รายรับ' },
  { id: 'other', label: 'ชำระบัตร / โอนเก็บ' },
]

/** 'other' = everything that is neither income nor expense (bill payments, savings, wallet moves, loan payments). */
export function filterRows(rows: Transaction[], f: TxFilter) {
  if (f === 'all') return rows
  return rows.filter((t) => {
    const k = txKind(t)
    return f === 'other' ? k !== 'income' && k !== 'expense' : k === f
  })
}

export function allTransactions(transactions: Transaction[], year: number, month: number, today: Date, filter: TxFilter = 'all') {
  const rows = monthRows(transactions, year, month)
  const s = monthSummary(transactions, year, month, today)
  // Totals and count always cover the whole month; only the listed days follow the filter.
  return { rows, days: groupByDay(filterRows(rows, filter)), income: s.income, expense: s.expense, count: rows.length }
}

/** Day header's right side: "จ่าย ฿X · รับ ฿Y"; a part that is 0 is left out. */
export const dayTotalsText = (g: Pick<DayGroup, 'expense' | 'income'>, fmt: (n: number) => string) =>
  [g.expense > 0 && `จ่าย ${fmt(g.expense)}`, g.income > 0 && `รับ ${fmt(g.income)}`].filter(Boolean).join(' · ')

/** How many whole days to render for the first `limit` rows (at least one day). */
export function daysForLimit(days: DayGroup[], limit: number) {
  let n = 0
  let count = 0
  while (n < days.length && count < limit) count += days[n++].rows.length
  return n
}

/** The row to focus when `id` is gone (deleted or moved away): the next row in list order, else the previous one. */
export function neighborId(days: DayGroup[], id: string): string | null {
  const ids = days.flatMap((g) => g.rows.map((r) => r.id))
  const i = ids.indexOf(id)
  if (i < 0) return null
  return ids[i + 1] ?? ids[i - 1] ?? null
}

/** JJ-171: totals of the ticked rows for the bulk delete dialog, split as `filterRows` splits them. */
export function pickedTotals(rows: Pick<Transaction, 'type' | 'metadata' | 'amount'>[]) {
  const sum = { expense: 0, income: 0, other: 0 }
  for (const t of rows) {
    const k = txKind(t)
    const key = k === 'expense' || k === 'income' ? k : 'other'
    sum[key] = round2(sum[key] + t.amount)
  }
  return sum
}

/** "จ่าย ฿X · รับ ฿Y · ชำระบัตร/โอนเก็บ ฿Z"; a part that is 0 is left out. */
export const pickedTotalsText = (s: ReturnType<typeof pickedTotals>, fmt: (n: number) => string) =>
  [s.expense > 0 && `จ่าย ${fmt(s.expense)}`, s.income > 0 && `รับ ${fmt(s.income)}`, s.other > 0 && `ชำระบัตร/โอนเก็บ ${fmt(s.other)}`].filter(Boolean).join(' · ')

/** True when a ticked row is a card bill payment or a loan payment (extra payments too): deleting it makes that amount owed again. */
export const reopensDebt = (rows: Pick<Transaction, 'type' | 'metadata'>[]) => rows.some((t) => t.type === 'CARD_BILL_PAYMENT' || isLoanPayment(t))
