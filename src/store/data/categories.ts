import * as categoryService from '../../services/categoryService'
import { type CustomCategory, type NewCategory } from '../../types/database'
import { useData, commit, without, patched, find, serverFields, newId } from './core'

// Categories ----------------------------------------------------------------

export function addCategory(item: Omit<NewCategory, 'id'>) {
  const row = { id: newId(), ...item }
  void commit(
    (d) => ({ categories: [...d.categories, { ...row, ...serverFields() }] }),
    (d) => ({ categories: without(d.categories, row.id) }),
    () => categoryService.addCategory(row),
  )
  return row.id
}

export function updateCategory(id: string, patch: Partial<CustomCategory>) {
  const before = find(useData.getState().categories, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ categories: patched(d.categories, id, patch) }),
    (d) => ({ categories: patched(d.categories, id, before) }),
    () => categoryService.updateCategory(id, patch),
  )
}

/** Its transactions and recurring items go back to 'อื่นๆ' or 'รายรับ', which they already hold in `category`. */
export function deleteCategory(id: string) {
  const { categories, transactions, subscriptions } = useData.getState()
  const before = find(categories, id)
  if (!before) return Promise.resolve(false)
  const txIds = new Set(transactions.filter((t) => t.category_id === id).map((t) => t.id))
  const subIds = new Set(subscriptions.filter((s) => s.category_id === id).map((s) => s.id))
  const set = <T extends { id: string; category_id: string | null }>(list: T[], ids: Set<string>, to: string | null) =>
    list.map((x) => (ids.has(x.id) ? { ...x, category_id: to } : x))
  return commit(
    (d) => ({ categories: without(d.categories, id), transactions: set(d.transactions, txIds, null), subscriptions: set(d.subscriptions, subIds, null) }),
    (d) => ({ categories: [...d.categories, before], transactions: set(d.transactions, txIds, id), subscriptions: set(d.subscriptions, subIds, id) }),
    () => categoryService.deleteCategory(id),
  )
}

