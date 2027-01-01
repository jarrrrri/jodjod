import type { Transaction } from '../types/database'
import { groupByDay, monthRows, txKind } from './allTransactions'
import { monthSummary } from './calculators'
import type { CategoryRef } from './categories'

/** Key the summary pie groups by: the user's own category id, else the built-in name ("อื่นๆ" rows never mix with own ones). */
export const categoryKey = (ref: CategoryRef) => ref.category_id ?? ref.category

/**
 * One category's spending in a month (JJ-172): the rows behind one row of "ใช้จ่ายตามหมวด".
 * Amount, count and percent come from `monthSummary().categories`, so they equal the tapped summary row;
 * rows are the same spending rows (no income, transfers, card bill or loan payments), newest first, by day.
 */
export function categoryTransactions(transactions: Transaction[], year: number, month: number, today: Date, ref: CategoryRef) {
  const key = categoryKey(ref)
  const s = monthSummary(transactions, year, month, today)
  const entry = s.categories.find((c) => c.key === key)
  const rows = monthRows(transactions, year, month).filter((t) => txKind(t) === 'expense' && categoryKey(t) === key)
  return {
    days: groupByDay(rows),
    amount: entry?.amount ?? 0,
    count: entry?.count ?? 0,
    /** Share of the month's spending (the pie's total); 0 when there is none, never NaN. */
    percent: entry && s.expense > 0 ? entry.percent : 0,
  }
}
