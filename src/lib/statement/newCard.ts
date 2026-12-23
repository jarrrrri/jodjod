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
