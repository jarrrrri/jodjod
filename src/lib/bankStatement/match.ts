// Bank account statements: which wallet a file belongs to, and the rows the user checks before
// they are saved, with the ones the app already has flagged so nothing is counted twice (JJ-43).
import type { Account, CreditCard, CustomCategory, Transaction } from '../../types/database'
import { INCOME_CATEGORY } from '../../types/database'
import { round2 } from '../calculators'
import { matchCustom, type CategoryRef } from '../categories'
import { detectExpenseCategory } from '../multiParser'
import { activeWallets, walletEffect } from '../wallets'
import type { BankLine, BankStatement } from './types'

// Wallet ------------------------------------------------------------------------------------------

export type WalletMatchStatus = 'same' | 'unknown' | 'other'

export interface WalletMatch {
  /** `same`: the wallet's saved bank + last 4 equal the file's. `unknown`: it has none (remembered on save). `other`: a different pair. */
  status: WalletMatchStatus
  /** The wallet in use that has the file's pair, if any (for "this statement belongs to X"). */
  owner: Account | null
}

type Paired = Pick<Account, 'statement_bank' | 'account_last4'>
const samePair = (a: Paired, s: Pick<BankStatement, 'bank' | 'accountLast4'>) => a.statement_bank === s.bank && a.account_last4 === s.accountLast4

export function walletMatch(statement: Pick<BankStatement, 'bank' | 'accountLast4'>, wallet: Account, wallets: Account[]): WalletMatch {
  const owner = activeWallets(wallets).find((w) => samePair(w, statement)) ?? null
  if (!wallet.statement_bank && !wallet.account_last4) return { status: 'unknown', owner }
  return { status: samePair(wallet, statement) ? 'same' : 'other', owner }
}

// Rows --------------------------------------------------------------------------------------------

/** Why a row starts unticked. */
export type BankFlag = 'done' | 'dup' | 'pay' | 'self'

export const BANK_FLAG_LABEL: Record<BankFlag, (ref?: string) => string> = {
  done: () => 'นำเข้าแล้ว',
  dup: (ref) => `อาจบันทึกไว้แล้ว${ref ? `: ${ref}` : ''}`,
  pay: () => 'ชำระบัตร ไม่นับเป็นรายจ่าย',
  self: () => 'อาจเป็นการโอนระหว่างบัญชีตัวเอง',
}

export interface BankRow {
  /** Index of the line in the statement. */
  id: string
  line: BankLine
  title: string
  /** Baht, always positive. */
  amount: number
  /** YYYY-MM-DD */
  date: string
  /** True for money in (incl. interest). */
  income: boolean
  category: CategoryRef
  flag?: BankFlag
  /** The existing item a `dup` row seems to repeat. */
  flagRef?: string
  on: boolean
  /** `pay`: the card this pays; null: none found, the user picks one (or saves it as an expense). */
  cardId: string | null
  /** `self`: the other wallet the user chose; set, the row is saved as a wallet transfer instead of income/expense. */
  toWalletId: string | null
}

export interface BankMatchData {
  transactions: Transaction[]
  cards: CreditCard[]
  custom: CustomCategory[]
}

export type BuildResult = { ok: true; rows: BankRow[] } | { ok: false; reason: string }

/** PO answer (e): a file whose numbers don't add up was misread, so its keys and signs can't be trusted. */
export const UNREADABLE_REASON = 'อ่านไฟล์นี้ได้ไม่ครบ ยอดไม่ตรงกับที่ธนาคารพิมพ์ จึงไม่บันทึกเพื่อกันข้อมูลผิด'

const DAY = 86_400_000
const satang = (n: number) => Math.round(Math.abs(n) * 100)

/** Saved from a statement into this wallet: either on it, or a transfer into it. */
const savedHere = (w: Account, t: Transaction) => !!t.metadata.statement && walletEffect(w, t) !== 0

// Card payments -----------------------------------------------------------------------------------

interface Issuer {
  words: string[]
  /** Names that mean a credit card on their own. */
  card: string[]
}
const ISSUERS: Issuer[] = [
  { words: ['scb', 'ไทยพาณิชย์'], card: ['cardx'] },
  { words: ['krungsri', 'กรุงศรี'], card: ['first choice', 'firstchoice'] },
  { words: ['kbank', 'kasikorn', 'กสิกร'], card: [] },
  { words: ['ttb', 'ทีทีบี', 'tmb', 'ทหารไทย'], card: [] },
  { words: ['uob'], card: [] },
  { words: ['krungthai', 'กรุงไทย', 'ktc'], card: [] },
  { words: ['bangkok bank', 'bbl', 'กรุงเทพ'], card: [] },
  { words: ['citi'], card: [] },
  { words: ['central', 'เซ็นทรัล'], card: ['the 1'] },
]
const CREDIT_WORD = /credit|card|บัตร/i
/** Spending with a debit card, whatever shop or bank the row names. A "direct debit" is not one: it often pays a card bill. */
const DEBIT_WORD = /(?<!direct\s*)debit|เดบิต/i

const issuersIn = (text: string) => {
  const t = text.toLowerCase()
  return ISSUERS.map((i, n) => ({ n, hit: i.words.some((w) => t.includes(w)), card: i.card.some((w) => new RegExp(`(?<![a-z0-9])${w}(?![a-z0-9])`).test(t)) })).filter((i) => i.hit || i.card)
}

/**
 * Whether a bank row pays a credit card, and which of the app's cards. A plain bank name (SCB, KBank)
 * needs a credit-card word or the card's last 4 digits too, so a transfer to one's own SCB account
 * is not a card payment. `card` is null when none of the app's cards fits (or several do).
 */
export function cardPaidBy(description: string, cards: CreditCard[]): { pays: boolean; card: CreditCard | null } {
  if (DEBIT_WORD.test(description)) return { pays: false, card: null }
  const named = issuersIn(description)
  const credit = CREDIT_WORD.test(description)
  const digits = (c: CreditCard) => !!c.last_four_digits && description.includes(c.last_four_digits)
  const hits = cards.filter((c) => {
    const mine = issuersIn(`${c.bank_name} ${c.card_name}`)
    return named.some((d) => mine.some((m) => m.n === d.n) && (d.card || credit || digits(c)))
  })
  const pays = hits.length > 0 || named.some((d) => d.card || credit)
  if (hits.length <= 1) return { pays, card: hits[0] ?? null }
  const exact = hits.filter(digits)
  return { pays, card: exact.length === 1 ? exact[0] : null }
}

// Own transfers -----------------------------------------------------------------------------------

const TITLE = /^(?:นางสาว|น\.ส\.|นส\.|นาย|นาง|mrs\.?|mr\.?|ms\.?|miss)\s*/i
const letters = (s: string) => s.toLowerCase().replace(TITLE, '').replace(/\+$/, '').replace(/[^\p{L}]/gu, '')

/** The counterparty in the description is the account holder: the name (without title) is a prefix of the holder's name or the reverse, at least 6 letters. */
export function looksLikeSelf(description: string, holderName?: string): boolean {
  if (!holderName) return false
  const holder = letters(holderName)
  // Bank rows put the name after the masked account ("PromptPay x1111 นาย ...", "... To SCB X4444 MR. ..."): keep what follows the last one.
  const masked = description.split(/\b[xX]\d{4}\b/)
  const text = masked[masked.length - 1].trim().replace(/^(?:โอนไป|โอนจาก|to|from|transfer\s+(?:to|from))\s+/i, '')
  const other = letters(text)
  if (holder.length < 6 || other.length < 6) return false
  return holder.startsWith(other) || other.startsWith(holder)
}

// Rows --------------------------------------------------------------------------------------------

/**
 * The rows of `statement` for `wallet`. First match wins; flagged rows start unticked:
 * `done` (key already saved here, counted per key) · `dup` (same amount within 3 days, one
 * existing item marks one row) · `pay` (card bill) · `self` (own transfer) · none (ticked).
 * Refuses a file whose numbers don't add up (`balanceChecks` false).
 */
export function buildBankRows(statement: BankStatement, wallet: Account, data: BankMatchData): BuildResult {
  if (!statement.balanceChecks) return { ok: false, reason: UNREADABLE_REASON }

  // Only this wallet's own items: the same key can be saved in another wallet.
  const mine = data.transactions.filter((t) => savedHere(wallet, t))
  const saved = new Map<string, number>()
  for (const t of mine) {
    const key = t.metadata.statement!.line
    saved.set(key, (saved.get(key) ?? 0) + 1)
  }

  // Typed in the app, or saved from a card statement (a card payment there twins this bank row), and
  // moving this wallet's money. Rows from a bank statement (`until`) are handled by `done` above.
  // A transfer the other wallet's statement saved into/out of this one: its mirror line is a twin too.
  const ownKeys = new Set(statement.lines.map((l) => l.key))
  const typed = data.transactions
    .filter((t) => !t.metadata.statement?.until || (t.metadata.transfer === 'wallet' && !ownKeys.has(t.metadata.statement.line)))
    .map((t) => ({ t, effect: walletEffect(wallet, t) }))
    .filter((x) => x.effect !== 0)
  const used = new Set<string>()

  const rows = statement.lines.map((line, i): BankRow => {
    const income = line.amount > 0
    const amount = round2(Math.abs(line.amount))
    const row: BankRow = { id: String(i), line, title: line.description, amount, date: line.date, income, category: categoryOf(line, data.custom), on: true, cardId: null, toWalletId: null }
    const flag = (f: BankFlag, ref?: string): BankRow => Object.assign(row, { flag: f, flagRef: ref, on: false })

    const left = saved.get(line.key) ?? 0
    if (left > 0) {
      saved.set(line.key, left - 1)
      return flag('done')
    }
    const when = new Date(`${line.date}T12:00:00`).getTime()
    const twin = typed.find(({ t, effect }) => !used.has(t.id) && effect > 0 === income && satang(effect) === satang(amount) && Math.abs(new Date(t.tx_date).getTime() - when) / DAY <= 3)
    if (twin) {
      used.add(twin.t.id)
      return flag('dup', twin.t.item_title)
    }
    const paid = income ? null : cardPaidBy(line.description, data.cards)
    if (paid?.pays) {
      row.cardId = paid.card?.id ?? null
      row.flag = 'pay'
      row.flagRef = paid.card?.card_name
      row.on = !!paid.card
      return row
    }
    return looksLikeSelf(line.description, statement.holderName) ? flag('self') : row
  })
  return { ok: true, rows }
}

function categoryOf(line: BankLine, custom: CustomCategory[]): CategoryRef {
  if (line.amount > 0) return matchCustom(line.description, custom, 'in') ?? { category: INCOME_CATEGORY, category_id: null }
  const guess = detectExpenseCategory(line.description.replace(/\s+/g, ''))
  return matchCustom(line.description, custom, 'out') ?? { category: guess === 'อื่นๆ' ? detectExpenseCategory(line.description) : guess, category_id: null }
}
