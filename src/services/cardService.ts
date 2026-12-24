import { db } from '../lib/db'
import type { CreditCard, NewCard } from '../types/database'

/** Cards with the same sort_order stay in the order they were added. */
export const sortCards = (cards: CreditCard[]) => [...cards].sort((a, b) => a.sort_order - b.sort_order)
// The defaults cover rows saved before migrations 0004 and 0008.
export const listCards = async () =>
  sortCards((await db.list('credit_cards')).map((c) => ({ ...c, sort_order: c.sort_order ?? 0, limit_group: c.limit_group ?? null })))
export const addCard = (card: NewCard) => db.insert('credit_cards', [card])
export const updateCard = (id: string, patch: Partial<CreditCard>) => db.update('credit_cards', id, patch)
/**
 * JJ-82: hides the card (`delete_card`, migration 0014). Its installments and subscriptions are
 * deleted with it; its transactions keep `card_id`. One already deleted, e.g. on another device,
 * answers P0002: it is gone as asked, so that is not an error.
 */
export async function deleteCard(id: string, deleted_at: string) {
  try {
    await db.rpc('delete_card', { p_card: id, p_deleted_at: deleted_at })
  } catch (err) {
    if ((err as { code?: string }).code === 'P0002') return
    throw err
  }
}
