import { INCOME_CATEGORY, type CreditCard, type CustomCategory, type Transaction } from '../types/database'
import { matchCustom } from './categories'
import { detectExpenseCategory } from './multiParser'

type Patch = Partial<Transaction>

/** Money in is never on a card, so the category and card are kept aside for switching back. */
export function toIncome(t: Transaction): Patch {
  const { category, category_id, payment_method, card_id, card_name_snapshot } = t
  return {
    type: 'INCOME',
    category: INCOME_CATEGORY,
    category_id: null,
    payment_method: 'CASH_TRANSFER',
    card_id: null,
    card_name_snapshot: null,
    is_edited: true,
    metadata: { ...t.metadata, before_income: { category, category_id, payment_method, card_id, card_name_snapshot } },
  }
}

export function toExpense(t: Transaction, cards: Pick<CreditCard, 'id'>[], custom: CustomCategory[]): Patch {
  const { before_income: before, ...metadata } = t.metadata
  return {
    type: 'EXPENSE',
    category: detectExpenseCategory(t.item_title),
    category_id: null,
    ...(before ?? matchCustom(t.item_title, custom, 'out')),
    // The category and the card may have been deleted since; the card's name is still shown.
    ...(before && { category_id: custom.some((c) => c.id === before.category_id) ? before.category_id : null }),
    card_id: cards.some((c) => c.id === before?.card_id) ? before!.card_id : null,
    is_edited: true,
    metadata,
  }
}

/** What to change so every item is money in (or out). Bill payments and items already right are left alone. */
export function switchDirection(items: Transaction[], income: boolean, cards: Pick<CreditCard, 'id'>[], custom: CustomCategory[] = []) {
  return items
    .filter((t) => t.type === (income ? 'EXPENSE' : 'INCOME'))
    .map((t) => ({ before: t, patch: income ? toIncome(t) : toExpense(t, cards, custom) }))
}
