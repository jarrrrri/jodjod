import { db } from '../lib/db'
import type { CreditCard, NewCard } from '../types/database'

export const listCards = () => db.list('credit_cards')
export const addCard = (card: NewCard) => db.insert('credit_cards', [card])
export const updateCard = (id: string, patch: Partial<CreditCard>) => db.update('credit_cards', id, patch)
/** Installments and subscriptions go with the card; past transactions stay. */
export const deleteCard = (id: string) => db.remove('credit_cards', id)
