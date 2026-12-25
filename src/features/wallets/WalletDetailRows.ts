// The rows of a wallet's history (JJ-15, W2), kept apart from the screen so they can be tested.
// How much each row adds or takes comes from `walletEffect`; nothing here works out a balance.
import { categoryStyle } from '../../lib/categories'
import { dayMonth, shortDate } from '../../lib/format'
import { walletEffect } from '../../lib/wallets'
import type { Account, CustomCategory, Transaction } from '../../types/database'

/** Rows shown at first, and added by each "ดูเพิ่ม". */
export const PAGE_SIZE = 50

export type WalletFilter = 'all' | 'in' | 'out' | 'xfer'

export const WALLET_FILTERS: { id: WalletFilter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'in', label: 'เงินเข้า' },
  { id: 'out', label: 'เงินออก' },
  { id: 'xfer', label: 'โอน' },
]

/**
 * In and out go by what the row did to this wallet, so money moved from another wallet is listed
 * under "เงินเข้า" here and "เงินออก" there. Transfers: every kind of TRANSFER, both ways.
 */
export function matchesFilter(row: Pick<WalletRow, 'kind' | 'amount'>, filter: WalletFilter) {
  switch (filter) {
    case 'all':
      return true
    case 'in':
      return row.amount > 0
    case 'out':
      return row.amount < 0
    case 'xfer':
      return row.kind === 'xfer'
  }
}

export type RowKind = 'in' | 'out' | 'xfer'

export interface WalletRow {
  tx: Transaction
  kind: RowKind
  title: string
  detail: string
  /** What the row did to this wallet: below zero is money out. */
  amount: number
}

export interface WalletDay {
  key: string
  label: string
  rows: WalletRow[]
}

/** The colours of the design: in, out, transfer. */
export const ROW_COLOR: Record<RowKind, string> = { in: '#047857', out: '#BE123C', xfer: '#334155' }

const XFER_DETAIL = 'โอนระหว่างกระเป๋า · ไม่นับเป็นรายรับ/รายจ่าย'

/**
 * The other side of a transfer, from this wallet's point of view. A wallet transfer goes from
 * `account_id` (none: the default wallet) to `to_account_id`; an old deposit goes from the default
 * wallet (or `to_account_id`, once pinned) into `account_id`, a withdrawal the other way.
 */
function transferTitle(wallet: Account, t: Transaction, effect: number, accounts: Account[], main: Account | undefined) {
  const byId = (id: string | null | undefined) => (id == null ? undefined : accounts.find((a) => a.id === id))
  // A deposit or withdrawal names its wallet side once the default wallet has changed (JJ-38).
  const side = t.to_account_id == null ? main : byId(t.to_account_id)
  const [from, to] =
    t.metadata.transfer === 'wallet'
      ? [t.account_id == null ? main : byId(t.account_id), byId(t.to_account_id)]
      : t.metadata.transfer === 'withdraw'
        ? [byId(t.account_id), side]
        : [side, byId(t.account_id)]
  const outgoing = effect < 0
  const other = outgoing ? to : from
  if (!other || other.id === wallet.id) return t.item_title
  return outgoing ? `โอนไป ${other.name}` : `รับโอนจาก ${other.name}`
}

/** One row of the wallet's history, or null when the row does not touch the wallet. */
export function walletRow(
  wallet: Account,
  t: Transaction,
  accounts: Account[],
  categories: CustomCategory[],
  main: Account | undefined = accounts.find((a) => a.is_default),
): WalletRow | null {
  const amount = walletEffect(wallet, t)
  if (amount === 0) return null
  if (t.type === 'TRANSFER') return { tx: t, kind: 'xfer', title: transferTitle(wallet, t, amount, accounts, main), detail: XFER_DETAIL, amount }
  const label = categoryStyle(t, categories).label
  if (t.type === 'INCOME') return { tx: t, kind: 'in', title: t.item_title, detail: `รายรับ · ${label}`, amount }
  return { tx: t, kind: 'out', title: t.item_title, detail: `รายจ่าย · ${label}`, amount }
}

/** Every row of the wallet that passes the filter, newest first. */
export function walletRows(wallet: Account, transactions: Transaction[], accounts: Account[], categories: CustomCategory[], filter: WalletFilter): WalletRow[] {
  const main = accounts.find((a) => a.is_default)
  const rows: { row: WalletRow; time: number }[] = []
  for (const t of transactions) {
    const row = walletRow(wallet, t, accounts, categories, main)
    if (row && matchesFilter(row, filter)) rows.push({ row, time: new Date(t.tx_date).getTime() })
  }
  rows.sort((a, b) => b.time - a.time || b.row.tx.created_at.localeCompare(a.row.tx.created_at))
  return rows.map((r) => r.row)
}

/** "วันนี้ · 20 ธ.ค.", "18 ธ.ค.", or with the year ("18 ธ.ค. 68") when it is not this year's. */
export function dayLabel(d: Date, today: Date) {
  if (d.toDateString() === today.toDateString()) return `วันนี้ · ${dayMonth(d)}`
  return d.getFullYear() === today.getFullYear() ? dayMonth(d) : shortDate(d)
}

/** Rows (already newest first) in groups of one day each. */
export function groupByDay(rows: WalletRow[], today: Date): WalletDay[] {
  const days: WalletDay[] = []
  for (const row of rows) {
    const d = new Date(row.tx.tx_date)
    const key = d.toDateString()
    const last = days[days.length - 1]
    if (last?.key === key) last.rows.push(row)
    else days.push({ key, label: dayLabel(d, today), rows: [row] })
  }
  return days
}

/** The last row of "ทั้งหมด": what the wallet started with, when there was anything. */
export function openingRow(wallet: Pick<Account, 'base_amount' | 'created_at'>, filter: WalletFilter) {
  if (filter !== 'all' || !(wallet.base_amount > 0)) return null
  const made = new Date(wallet.created_at)
  return { label: Number.isNaN(made.getTime()) ? 'ยอดยกมา' : `ยอดยกมา ${shortDate(made)}`, amount: wallet.base_amount }
}
