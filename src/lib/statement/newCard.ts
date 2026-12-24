// What the "add card" form starts with when a statement's card is not in the app yet.
import { bankColor } from '../banks'
import type { CreditCard } from '../../types/database'
import { BANK_LABEL, type Statement, type StatementBank } from './types'

/** The form's bank chip for each bank that prints statements. CardX is under SCB for now (JJ-30). */
export const CARD_BANK: Record<StatementBank, string> = { ttb: 'TTB', uob: 'UOB', krungsri: 'Krungsri', cardx: 'SCB' }

export interface CardDraft {
  bank: string
  color: string
  name: string
  last4: string
  /** null: not on the statement; the user types it. */
  limit: number | null
  /** What is used on the card: the statement's balance. */
  balance: number
  statementDay: number
  /** null: not on the statement; the user types it. */
  dueDay: number | null
  /** A card of the app whose credit limit this one shares, or null. */
  shareWith: string | null
}

const dayOf = (iso?: string) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? Number(iso.slice(8, 10)) : null)

/**
 * `matched[i]` is the app's card chosen for the statement's card `i`, or null. A UOB statement
 * prints the limit all its cards share, so a UOB card offers to share it with one already matched.
 */
export function cardDraftFrom(statement: Statement, cardIndex: number, matched: (Pick<CreditCard, 'id' | 'bank_name'> | null)[]): CardDraft {
  const sc = statement.cards[cardIndex]
  const bank = CARD_BANK[statement.bank]
  const share = statement.bank === 'uob' ? matched.find((c, i) => i !== cardIndex && c?.bank_name === bank) : null
  return {
    bank,
    color: bankColor(bank),
    name: sc.product?.trim() || `${BANK_LABEL[statement.bank]} บัตรเครดิต`,
    last4: sc.last4,
    limit: statement.creditLimit && statement.creditLimit > 0 ? statement.creditLimit : null,
    balance: Math.max(0, sc.totalBalance),
    statementDay: dayOf(statement.statementDate) ?? 1,
    dueDay: dayOf(statement.dueDate),
    shareWith: share?.id ?? null,
  }
}

/** The yearly interest a card starts with when added without the form; as the form's default. */
export const DEFAULT_APR = 16

/** A new card's row straight from a statement draft, as the card form saves it (JJ-93). */
export interface DraftCardRow {
  bank_name: string
  card_name: string
  last_four_digits: string
  card_color: string
  credit_limit: number
  initial_balance: number
  interest_rate: number
  statement_day: number
  due_day: number
  is_pinned: boolean
}

/**
 * The card row for a draft when the statement says all the form needs, or null when something is
 * missing (no limit, no due day, no 4 digits): then the user fills it in the card form.
 */
export function cardRowFrom(draft: CardDraft): DraftCardRow | null {
  if (!draft.limit || draft.limit <= 0 || !draft.dueDay || !/^\d{4}$/.test(draft.last4)) return null
  return {
    bank_name: draft.bank,
    card_name: draft.name,
    last_four_digits: draft.last4,
    card_color: draft.color,
    credit_limit: draft.limit,
    initial_balance: draft.balance,
    interest_rate: DEFAULT_APR,
    statement_day: draft.statementDay,
    due_day: draft.dueDay,
    is_pinned: false,
  }
}

/**
 * JJ-93: the statement cards that will be added as new cards: no app card chosen and "เพิ่มเป็นบัตรใหม่"
 * picked (with no cards in the app there is nothing else to pick). In statement order.
 */
export function newCardIndexes(cardIds: (string | null)[], choices: ('new' | 'existing')[], appHasCards: boolean): number[] {
  return cardIds.flatMap((id, i) => (!id && (!appHasCards || (choices[i] ?? 'new') === 'new') ? [i] : []))
}

/** The new cards the user left ticked in the "พบบัตรใหม่" list. */
export const tickedCards = (indexes: number[], unticked: number[]) => indexes.filter((i) => !unticked.includes(i))
