import { db } from '../lib/db'
import type { CreditCard, NewCard } from '../types/database'

/** Cards with the same sort_order stay in the order they were added. */
export const sortCards = (cards: CreditCard[]) => [...cards].sort((a, b) => a.sort_order - b.sort_order)
// The defaults cover rows saved before migrations 0004 and 0008.
export const listCards = async () =>
  sortCards((await db.list('credit_cards')).map((c) => ({ ...c, sort_order: c.sort_order ?? 0, limit_group: c.limit_group ?? null })))
export const addCard = (card: NewCard) => db.insert('credit_cards', [card])
export const updateCard = (id: string, patch: Partial<CreditCard>) => db.update('credit_cards', id, patch)
/** Installments and subscriptions go with the card; past transactions stay. */
export const deleteCard = (id: string) => db.remove('credit_cards', id)
