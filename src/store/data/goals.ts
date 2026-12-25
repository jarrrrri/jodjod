import * as goalService from '../../services/goalService'
import type { Goal, GoalKind, NewGoal } from '../../types/database'
import { useData, commit, without, patched, find, serverFields, newId } from './core'

// Goals (JJ-83) -------------------------------------------------------------

/** What the goal screens fill in; the rest is set here. */
export type GoalInput = Omit<NewGoal, 'id' | 'status' | 'completed_at'>

/** The user's active goal of that kind, if any. */
export const activeGoal = (goals: Goal[], kind: GoalKind) => goals.find((g) => g.kind === kind && g.status === 'active')

function setGoal(id: string, patch: Partial<Goal>) {
  const before = find(useData.getState().goals, id)
  if (!before) return Promise.resolve(false)
  const full = { ...patch, updated_at: new Date().toISOString() }
  return commit(
    (d) => ({ goals: patched(d.goals, id, full) }),
    (d) => ({ goals: patched(d.goals, id, before) }),
    // updated_at is set by the database.
    () => goalService.updateGoal(id, patch),
  )
}

/** Starts a goal. An active goal of the same kind is ended first, as the database allows only one. */
export async function createGoal(input: GoalInput) {
  const old = activeGoal(useData.getState().goals, input.kind)
  if (old && !(await endGoal(old.id))) return false
  const row: NewGoal = { ...input, id: newId(), status: 'active', completed_at: null }
  const now = new Date().toISOString()
  const saved = await commit(
    (d) => ({ goals: [...d.goals, { ...row, ...serverFields(), updated_at: now }] }),
    (d) => ({ goals: without(d.goals, row.id) }),
    () => goalService.addGoal(row),
  )
  // The new goal did not save: the old one comes back rather than leaving none.
  if (!saved && old) await setGoal(old.id, { status: 'active' })
  return saved
}

/** Changes what the user set, e.g. the target month. */
export const updateGoal = (id: string, patch: Partial<Pick<Goal, 'name' | 'target_amount' | 'target_month' | 'account_id' | 'start_date' | 'start_amount' | 'monthly_amount'>>) =>
  setGoal(id, patch)

/** The user stopped the goal ("เลิกเป้านี้"). */
export const endGoal = (id: string) => setGoal(id, { status: 'ended' })

/** The goal was reached and the user tapped "เสร็จ". */
export const completeGoal = (id: string) => setGoal(id, { status: 'done', completed_at: new Date().toISOString() })
