// Installment plans billed on a card statement, and what each one means for the app's installments:
// a new one to add, one whose periods paid should move, or one already right.
import { round2, type InstallmentView } from '../calculators'
import type { Installment, NewInstallment, Transaction } from '../../types/database'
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
  /** Periods paid once saved, as `installmentView` counts them. */
  target: number
  /** `paid_months` to save so that `installmentView(...).paid` becomes `target`. */
  paidMonths: number
  /** The plan's number of periods is not the installment's. */
  mismatch: boolean
  /** Ticked to begin with. */
  on: boolean
}

/**
 * Installments with a period paid in the app from the statement day on, i.e. the bill this
 * statement prints was already paid in the app. A payment on the statement day itself pays that
 * bill (JJ-58, as in `allocatePayment` and `cycleView`); one before it paid an earlier bill. The cut is
 * the local midnight that opens the statement day.
 */
export function paidAfterStatement(statementDate: string, transactions: Transaction[]): Set<string> {
  const from = new Date(`${statementDate}T00:00:00`).getTime()
  const ids = new Set<string>()
  for (const t of transactions) {
    const payment = t.type === 'CARD_BILL_PAYMENT' ? t.metadata.payment : undefined
    if (!payment || new Date(t.tx_date).getTime() < from) continue
    for (const i of payment.installments ?? []) if (i.periods > 0) ids.add(i.id)
  }
  return ids
}

/**
 * Period `p` is on this bill and not paid yet: paid is `p - 1`, and paying the bill in the app
 * counts `p`. If the app paid the installment from the statement day on (`paidAfter`, from
 * `paidAfterStatement`), this bill is paid and so is `p`. Periods paid in the app are kept, so only
 * `paid_months` changes.
 */
export function matchFor(plan: Plan, inst: InstallmentView | null, paidAfter: ReadonlySet<string> = new Set()): PlanMatch {
  if (!inst) {
    const target = Math.max(0, plan.period - 1)
    return { plan, inst, status: 'new', target, paidMonths: target, mismatch: false, on: true }
  }
  const mismatch = plan.of !== inst.total_months
  const target = Math.min(inst.total_months, paidAfter.has(inst.id) ? plan.period : plan.period - 1)
  const inApp = inst.paid - inst.paid_months
  const paidMonths = Math.max(0, target - inApp)
  const status: PlanStatus = inst.closed ? 'closed' : inst.paid === target ? 'ok' : inst.paid > target ? 'over' : 'update'
  return { plan, inst, status, target, paidMonths, mismatch, on: status === 'update' && !mismatch }
}

/** Within 1 baht of the principal, or of principal + interest. */
// JJ-01: `due` is the period the plan is on now, which differs from `monthly_amount` on a reducing plan with rate ranges.
const sameAmount = (inst: InstallmentView, plan: Plan) =>
  [inst.monthly_amount, inst.due].some((m) => Math.abs(m - plan.principal) <= 1 || Math.abs(m - plan.monthly) <= 1)

/**
 * Pairs each plan with the card's installments: first by `statement_ref`, then by an open
 * installment with no ref, the same number of periods and the same amount, when exactly one fits.
 * One installment pairs with one plan only.
 */
export function matchPlans(plans: Plan[], installments: InstallmentView[], paidAfter: ReadonlySet<string> = new Set()): PlanMatch[] {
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
    return matchFor(p, inst, paidAfter)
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

/**
 * Plans of every card the user chose an app card for; `views[i]` is that card, or null.
 * `transactions`: the app's, to tell whether this bill was already paid in the app.
 */
export function planRows(statement: Statement, views: ({ installments: InstallmentView[] } | null)[], transactions: Transaction[]): PlanRow[] {
  const paidAfter = paidAfterStatement(statement.statementDate, transactions)
  return statement.cards.flatMap((_, ci) => {
    const v = views[ci]
    if (!v) return []
    return matchPlans(plansOf(statement, ci), v.installments, paidAfter).map((m, i) => ({ ...m, id: `${ci}:p${i}`, card: ci, name: m.plan.name }))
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
 */
export function planChanges(plans: PlanRow[], cardIds: (string | null)[]): PlanChanges {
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
        statement_ref: p.plan.key,
      })
    } else {
      out.update.push({ id: p.inst.id, patch: { paid_months: p.paidMonths, ...ref } })
    }
  }
  return out
}
