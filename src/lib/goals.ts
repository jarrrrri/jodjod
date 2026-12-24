/**
 * JJ-83: goal math. Pure functions on data the app already has; `today` is always passed in.
 * Shared rules (BACKLOG, JJ-83 to JJ-87, JJ-89): debt = `debtParts(...).total`; a debt item is a card
 * whose `cardDebt` is above 0 or a loan with `balance > 0`, so the items always add up to the total; payments are card bill payments plus loan payments;
 * the current month is month 1; monthly amounts round up to whole baht.
 */
import type { Account, Goal, GoalStartItem, Transaction } from '../types/database'
import { cardDebt, debtParts, round2, type CardView } from './calculators'
import { dateInput } from './format'
import { isLoanPayment, type LoanView } from './loans'
import { activeWallets, isArchived, isWallet, walletBalance, walletGroups } from './wallets'

/** One enum for both kinds. `setting` is for the UI only and never stored. */
export type GoalState = 'none' | 'setting' | 'onTrack' | 'behind' | 'overdue' | 'reached' | 'noDebt' | 'walletGone'

export type GoalCard = Pick<CardView, 'id' | 'card_name' | 'owed' | 'normalSigned' | 'instRemain' | 'created_at'>
export type GoalLoan = Pick<LoanView, 'id' | 'name' | 'balance' | 'created_at'>
export type GoalTx = Pick<Transaction, 'tx_date' | 'type' | 'amount' | 'card_id' | 'metadata'>

// Months ---------------------------------------------------------------------

/** A `YYYY-MM-DD` date as local midnight; anything else (e.g. an ISO time) as `new Date` reads it. */
export function parseDay(value: Date | string) {
  if (value instanceof Date) return value
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(value)
}

const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth()
const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)

/** Months from the month of `from` to `toMonth`, both included, at least 1. */
export const monthsBetween = (from: Date | string, toMonth: Date | string) =>
  Math.max(1, monthIndex(parseDay(toMonth)) - monthIndex(parseDay(from)) + 1)

/** The `k`-th monthly mark of `start`: same day `k` months later, clamped to that month's last day. */
const monthMark = (start: Date, k: number) => {
  const y = start.getFullYear()
  const m = start.getMonth() + k
  const last = new Date(y, m + 1, 0).getDate()
  return new Date(y, m, Math.min(start.getDate(), last))
}

/** Full months passed since `start`: how many marks `k ≥ 1` fall on or before `today` (the mark day counts). */
export function monthsPassed(start: Date | string, today: Date | string) {
  const s = parseDay(start)
  const t = parseDay(today)
  const from = new Date(s.getFullYear(), s.getMonth(), s.getDate())
  let k = monthIndex(t) - monthIndex(from)
  if (k > 0 && monthMark(from, k) > t) k -= 1
  return Math.max(0, k)
}

/** The target month of an `n`-month goal set today, counting this month as month 1, as `YYYY-MM-01`. */
export const targetMonthFor = (today: Date, n: number) => dateInput(new Date(today.getFullYear(), today.getMonth() + Math.max(1, n) - 1, 1))

/** Today is in a month after the target month. */
const pastTarget = (goal: Pick<Goal, 'target_month'>, today: Date) => monthIndex(today) > monthIndex(parseDay(goal.target_month))

const floorPercent = (part: number, whole: number) => (whole <= 0 ? 100 : Math.min(100, Math.max(0, Math.floor((part / whole) * 100 + 1e-9))))

// Debt -----------------------------------------------------------------------

/** "หนี้ทั้งหมด": the same number the debt tab shows. */
export const debtTotal = (cards: Pick<CardView, 'normalSigned' | 'instRemain'>[], loans: Pick<LoanView, 'balance'>[]) =>
  debtParts(cards, loans.map((l) => l.balance)).total

export const isDebtPayment = (t: Pick<Transaction, 'type' | 'metadata'>) => t.type === 'CARD_BILL_PAYMENT' || isLoanPayment(t)

/** The cards and loans with debt now, as they are kept in `start_items` when a debt goal is set. */
export const debtStartItems = (cards: GoalCard[], loans: GoalLoan[]): GoalStartItem[] => [
  ...cards.filter((c) => cardDebt(c) > 0).map((c) => ({ kind: 'card' as const, id: c.id, balance: cardDebt(c) })),
  ...loans.filter((l) => l.balance > 0).map((l) => ({ kind: 'loan' as const, id: l.id, balance: l.balance })),
]

/** Debt payments this month, and the average of the 3 full months before it over the months that have any. */
export function debtPaymentsByMonth(transactions: GoalTx[], today: Date) {
  const now = monthIndex(today)
  const byMonth = [0, 0, 0, 0] // this month, 1, 2 and 3 months before
  const seen = [false, false, false, false]
  for (const t of transactions) {
    if (!isDebtPayment(t)) continue
    const back = now - monthIndex(new Date(t.tx_date))
    if (back < 0 || back > 3) continue
    byMonth[back] += t.amount
    seen[back] = true
  }
  const monthsUsed = seen.slice(1).filter(Boolean).length
  const before = byMonth[1] + byMonth[2] + byMonth[3]
  return { thisMonth: round2(byMonth[0]), average3: monthsUsed ? round2(before / monthsUsed) : null, monthsUsed }
}

export type DebtOptionKey = 'current' | '12' | '24' | '36' | 'custom'
export type DebtOption =
  | {
      key: DebtOptionKey
      tooLong?: false
      months: number
      targetMonth: string
      monthly: number
      /** `monthly − average3`; null without an average. */
      diff: number | null
      compare: 'more' | 'less' | 'same' | null
    }
  /** "ตามที่จ่ายอยู่ตอนนี้" would take more than 10 years. */
  | { key: 'current'; tooLong: true }

/** An option that can be picked and saved. */
export type DebtChoice = Extract<DebtOption, { tooLong?: false }>

export const MAX_MONTHS = 120

/** What it takes to pay `total` off in `months` months, this month included. Every option uses this. */
export function debtChoice(key: DebtOptionKey, months: number, total: number, average3: number | null, today: Date): DebtChoice {
  const monthly = Math.ceil(round2(total / months))
  const diff = average3 == null ? null : round2(monthly - average3)
  const compare = diff == null ? null : Math.abs(diff) < 1 ? 'same' : diff > 0 ? 'more' : 'less'
  return { key, months, targetMonth: targetMonthFor(today, months), monthly, diff, compare }
}

/** The ready-made choices of G2: as paid now (only with an average above 0), then 12, 24 and 36 months (JJ-112). */
export function debtOptions(total: number, average3: number | null, today: Date): DebtOption[] {
  const option = (key: DebtOptionKey, months: number) => debtChoice(key, months, total, average3, today)
  const options: DebtOption[] = []
  if (average3 != null && average3 > 0) {
    const n = Math.max(1, Math.ceil(round2(total / average3)))
    options.push(n > MAX_MONTHS ? { key: 'current', tooLong: true } : option('current', n))
  }
  return [...options, option('12', 12), option('24', 24), option('36', 36)]
}

/** The months typed in "กำหนดเอง": a whole number from 1 to 120, else null. */
export function parseGoalMonths(text: string) {
  const t = text.trim()
  const n = /^\d+$/.test(t) ? Number(t) : 0
  return n >= 1 && n <= MAX_MONTHS ? n : null
}

/** The row G2 saves for a new debt goal: today's debt and items are its start (JJ-84). */
export const newDebtGoal = (today: Date, total: number, items: GoalStartItem[], option: { targetMonth: string; monthly: number }) => ({
  kind: 'debt' as const,
  name: null,
  target_amount: null,
  target_month: option.targetMonth,
  account_id: null,
  start_date: dateInput(today),
  start_amount: total,
  start_items: items,
  monthly_amount: option.monthly,
})

export interface DebtGoalItem {
  kind: 'card' | 'loan'
  id: string
  name: string
  /** What it owed when the goal was set; null for an item that came in later. */
  startBalance: number | null
  /** Live balance; ≤ 0 when closed (a card with a credit goes below 0). */
  balance: number
  closed: boolean
  /** Came in after the goal was set. */
  added: boolean
  /** The last payment to it, when closed; the order closed items are shown in. */
  closedAt: Date | null
}

export type Milestone =
  | { kind: 'percent'; percent: number; passed: boolean; near: boolean }
  | { kind: 'item'; id: string; name: string; passed: boolean; near: boolean }

const markNear = (list: Milestone[]) => {
  const first = list.findIndex((m) => !m.passed)
  return list.map((m, i) => ({ ...m, near: i === first }))
}
const percentMilestones = (steps: number[], percent: number) =>
  steps.map((p): Milestone => ({ kind: 'percent', percent: p, passed: percent >= p, near: false }))

const itemKey = (kind: string, id: string) => `${kind}:${id}`

/** The % milestones of a debt goal, in order. */
export const DEBT_PERCENT_STEPS = [10, 25, 50, 100]

/** A debt goal's progress from the live cards, loans and transactions. */
export function debtProgress(goal: Goal, cards: GoalCard[], loans: GoalLoan[], transactions: GoalTx[], today: Date) {
  const start = parseDay(goal.start_date)
  const current = debtTotal(cards, loans)
  const since = transactions.filter((t) => isDebtPayment(t) && new Date(t.tx_date) >= start)
  const paymentsTo = (kind: 'card' | 'loan', id: string) =>
    since.filter((t) => (kind === 'card' ? t.type === 'CARD_BILL_PAYMENT' && t.card_id === id : isLoanPayment(t) && t.metadata.loan_id === id))
  const lastPayment = (kind: 'card' | 'loan', id: string) =>
    paymentsTo(kind, id).reduce<Date | null>((last, t) => {
      const d = new Date(t.tx_date)
      return !last || d > last ? d : last
    }, null)

  const live = new Map<string, { kind: 'card' | 'loan'; id: string; name: string; balance: number }>()
  for (const c of cards) live.set(itemKey('card', c.id), { kind: 'card', id: c.id, name: c.card_name, balance: cardDebt(c) })
  for (const l of loans) live.set(itemKey('loan', l.id), { kind: 'loan', id: l.id, name: l.name, balance: l.balance })

  const startKeys = new Set(goal.start_items.map((s) => itemKey(s.kind, s.id)))
  const items: DebtGoalItem[] = []
  let base = goal.start_amount
  // Gone from the live list: deleted, not paid. It leaves the goal, and what was left of its start
  // balance leaves the base; what was paid on it since stays, so paying it off then deleting it keeps the %.
  for (const s of goal.start_items) {
    const now = live.get(itemKey(s.kind, s.id))
    if (!now) {
      const paid = paymentsTo(s.kind, s.id).reduce((n, t) => n + t.amount, 0)
      base -= Math.max(0, s.balance - paid)
      continue
    }
    items.push({ ...now, startBalance: s.balance, closed: now.balance <= 0, added: false, closedAt: null })
  }
  // Came in after the start: owes now, or was paid since (it owed after the start, so it counts as closed).
  // It adds what it owes plus what was paid to it since, so paying it off does not move the ring back.
  for (const [key, now] of live) {
    if (startKeys.has(key)) continue
    const paid = round2(paymentsTo(now.kind, now.id).reduce((n, t) => n + t.amount, 0))
    if (now.balance <= 0 && paid <= 0) continue
    base += Math.max(0, now.balance) + paid
    items.push({ ...now, startBalance: null, closed: now.balance <= 0, added: true, closedAt: null })
  }
  for (const item of items) if (item.closed) item.closedAt = lastPayment(item.kind, item.id)
  base = Math.max(round2(base), current)

  const time = (d: Date | null) => d?.getTime() ?? Infinity
  items.sort((a, b) =>
    a.closed !== b.closed ? (a.closed ? -1 : 1) : a.closed ? time(a.closedAt) - time(b.closedAt) : a.balance - b.balance,
  )

  const reached = current <= 0
  const paidPercent = reached ? 100 : floorPercent(base - current, base)
  const { thisMonth } = debtPaymentsByMonth(transactions, today)
  const monthsLeft = monthsBetween(today, goal.target_month)
  // Debt at the start of this month, so the number stays the same while the month's payments come in.
  const needThisMonth = Math.ceil(round2(current + thisMonth) / monthsLeft)
  const gap = round2(Math.max(0, needThisMonth - thisMonth))
  const state: GoalState = reached ? 'reached' : pastTarget(goal, today) ? 'overdue' : gap > 0 ? 'behind' : 'onTrack'
  const milestones = markNear([
    ...percentMilestones(DEBT_PERCENT_STEPS, paidPercent),
    ...items.map((i): Milestone => ({ kind: 'item', id: i.id, name: i.name, passed: i.closed, near: false })),
  ])

  return {
    base,
    current,
    paidPercent,
    paidSince: round2(since.reduce((n, t) => n + t.amount, 0)),
    items,
    closedCount: items.filter((i) => i.closed).length,
    itemCount: items.length,
    /** Some item came in after the goal was set: "มีหนี้ก้อนใหม่เข้ามาในเป้า". */
    hasAdded: items.some((i) => i.added),
    monthsLeft,
    needThisMonth,
    paidThisMonth: thisMonth,
    gap,
    state,
    milestones,
  }
}

type ProgressLike = Pick<ReturnType<typeof debtProgress>, 'paidPercent' | 'items'>

/** A milestone a change of the debt goal passed (JJ-87). */
export type CrossedMilestone = { kind: 'percent'; percent: number } | { kind: 'item'; itemKind: 'card' | 'loan'; id: string; name: string }

/**
 * What a change passed: items open before and closed after, and the % steps passed. An item that left
 * (deleted) or was already closed is no milestone; a % that went down passes nothing.
 */
export function milestonesCrossed(before: ProgressLike, after: ProgressLike): CrossedMilestone[] {
  const wasOpen = new Set(before.items.filter((i) => !i.closed).map((i) => itemKey(i.kind, i.id)))
  return [
    ...after.items
      .filter((i) => i.closed && wasOpen.has(itemKey(i.kind, i.id)))
      .map((i): CrossedMilestone => ({ kind: 'item', itemKind: i.kind, id: i.id, name: i.name })),
    ...DEBT_PERCENT_STEPS.filter((p) => before.paidPercent < p && after.paidPercent >= p).map((percent): CrossedMilestone => ({ kind: 'percent', percent })),
  ]
}

/** One key per milestone of a goal, to remember it was celebrated. */
export const milestoneKey = (m: CrossedMilestone) => (m.kind === 'percent' ? `p:${m.percent}` : itemKey(m.itemKind, m.id))

/** What the chat card "เป้าปลดหนี้ · จุดหมายใหม่" shows (G4). */
export interface GoalCelebration {
  /** Names of the items this payment closed. */
  closed: string[]
  /** % steps passed, below 100. */
  percents: number[]
  closedCount: number
  itemCount: number
  paidPercent: number
  /** The first open item in snowball order (smallest balance first); null when none is left. */
  next: { name: string; balance: number } | null
  /** 100%: the final copy, no "ก้อนต่อไป". */
  done: boolean
}

export function goalCelebration(after: ProgressLike & Pick<ReturnType<typeof debtProgress>, 'closedCount' | 'itemCount'>, crossed: CrossedMilestone[]): GoalCelebration {
  const done = after.paidPercent >= 100
  const open = after.items.filter((i) => !i.closed).sort((a, b) => a.balance - b.balance)[0]
  return {
    closed: crossed.flatMap((m) => (m.kind === 'item' ? [m.name] : [])),
    percents: crossed.flatMap((m) => (m.kind === 'percent' && m.percent < 100 ? [m.percent] : [])),
    closedCount: after.closedCount,
    itemCount: after.itemCount,
    paidPercent: after.paidPercent,
    next: done || !open ? null : { name: open.name, balance: open.balance },
    done,
  }
}

/**
 * New card spending since the start (G3 "มียอดรูดใหม่"): per start card, what was paid to it beyond how
 * much its balance went down. Loans are left out: their interest share does not lower the balance.
 */
export function newCardSpending(goal: Pick<Goal, 'start_date'>, items: DebtGoalItem[], transactions: GoalTx[]) {
  const start = parseDay(goal.start_date)
  let spent = 0
  for (const item of items) {
    if (item.kind !== 'card' || item.startBalance == null) continue
    const paid = transactions
      .filter((t) => t.type === 'CARD_BILL_PAYMENT' && t.card_id === item.id && new Date(t.tx_date) >= start)
      .reduce((n, t) => n + t.amount, 0)
    spent += Math.max(0, paid - (item.startBalance - item.balance))
  }
  return round2(spent)
}

// Savings --------------------------------------------------------------------

type GoalWallet = Pick<Account, 'id' | 'kind' | 'base_amount' | 'is_default' | 'archived_at'>

/** A savings goal's progress from its wallet; `walletGone` when the wallet was deleted. */
export function saveProgress(goal: Goal, wallet: GoalWallet | null | undefined, transactions: Transaction[], today: Date) {
  const target = goal.target_amount ?? 0
  const monthsLeft = monthsBetween(today, goal.target_month)
  if (!goal.account_id || !wallet || wallet.id !== goal.account_id || isArchived(wallet) || !isWallet(wallet)) {
    return { state: 'walletGone' as GoalState, saved: 0, percent: 0, savedThisMonth: 0, monthsLeft, needMonthly: 0, expectedByNow: 0, gap: 0, milestones: [] as Milestone[] }
  }
  // The same number as the wallet row in บัญชีของฉัน.
  const saved = walletBalance(wallet, transactions)
  const monthFrom = monthStart(today)
  const savedAtMonthStart = walletBalance(
    wallet,
    transactions.filter((t) => new Date(t.tx_date) < monthFrom),
  )
  const percent = target > 0 ? floorPercent(saved, target) : 0
  const needMonthly = Math.ceil(round2(Math.max(0, target - savedAtMonthStart)) / monthsLeft)
  // JJ-88: one full month of grace from the start day; nothing is due before the first mark.
  const dueMonths = monthsPassed(goal.start_date, today)
  const expectedByNow = Math.min(target, round2(goal.start_amount + goal.monthly_amount * dueMonths))
  const gap = round2(Math.max(0, expectedByNow - saved))
  const state: GoalState = saved >= target ? 'reached' : pastTarget(goal, today) ? 'overdue' : gap > 0 ? 'behind' : 'onTrack'
  return {
    state,
    saved,
    percent,
    savedThisMonth: round2(saved - savedAtMonthStart),
    monthsLeft,
    needMonthly,
    expectedByNow,
    gap,
    milestones: markNear(percentMilestones([25, 50, 75, 100], percent)),
  }
}

/** The state with no active goal of that kind: debt with nothing owed is `noDebt`. */
export const noGoalState = (kind: Goal['kind'], total: number): GoalState => (kind === 'debt' && total <= 0 ? 'noDebt' : 'none')

// Savings goal screens (JJ-86) ------------------------------------------------

/** S1's idea chips; "ตั้งเอง" leaves the name empty. */
export const SAVE_IDEAS = ['เที่ยว', 'เงินสำรองฉุกเฉิน', 'ของชิ้นใหญ่', 'ตั้งเอง'] as const
export const SAVE_NAME_MAX = 40
/** S2's month picker: next month (2 months counting this one) up to 10 years; 12 by default. */
export const SAVE_MONTHS_MIN = 2
export const SAVE_MONTHS_MAX = 120
export const SAVE_MONTHS_DEFAULT = 12

/** "ต้องเก็บเดือนละ": what is still missing, spread over the months to the target month (this one counted). */
export const saveMonthly = (target: number, balance: number, months: number) =>
  Math.ceil(round2(Math.max(0, target - balance)) / Math.max(1, months))

/** S2's target month choices, as `YYYY-MM-01` with their month count. */
export const saveMonthChoices = (today: Date) =>
  Array.from({ length: SAVE_MONTHS_MAX - SAVE_MONTHS_MIN + 1 }, (_, i) => {
    const months = SAVE_MONTHS_MIN + i
    return { months, targetMonth: targetMonthFor(today, months) }
  })

/** A new savings goal; its wallet's balance now is where progress starts. */
export const newSaveGoal = (today: Date, input: { name: string; target: number; targetMonth: string; accountId: string; balance: number }) => ({
  kind: 'save' as const,
  name: input.name.trim(),
  target_amount: input.target,
  target_month: input.targetMonth,
  account_id: input.accountId,
  start_date: dateInput(today),
  start_amount: input.balance,
  start_items: [],
  monthly_amount: saveMonthly(input.target, input.balance, monthsBetween(today, input.targetMonth)),
})

/**
 * "แก้เป้า": name, amount and month change; the start stays, and the monthly amount is the plan
 * from that start, so "ตามแผน" keeps measuring against it.
 */
export const editSaveGoal = (goal: Pick<Goal, 'start_date' | 'start_amount'>, input: { name: string; target: number; targetMonth: string }) => ({
  name: input.name.trim(),
  target_amount: input.target,
  target_month: input.targetMonth,
  monthly_amount: saveMonthly(input.target, goal.start_amount, monthsBetween(goal.start_date, input.targetMonth)),
})

/** "เลือกกระเป๋าใหม่" after the wallet was deleted: progress starts again from the new wallet today. */
export const rebindSaveGoal = (goal: Pick<Goal, 'target_amount' | 'target_month'>, today: Date, accountId: string, balance: number) => ({
  account_id: accountId,
  start_date: dateInput(today),
  start_amount: balance,
  monthly_amount: saveMonthly(goal.target_amount ?? 0, balance, monthsBetween(today, goal.target_month)),
})

/** "โอนเข้าเป้านี้" sends from the default wallet, or the first other active wallet when the goal's is the default. */
export function saveTransferSource(accounts: Account[], goalWalletId: string): Account | undefined {
  const others = walletGroups(activeWallets(accounts).filter((a) => a.id !== goalWalletId)).flatMap((g) => g.wallets)
  return others.find((a) => a.is_default) ?? others[0]
}
