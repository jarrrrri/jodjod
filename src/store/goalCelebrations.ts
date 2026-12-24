import { create } from 'zustand'
import { cardView } from '../lib/calculators'
import { debtProgress, goalCelebration, isDebtPayment, milestoneKey, milestonesCrossed, type GoalCelebration } from '../lib/goals'
import { loanView } from '../lib/loans'
import type { Goal, Transaction } from '../types/database'
import { activeGoal, onApplied, type Data } from './data'
import { useUi } from './ui'

/**
 * JJ-87 (G4): the chat card under a debt payment that closed an item or passed a % step of the
 * active debt goal. Worked out on this device when the payment is saved; never stored as a message.
 */

/** Payment rows that got a card already: a reload never shows it again. */
const SHOWN_KEY = 'jodjai:goal-card-shown'
/** "goalId:milestone" celebrated already: passing it again after an edit took it back shows nothing. */
const CELEBRATED_KEY = 'jodjai:goal-milestones'
const KEEP = 300

function load(key: string): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
function save(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(-KEEP)))
  } catch {
    // Private mode or full: the card may show again after a reload.
  }
}

/** Cards to show this visit, by payment row id. */
export const useGoalCards = create<{ cards: Record<string, GoalCelebration> }>(() => ({ cards: {} }))

const progressOf = (goal: Goal, d: Data, today: Date) =>
  debtProgress(
    goal,
    d.cards.map((c) => cardView(c, d.installments, d.subscriptions, d.transactions, today)),
    d.loans.map((l) => loanView(l, d.transactions, today)),
    d.transactions,
    today,
  )

/** A payment row added, or edited in amount, day or target. A re-split of other rows (metadata only) is not one. */
const movedPayment = (row: Transaction, old: Transaction | undefined) =>
  isDebtPayment(row) &&
  !row.metadata.statement &&
  (!old || old.amount !== row.amount || old.tx_date !== row.tx_date || old.card_id !== row.card_id || old.type !== row.type || old.metadata.loan_id !== row.metadata.loan_id)

/** The card a change made here earns, if any; remembers it so it shows once. Exported for tests. */
export function celebrateChange(before: Data, after: Data, today: Date): { txId: string; card: GoalCelebration } | null {
  if (before.transactions === after.transactions) return null
  const goal = activeGoal(after.goals, 'debt')
  if (!goal) return null
  const old = new Map(before.transactions.map((t) => [t.id, t]))
  // A statement import is a batch: no cards, even for the payments it brings.
  if (after.transactions.some((t) => t.metadata.statement && !old.has(t.id))) return null
  const payment = after.transactions.filter((t) => movedPayment(t, old.get(t.id))).at(-1)
  if (!payment) return null
  const shown = load(SHOWN_KEY)
  if (shown.includes(payment.id)) return null

  const now = progressOf(goal, after, today)
  const crossed = milestonesCrossed(progressOf(goal, before, today), now)
  if (!crossed.length) return null
  const celebrated = load(CELEBRATED_KEY)
  const keys = crossed.map((m) => `${goal.id}:${milestoneKey(m)}`)
  const fresh = crossed.filter((_, i) => !celebrated.includes(keys[i]))
  save(CELEBRATED_KEY, [...celebrated, ...keys.filter((k) => !celebrated.includes(k))])
  if (!fresh.length) return null
  save(SHOWN_KEY, [...shown, payment.id])
  return { txId: payment.id, card: goalCelebration(now, fresh) }
}

onApplied((before, after) => {
  try {
    const won = celebrateChange(before, after, useUi.getState().today)
    if (won) useGoalCards.setState((s) => ({ cards: { ...s.cards, [won.txId]: won.card } }))
  } catch (err) {
    // A celebration must never stop a save.
    console.error('goal card failed', err)
  }
})
