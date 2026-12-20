import { INCOME_CATEGORY, type CreditCard, type Transaction } from '../types/database'
import { detectExpenseCategory } from './multiParser'

type Patch = Partial<Transaction>

/** Money in is never on a card, so the category and card are kept aside for switching back. */
export function toIncome(t: Transaction): Patch {
  const { category, payment_method, card_id, card_name_snapshot } = t
  return {
    type: 'INCOME',
    category: INCOME_CATEGORY,
    payment_method: 'CASH_TRANSFER',
    card_id: null,
    card_name_snapshot: null,
    is_edited: true,
    metadata: { ...t.metadata, before_income: { category, payment_method, card_id, card_name_snapshot } },
  }
}

export function toExpense(t: Transaction, cards: Pick<CreditCard, 'id'>[]): Patch {
  const { before_income: before, ...metadata } = t.metadata
  return {
    type: 'EXPENSE',
    category: detectExpenseCategory(t.item_title),
    ...before,
    // The card may have been deleted since; its name is still shown.
    card_id: cards.some((c) => c.id === before?.card_id) ? before!.card_id : null,
    is_edited: true,
    metadata,
  }
}

/** What to change so every item is money in (or out). Bill payments and items already right are left alone. */
export function switchDirection(items: Transaction[], income: boolean, cards: Pick<CreditCard, 'id'>[]) {
  return items
    .filter((t) => t.type === (income ? 'EXPENSE' : 'INCOME'))
    .map((t) => ({ before: t, patch: income ? toIncome(t) : toExpense(t, cards) }))
}
