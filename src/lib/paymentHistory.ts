import type { Transaction } from '../types/database'

/** Newest first by tx_date; ties by created_at desc, then id. Returns a copy. */
export function sortPayments(payments: Transaction[]): Transaction[] {
  const desc = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0)
  return [...payments].sort((a, b) => {
    const byDate = new Date(b.tx_date).getTime() - new Date(a.tx_date).getTime()
    return byDate || desc(a.created_at, b.created_at) || desc(a.id, b.id)
  })
}
