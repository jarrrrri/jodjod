import type { Account, CreditCard, Transaction } from '../types/database'

/** What is shown when nothing is left of the name. */
export const GONE_NAME = { card: 'บัตรที่ลบแล้ว', account: 'บัญชีที่ลบแล้ว', wallet: 'กระเป๋าที่ลบแล้ว' } as const

/** JJ-82: "<name> (ลบแล้ว)", or the fallback of `kind` when the name is unknown or blank. Never blank, never "null". */
export const goneLabel = (name: string | null | undefined, kind: keyof typeof GONE_NAME) => (name?.trim() ? `${name.trim()} (ลบแล้ว)` : GONE_NAME[kind])

type CardName = Pick<CreditCard, 'id' | 'card_name'>

/**
 * How a transaction names its card: the card's name while it is in use; once deleted, the deleted
 * row's name, then `card_name_snapshot`, marked "(ลบแล้ว)"; else "บัตรที่ลบแล้ว".
 */
export function cardLabel(t: Pick<Transaction, 'card_id' | 'card_name_snapshot'>, cards: CardName[], deletedCards: CardName[] = []) {
  const live = t.card_id ? cards.find((c) => c.id === t.card_id) : undefined
  if (live) return live.card_name
  return goneLabel(deletedCardName(t, deletedCards), 'card')
}

/** The name a deleted card had: its deleted row's, else `card_name_snapshot`; undefined when blank. */
export function deletedCardName(t: Pick<Transaction, 'card_id' | 'card_name_snapshot'>, deletedCards: CardName[]) {
  const gone = t.card_id ? deletedCards.find((c) => c.id === t.card_id) : undefined
  return (gone?.card_name || t.card_name_snapshot)?.trim() || undefined
}

/** How a transaction names its savings or investment account: "(ลบแล้ว)" after a deleted one, "บัญชีที่ลบแล้ว" when none is left. */
export const accountLabel = (a: Pick<Account, 'name' | 'archived_at'> | undefined) =>
  !a ? GONE_NAME.account : a.archived_at != null ? goneLabel(a.name, 'account') : a.name

type Linked = Pick<Transaction, 'card_id' | 'account_id' | 'to_account_id'>

/** JJ-82: the loaded rows that stay linked to the card or account once it is deleted. */
export const linkedCount = (transactions: Linked[], kind: 'card' | 'account', id: string) =>
  transactions.filter((t) => (kind === 'card' ? t.card_id === id : t.account_id === id || t.to_account_id === id)).length

/** The line of the delete confirm that says how many rows stay; empty with none. */
export const linkedLine = (count: number, kind: 'card' | 'account') =>
  count > 0 ? `มี ${count} รายการผูกกับ${kind === 'card' ? 'บัตรนี้' : 'บัญชีนี้'} รายการจะยังอยู่` : ''

/** Body of the delete confirm for a card: count line (if any), the plans sentence, the debt sentence. */
export const cardDeleteBody = (count: number) =>
  [
    linkedLine(count, 'card'),
    'รายการผ่อนและรายจ่ายประจำของบัตรนี้จะถูกลบด้วย ส่วนรายการที่เคยบันทึกไว้ยังอยู่ในประวัติ',
    'ยอดค้างของบัตรนี้จะไม่นับในหนี้บัตรอีก',
  ]
    .filter(Boolean)
    .join(' ')

/** Body of the delete confirm for an investment or savings account. */
export const accountDeleteBody = (count: number) =>
  [linkedLine(count, 'account'), 'ลบออกจากหน้าบัญชีของฉัน ประวัติการฝาก/ถอนในแชทยังอยู่ ไม่กระทบเงินสดคงเหลือ'].filter(Boolean).join(' ')
