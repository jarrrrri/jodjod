// Turns statement lines into rows the user checks before they are saved, and spots the ones
// the app already has, so nothing is counted twice.
import { sameCut } from '../billingCycle'
import type { CardView } from '../calculators'
import { round2 } from '../calculators'
import { matchCustom, type CategoryRef } from '../categories'
import { detectExpenseCategory } from '../multiParser'
import type { CustomCategory, Subscription, Transaction } from '../../types/database'
import { plansOf } from './installments'
import type { Statement, StatementLine } from './types'

/** Why a row starts unticked. */
export type ImportFlag = 'sub' | 'inst' | 'plan' | 'pay' | 'credit' | 'cash' | 'dup' | 'done' | 'converted'

export interface ImportRow {
  id: string
  /** Index into the statement's cards. */
  card: number
  line: StatementLine
  title: string
  /** Baht, always positive. */
  amount: number
  /** YYYY-MM-DD, the day the card was used. */
  date: string
  category: CategoryRef
  flag?: ImportFlag
  /** What it seems to repeat, e.g. a subscription's name. */
  flagRef?: string
  on: boolean
  /** A payment to the card: saved as a bill payment, not an expense. */
  payment: boolean
  /** Credits and refunds only show what the bank did; they can't be saved. */
  locked: boolean
}

export const FLAG_LABEL: Record<ImportFlag, (ref?: string) => string> = {
  sub: (ref) => `อาจซ้ำกับรายการประจำ${ref ? ` ${ref}` : ''}`,
  inst: (ref) => (ref ? `มีในรายการผ่อน ${ref} แล้ว` : 'ค่างวดผ่อน นับแยกในรายการผ่อน'),
  plan: () => 'งวดผ่อน ดูด้านบน',
  pay: () => 'ชำระบัตร ไม่นับเป็นรายจ่าย',
  credit: () => 'เครดิต / เงินคืน ไม่บันทึก',
  cash: () => 'เบิกเงินสด ไม่ใช่รายจ่าย',
  dup: (ref) => `อาจบันทึกไว้แล้ว${ref ? `: ${ref}` : ''}`,
  done: () => 'นำเข้าจากไฟล์นี้ไปแล้ว',
  converted: () => 'แปลงเป็นผ่อนแล้ว',
}

/** A purchase the bank turned into an installment plan reverses itself (Krungsri "REV-FC ..."). */
const isConversion = (l: StatementLine) => l.kind === 'credit' && /^REV-FC\b/i.test(l.description)

/**
 * Indexes of the purchases turned into installments, and of the lines reversing them: same amount,
 * same day of use. Each reversal takes one purchase. The plan's periods are counted apart.
 */
function conversions(lines: StatementLine[]): Set<number> {
  const out = new Set<number>()
  lines.forEach((rev, ri) => {
    if (!isConversion(rev)) return
    const pi = lines.findIndex((l, i) => !out.has(i) && l.kind === 'purchase' && l.txDate === rev.txDate && Math.round(l.amount * 100) === -Math.round(rev.amount * 100))
    if (pi < 0) return
    out.add(pi).add(ri)
  })
  return out
}

const DAY = 86_400_000
const dayOf = (iso: string) => new Date(`${iso}T12:00:00`)
const daysApart = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) / DAY

export interface MatchData {
  transactions: Transaction[]
  subscriptions: Subscription[]
  custom: CustomCategory[]
}

/** `cards[i]` is the app's card for the statement's card `i`, or null when it has none. */
export function buildRows(statement: Statement, cards: (CardView | null)[], data: MatchData): ImportRow[] {
  const rows: ImportRow[] = []
  statement.cards.forEach((sc, ci) => {
    const card = cards[ci]
    const own = card ? data.transactions.filter((t) => t.card_id === card.id) : []
    const converted = conversions(sc.lines)
    // Plans are handled in their own section once the card is chosen.
    const planLines = new Set(card ? plansOf(statement, ci).flatMap((p) => p.lines) : [])
    sc.lines.forEach((line, li) => {
      const id = `${ci}:${li}`
      const amount = round2(Math.abs(line.amount))
      const row: ImportRow = { id, card: ci, line, title: line.description, amount, date: line.txDate, category: categoryOf(line, data.custom), on: true, payment: false, locked: false }
      const flag = (f: ImportFlag, ref?: string) => Object.assign(row, { flag: f, flagRef: ref, on: false })

      if (own.some((t) => t.metadata.statement?.fp === statement.fingerprint && t.metadata.statement.line === id)) flag('done')
      else if (converted.has(li)) Object.assign(flag('converted'), { locked: line.kind === 'credit' })
      else if (line.kind === 'credit') Object.assign(flag('credit'), { locked: true })
      else if (line.kind === 'payment') Object.assign(flag('pay'), { payment: true })
      else if (line.kind === 'cash_advance') flag('cash')
      else if (planLines.has(li)) flag('plan')
      else if (line.kind === 'installment') flag('inst', card?.installments.find((i) => !i.closed && Math.abs(i.monthly_amount - amount) < 1)?.item_name)
      else {
        const when = dayOf(line.txDate)
        const sub = card?.subscriptions.find((s) => Math.abs(s.monthly_amount - amount) < 1 || line.description.toLowerCase().includes(s.service_name.toLowerCase()))
        const same = own.find((t) => t.type === 'EXPENSE' && Math.abs(t.amount - amount) < 0.01 && daysApart(new Date(t.tx_date), when) <= 3)
        if (same) flag('dup', same.item_title)
        else if (sub) flag('sub', sub.service_name)
      }
      rows.push(row)
    })
  })
  return rows
}

function categoryOf(line: StatementLine, custom: CustomCategory[]): CategoryRef {
  if (line.kind === 'interest' || line.kind === 'fee' || line.kind === 'installment') return { category: 'บิล', category_id: null }
  if (line.kind !== 'purchase') return { category: 'อื่นๆ', category_id: null }
  // Statements write "GRAB FOOD" for what people type as "grabfood".
  const guess = detectExpenseCategory(line.description.replace(/\s+/g, ''))
  return matchCustom(line.description, custom, 'out') ?? { category: guess === 'อื่นๆ' ? detectExpenseCategory(line.description) : guess, category_id: null }
}

/** Whether this file was imported before. */
export const importedBefore = (statement: Statement, transactions: Transaction[]) =>
  transactions.some((t) => t.metadata.statement?.fp === statement.fingerprint)

/**
 * The card's normal spending once its balance follows the statement: the statement's balance, less
 * the installment periods it bills (the app counts those apart, if the card has installments), plus
 * what the app has on the card after the statement date (payments: from the statement day on, unless
 * the statement already prints them). `tracksInstallments`: whether the app counts the card's
 * installments apart once saved; by default, when the card has open ones.
 */
export function normalFromStatement(statement: Statement, index: number, card: CardView, transactions: Transaction[], tracksInstallments = card.installments.some((i) => !i.closed)) {
  // The card has a later bill stored, whose total holds this file's rows already: its balance stays (JJ-141).
  if (card.bill_date && card.bill_date > statement.statementDate && !sameCut(card.bill_date, statement.statementDate)) return card.normalSigned
  const sc = statement.cards[index]
  // Charges of the statement day are on the statement; payments of that day pay it (JJ-58).
  const after = dayOf(statement.statementDate).getTime()
  // Rows saved from this very file are in its balance already.
  const own = transactions.filter((t) => t.card_id === card.id && t.metadata.statement?.fp !== statement.fingerprint)
  // A payment the bank posted on the statement day is printed and in the balance: skip the app's
  // payment of that day with the same amount (each printed line once).
  const printed = sc.lines.filter((l) => l.kind === 'payment' && l.postDate === statement.statementDate).map((l) => Math.round(Math.abs(l.amount) * 100))
  const notPrinted = (t: Transaction) => {
    if (new Date(t.tx_date).getTime() >= after + DAY / 2) return true
    const i = printed.indexOf(Math.round(t.amount * 100))
    if (i < 0) return true
    printed.splice(i, 1)
    return false
  }
  const charged = own.filter((t) => t.type === 'EXPENSE' && new Date(t.tx_date).getTime() > after + DAY / 2).reduce((n, t) => n + t.amount, 0)
  const paid = own
    .filter((t) => t.type === 'CARD_BILL_PAYMENT' && new Date(t.tx_date).getTime() >= after - DAY / 2)
    .filter(notPrinted)
    .reduce((n, t) => n + t.amount - (t.metadata.payment?.pay_type?.startsWith('installment') ? t.amount : (t.metadata.payment?.installment_amount ?? 0)), 0)
  const installments = tracksInstallments ? sc.lines.filter((l) => l.kind === 'installment').reduce((n, l) => n + l.amount, 0) : 0
  return round2(sc.totalBalance - installments + charged - paid)
}
