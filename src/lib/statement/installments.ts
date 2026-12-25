// Installment plans billed on a card statement, and what each one means for the app's installments:
// a new one to add, one whose periods paid should move, or one already right.
import { STATEMENT_SHIFT_DAYS } from '../billingCycle'
import { billedSince, lastDate, round2, statementsBetween, type InstallmentView } from '../calculators'
import type { Installment, NewInstallment } from '../../types/database'
import type { Statement, StatementLine } from './types'

/** One plan billed this month: a principal line, and the interest line that goes with it if any. */
export interface Plan {
  /** Kept as `statement_ref`, to find the plan again in the next statement. */
  key: string
  name: string
  ref?: string
  /** The period billed on this statement, of `of`. */
  period: number
  of: number
  principal: number
  interest: number
  /** Principal + interest: what one period costs. */
  monthly: number
  /** Indexes into the card's lines. */
  lines: number[]
}

const PERIOD = /\s*\d{2,3}\/\d{2,3}\s*/g

/** The line's description without its period and the bank's PRIN / INT / MONTHLY words. */
export function planName(description: string) {
  const name = description
    .replace(PERIOD, ' ')
    .replace(/\b(?:MONTHLY|PRIN|INT)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return name || description.trim()
}

/** "YYYY-MM" of the month `back` months before `iso`. */
function monthBefore(iso: string, back: number) {
  const [y, m] = iso.split('-').map(Number)
  const n = y * 12 + (m - 1) - back
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
}

/**
 * The plans billed to the statement's card `cardIndex`. Lines with no period are left out.
 * Without a ref the key holds the month of the first period, which stays the same every month
 * (the amount does not, on the last period) and keeps apart two plans with the same name.
 */
export function plansOf(statement: Statement, cardIndex: number): Plan[] {
  const lines = statement.cards[cardIndex]?.lines ?? []
  const used = new Set<number>()
  const plans: Plan[] = []
  const keys = new Map<string, number>()
  lines.forEach((line, li) => {
    const inst = line.installment
    if (line.kind !== 'installment' || !inst || inst.part !== 'principal') return
    const interestAt = lines.findIndex((l, i) => !used.has(i) && isInterestOf(l, line))
    const interest = interestAt >= 0 ? lines[interestAt].amount : 0
    if (interestAt >= 0) used.add(interestAt)
    const name = planName(line.description)
    let key = inst.ref ? `${statement.bank}:${inst.ref}` : `${statement.bank}:${name}:${inst.of}:${monthBefore(statement.statementDate, inst.period - 1)}`
    const seen = keys.get(key) ?? 0
    keys.set(key, seen + 1)
    if (seen) key = `${key}:${seen + 1}`
    plans.push({
      key,
      name,
      ...(inst.ref ? { ref: inst.ref } : {}),
      period: inst.period,
      of: inst.of,
      principal: round2(line.amount),
      interest: round2(interest),
      monthly: round2(line.amount + interest),
      lines: interestAt >= 0 ? [li, interestAt] : [li],
    })
  })
  return plans
}

/** The interest line of `principal`'s plan: same ref when the bank prints one, else same period and day. */
function isInterestOf(l: StatementLine, principal: StatementLine) {
  const a = l.installment
  const b = principal.installment
  if (l.kind !== 'installment' || !a || !b || a.part !== 'interest') return false
  if (a.period !== b.period || a.of !== b.of) return false
  if (a.ref || b.ref) return a.ref === b.ref
  return l.postDate === principal.postDate
}

/**
 * - `new`: not in the app; add it.
 * - `update`: in the app with fewer periods paid; move them.
 * - `ok`: already right, e.g. the same file imported again.
 * - `over`: the app counts more periods than the statement, e.g. an older statement.
 * - `closed`: paid off in the app.
 */
export type PlanStatus = 'new' | 'update' | 'ok' | 'over' | 'closed'

export interface PlanMatch {
  plan: Plan
  /** The app's installment, or null for a new one. */
  inst: InstallmentView | null
  status: PlanStatus
  /** Periods paid today once saved, as `installmentView` counts them. */
  target: number
  /** `paid_months` to save so that the plan shows `plan.period` on the statement date (JJ-117). */
  paidMonths: number
  /** For a new plan: the `paid_as_of` to save, the day before the card's own cut of this statement. */
  paidAsOf: string | null
  /** The plan's number of periods is not the installment's. */
  mismatch: boolean
  /** Ticked to begin with. */
  on: boolean
}

/** The statement's card and date, and today: what a plan's count is worked out against (JJ-117). */
export interface MatchAt {
  statementDay: number
  /** The printed statement date, `YYYY-MM-DD`. */
  statementDate: string
  today: Date
}

const dateOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const localDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`)
/**
 * The card's own statement date of the printed one: a bank may print a date a few days off the
 * card's statement day (`STATEMENT_SHIFT_DAYS`), and periods are billed on the card's day.
 */
const cutOf = (statementDay: number, iso: string) => {
  const d = localDay(iso)
  return lastDate(statementDay, new Date(d.getFullYear(), d.getMonth(), d.getDate() + STATEMENT_SHIFT_DAYS))
}
const dayBefore = (iso: string) => {
  const d = localDay(iso)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)
}
const dayBeforeCut = (statementDay: number, iso: string) => {
  const c = cutOf(statementDay, iso)
  return new Date(c.getFullYear(), c.getMonth(), c.getDate() - 1)
}

/**
 * The bill of statement date `D` holds period `p` (JJ-117: a plan moves on one period per statement
 * date). A new plan saves `paid_months = p - 1` and is billed from the day before `D` on (see
 * `planChanges`), so bill `D` is its period `p`. A plan in the app keeps its anchor; only
 * `paid_months` moves, so that the periods billed in the app up to `D` and those closed early make
 * `p`. Imported again, it is already right. `target`: what the plan then shows today.
 */
export function matchFor(plan: Plan, inst: InstallmentView | null, at: MatchAt): PlanMatch {
  if (!inst) {
    const paidMonths = Math.max(0, plan.period - 1)
    const anchor = dayBeforeCut(at.statementDay, at.statementDate)
    const target = Math.min(plan.of, paidMonths + statementsBetween(at.statementDay, anchor, at.today))
    return { plan, inst, status: 'new', target, paidMonths, paidAsOf: dateOf(anchor), mismatch: false, on: true }
  }
  const mismatch = plan.of !== inst.total_months
  // Never more than the plan has, when its number of periods is not the statement's.
  const paidMonths = Math.min(inst.total_months, Math.max(0, plan.period - billedSince(inst, at.statementDay, cutOf(at.statementDay, at.statementDate)) - inst.closePeriods))
  const later = Math.min(billedSince(inst, at.statementDay, at.today), Math.max(0, inst.total_months - paidMonths - inst.closePeriods))
  const target = Math.min(inst.total_months, paidMonths + later + inst.closePeriods)
  const status: PlanStatus = inst.closed ? 'closed' : inst.paid === target ? 'ok' : inst.paid > target ? 'over' : 'update'
  return { plan, inst, status, target, paidMonths, paidAsOf: null, mismatch, on: status === 'update' && !mismatch }
}

/** Within 1 baht of the principal, or of principal + interest. */
const sameAmount = (inst: InstallmentView, plan: Plan) => Math.abs(inst.monthly_amount - plan.principal) <= 1 || Math.abs(inst.monthly_amount - plan.monthly) <= 1

/**
 * Pairs each plan with the card's installments: first by `statement_ref`, then by an open
 * installment with no ref, the same number of periods and the same amount, when exactly one fits.
 * One installment pairs with one plan only.
 */
export function matchPlans(plans: Plan[], installments: InstallmentView[], at: MatchAt): PlanMatch[] {
  const taken = new Set<string>()
  const byRef = plans.map((p) => {
    const inst = installments.find((i) => i.statement_ref === p.key && !taken.has(i.id)) ?? null
    if (inst) taken.add(inst.id)
    return inst
  })
  return plans.map((p, pi) => {
    let inst = byRef[pi]
    if (!inst) {
      const fits = installments.filter((i) => !taken.has(i.id) && !i.closed && !i.statement_ref && i.total_months === p.of && sameAmount(i, p))
      if (fits.length === 1) {
        inst = fits[0]
        taken.add(inst.id)
      }
    }
    return matchFor(p, inst, at)
  })
}

/** Installments the user may pair `plan` with by hand: open ones not paired with another plan. */
export const pairable = (installments: InstallmentView[], matches: PlanMatch[], self: number) =>
  installments.filter((i) => !i.closed && !matches.some((m, mi) => mi !== self && m.inst?.id === i.id))

/** A plan on the review screen: which statement card it is on, and the name to save a new one under. */
export interface PlanRow extends PlanMatch {
  id: string
  /** Index into the statement's cards. */
  card: number
  name: string
}

/** Plans of every card the user chose an app card for; `views[i]` is that card, or null. */
export function planRows(statement: Statement, views: ({ installments: InstallmentView[]; statement_day: number } | null)[], today: Date): PlanRow[] {
  return statement.cards.flatMap((_, ci) => {
    const v = views[ci]
    if (!v) return []
    const at = { statementDay: v.statement_day, statementDate: statement.statementDate, today }
    return matchPlans(plansOf(statement, ci), v.installments, at).map((m, i) => ({ ...m, id: `${ci}:p${i}`, card: ci, name: m.plan.name }))
  })
}

/** Whether saving changes something for this plan. A new one that costs nothing a period is not saved. */
export const planChosen = (p: PlanRow) => p.on && (p.status === 'new' ? p.plan.monthly > 0 : p.status === 'update' || p.status === 'over')

export interface PlanChanges {
  add: Omit<NewInstallment, 'id'>[]
  /** A patch with no `paid_months` only keeps the plan's key: see `planChanges`. */
  update: { id: string; patch: Partial<Pick<Installment, 'paid_months' | 'statement_ref'>> }[]
}

/** Updates that move periods paid; the rest only keep a plan's key and are not worth a save on their own. */
export const movedCount = (c: PlanChanges) => c.update.filter((u) => u.patch.paid_months !== undefined).length

/**
 * What to save for the ticked plans. A new one costs principal + interest a period. A paired one
 * only gets its periods paid, and the plan's key when it holds another or none (the user may pair
 * it by hand): name, amount and periods stay. A plan already right that was paired by amount gets
 * the key too, so next month it is found by key even when the amount moves (the last period).
 * A new one is billed in the app from the day before the statement date on (JJ-117, `matchFor`).
 */
export function planChanges(plans: PlanRow[], cardIds: (string | null)[], statementDate: string): PlanChanges {
  const out: PlanChanges = { add: [], update: [] }
  for (const p of plans) {
    const card_id = cardIds[p.card]
    if (!card_id) continue
    const ref = p.inst && p.inst.statement_ref !== p.plan.key ? { statement_ref: p.plan.key } : {}
    if (p.inst && p.status === 'ok' && ref.statement_ref) {
      out.update.push({ id: p.inst.id, patch: ref })
      continue
    }
    if (!planChosen(p)) continue
    if (!p.inst) {
      if (!(p.plan.monthly > 0)) continue
      out.add.push({
        card_id,
        item_name: p.name.trim() || p.plan.name,
        total_amount: round2(p.plan.monthly * p.plan.of),
        monthly_amount: p.plan.monthly,
        total_months: p.plan.of,
        paid_months: p.paidMonths,
        paid_as_of: p.paidAsOf ?? dateOf(dayBefore(statementDate)),
        statement_ref: p.plan.key,
      })
    } else {
      out.update.push({ id: p.inst.id, patch: { paid_months: p.paidMonths, ...ref } })
    }
  }
  return out
}
