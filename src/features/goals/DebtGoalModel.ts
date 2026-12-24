import { monthsBetween, newDebtGoal, targetMonthFor, type DebtChoice, type DebtOptionKey } from '../../lib/goals'
import { createGoal, updateGoal } from '../../store/data'
import type { Goal, GoalStartItem } from '../../types/database'

/**
 * What G2 opens with. Editing: the choice with the goal's target month, else "กำหนดเอง" with the months left,
 * so the goal keeps its target. A new or overdue goal: the first choice.
 */
export function initialDebtPick(choices: DebtChoice[], goal: Goal | undefined, today: Date): { key: DebtOptionKey; monthsText: string } {
  const first = { key: choices[0].key, monthsText: '' }
  if (!goal) return first
  const match = choices.find((o) => o.targetMonth === goal.target_month)
  if (match) return { key: match.key, monthsText: '' }
  const left = monthsBetween(today, goal.target_month)
  // `monthsBetween` never goes below 1, so a past target month does not come back from it.
  return targetMonthFor(today, left) === goal.target_month ? { key: 'custom', monthsText: String(left) } : first
}

/** Saves G2. An edit keeps the real start, so progress keeps counting: only the target and its monthly amount change. */
export const saveDebtGoal = (goal: Goal | undefined, choice: DebtChoice, today: Date, total: number, items: GoalStartItem[]) =>
  goal
    ? updateGoal(goal.id, { target_month: choice.targetMonth, monthly_amount: choice.monthly })
    : createGoal(newDebtGoal(today, total, items, choice))
