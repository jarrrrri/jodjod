import { db } from '../lib/db'
import type { Loan, NewLoan } from '../types/database'

/** Before migration 0008 there is no loans table: show none rather than fail to load. */
export async function listLoans(): Promise<Loan[]> {
  try {
    return await db.list('loans')
  } catch (err) {
    if ((err as { code?: string }).code === 'PGRST205') return []
    throw err
  }
}
export const addLoan = (item: NewLoan) => db.insert('loans', [item])
export const updateLoan = (id: string, patch: Partial<Loan>) => db.update('loans', id, patch)
/** Its payments stay in the history as expenses. */
export const deleteLoan = (id: string) => db.remove('loans', id)
