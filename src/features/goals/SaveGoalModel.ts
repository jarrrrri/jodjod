// JJ-86: what S2's start button does, kept out of the screen so it can be tested without a DOM.
import { newSaveGoal, rebindSaveGoal } from '../../lib/goals'
import { addWallet, createGoal, updateGoal, useData } from '../../store/data'
import { showToast } from '../../store/ui'
import type { Goal } from '../../types/database'

/** Adds a `save` wallet with nothing in it; its id once saved, else null (the store showed the error). */
export async function addGoalWallet(name: string): Promise<string | null> {
  const before = new Set(useData.getState().accounts.map((a) => a.id))
  const adding = addWallet({ kind: 'save', name: name.trim() || 'เงินเก็บ', base: 0 })
  // The new row is in the store at once; its id is the one that was not there before.
  const id = useData.getState().accounts.find((a) => !before.has(a.id))?.id ?? null
  return (await adding) ? id : null
}

interface Start {
  /** An existing wallet, or null to add one named like the goal. */
  walletId: string | null
  /** The wallet's balance now; 0 for a new one. */
  balance: number
  today: Date
}

/**
 * Starts a savings goal (or, with `goal`, links it to another wallet after its wallet was deleted).
 * A wallet added here stays when the goal does not save: it is a valid wallet. `walletId` is then
 * the one to try again with, so a second tap does not add another.
 */
export async function startSaveGoal(input: Start & ({ goal: Goal } | { goal?: undefined; name: string; target: number; targetMonth: string })) {
  const added = input.walletId == null
  const walletId = input.walletId ?? (await addGoalWallet(input.goal ? (input.goal.name ?? '') : input.name))
  if (!walletId) return { ok: false, walletId: null }
  const ok = input.goal
    ? await updateGoal(input.goal.id, rebindSaveGoal(input.goal, input.today, walletId, input.balance))
    : await createGoal(newSaveGoal(input.today, { name: input.name, target: input.target, targetMonth: input.targetMonth, accountId: walletId, balance: input.balance }))
  if (!ok && added) showToast('สร้างกระเป๋าแล้ว แต่ตั้งเป้าไม่สำเร็จ ลองกดอีกครั้ง')
  return { ok, walletId }
}
