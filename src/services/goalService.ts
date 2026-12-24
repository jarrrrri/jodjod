import { db } from '../lib/db'
import type { Goal, NewGoal } from '../types/database'

/** Before migration 0016 there is no goals table: show none rather than fail to load. */
export async function listGoals(): Promise<Goal[]> {
  try {
    return await db.list('goals')
  } catch (err) {
    if ((err as { code?: string }).code === 'PGRST205') return []
    throw err
  }
}
export const addGoal = (item: NewGoal) => db.insert('goals', [item])
export const updateGoal = (id: string, patch: Partial<Goal>) => db.update('goals', id, patch)
