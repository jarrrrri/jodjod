import type {
  CreditCard,
  Installment,
  PayoffStrategy,
  Subscription,
  Transaction,
} from '../types/database'
import type { CategoryRef } from './categories'
import type { LoanView } from './loans'

/** Money is summed in baht with satang; rounding each result keeps floats from drifting. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** JJ-01: flat-rate amount per period = total / months + total x rate%. 0 when input is unusable. */
export function flatPeriodAmount(total: number, months: number, ratePct: number) {
  if (!(total > 0) || !(months >= 1)) return 0
  return round2(total / months + total * (Math.max(0, ratePct) || 0) / 100)
}
const sumBy = <T>(items: T[], pick: (item: T) => number) => round2(items.reduce((total, item) => total + pick(item), 0))

// Dates -------------------------------------------------------------------

export const isSameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()
export const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate()
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** Day 31 falls on the last day of shorter months. */
export function dayInMonth(year: number, month: number, day: number) {
  const first = new Date(year, month, 1)
  return new Date(year, month, Math.min(day, daysInMonth(first.getFullYear(), first.getMonth())))
}

/** The next date (today included) that falls on `day` of a month. */
export function nextDate(day: number, today: Date) {
  const thisMonth = dayInMonth(today.getFullYear(), today.getMonth(), day)
  return thisMonth >= startOfDay(today) ? thisMonth : dayInMonth(today.getFullYear(), today.getMonth() + 1, day)
}

/** The latest date (today included) that fell on `day` of a month. */
export function lastDate(day: number, today: Date) {
  const thisMonth = dayInMonth(today.getFullYear(), today.getMonth(), day)
  return thisMonth <= startOfDay(today) ? thisMonth : dayInMonth(today.getFullYear(), today.getMonth() - 1, day)
}

export const daysUntil = (date: Date, today: Date) =>
  Math.round((startOfDay(date).getTime() - startOfDay(today).getTime()) / 86_400_000)

// Installments ------------------------------------------------------------

const paymentOf = (t: Transaction) => (t.type === 'CARD_BILL_PAYMENT' ? t.metadata.payment : undefined)

/** Part of a bill payment that went to installments rather than normal spending. */
export function installmentPart(t: Transaction) {
  const p = paymentOf(t)
  if (!p) return 0
  // These pay an installment only, whatever the final amount was.
  if (p.pay_type === 'installment' || p.pay_type === 'installment_close') return t.amount
  return p.installment_amount
}

/** A stored `YYYY-MM-DD` as a local day. */
const localDay = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

/** Number of the card's statement dates `S` with `after < S ≤ upTo` (day clamped to month end, as `dayInMonth`). */
export function statementsBetween(statementDay: number, after: Date, upTo: Date) {
  const a = startOfDay(after)
  const b = startOfDay(upTo)
  let n = 0
  for (let m = 0; ; m++) {
    const s = dayInMonth(a.getFullYear(), a.getMonth() + m, statementDay)
    if (s > b) return n
    if (s > a) n++
  }
}

/**
 * Where a plan's in-app billing starts (JJ-117), as `paid_as_of`: periods are billed on the card's
 * statement dates after this day. Hand-typed with 0 paid: the day before it was added, so a plan
 * added on a statement day is on that bill. With periods paid: the day it was added (the typed count
 * holds the latest bill). From a statement dated `D` (see `planChanges`): `D - 1`.
 */
export const startAnchor = (paidMonths: number, added: Date) => ymd(paidMonths > 0 ? startOfDay(added) : addDays(added, -1))

/** The day after which the plan is billed in the app; rows saved without `paid_as_of` fall back on `created_at`. */
function anchorOf(inst: Pick<Installment, 'paid_as_of' | 'created_at' | 'paid_months'>): Date | null {
  if (inst.paid_as_of) return localDay(inst.paid_as_of)
  const created = inst.created_at ? new Date(inst.created_at) : null
  if (!created || Number.isNaN(created.getTime())) return null
  return localDay(startAnchor(inst.paid_months, created))
}

/** Statement dates of the card since the plan's anchor, up to `asOf` (uncapped). */
export function billedSince(inst: Pick<Installment, 'paid_as_of' | 'created_at' | 'paid_months'>, statementDay: number, asOf: Date) {
  const anchor = anchorOf(inst)
  return anchor ? statementsBetween(statementDay, anchor, asOf) : 0
}

export interface InstallmentView extends Installment {
  /** `paid_months + billed + closePeriods`, at most `total_months`. */
  paid: number
  left: number
  remaining: number
  closed: boolean
  /** Periods of the plan's "ปิดยอด" payments (`installment_close`). */
  closePeriods: number
  /** Periods billed in the app up to today: charges on their statement dates (in `normalSigned`). */
  billed: number
  /** The latest statement date moved the plan on one period ("งวดนี้เข้าบิลแล้ว"). */
  billedThisCycle: boolean
  /** Open, nothing paid or billed yet, and the first period is on the next bill ("เริ่มในบิลรอบหน้า", JJ-56). */
  startsNextBill: boolean
}

/** JJ-117: the plan's chip on the latest bill; null shows none. */
export function installmentChip(item: Pick<InstallmentView, 'closed' | 'billedThisCycle' | 'startsNextBill'>) {
  if (item.closed) return { kind: 'closed' as const, text: 'ปิดยอดแล้ว' }
  if (item.billedThisCycle) return { kind: 'billed' as const, text: 'งวดนี้เข้าบิลแล้ว' }
  if (item.startsNextBill) return { kind: 'next' as const, text: 'เริ่มในบิลรอบหน้า' }
  return null
}

/** Periods of the plan billed in the app up to `date`: never more than are left after `paid_months` and closing. */
export const billedAt = (inst: InstallmentView, statementDay: number, date: Date) =>
  Math.min(billedSince(inst, statementDay, date), Math.max(0, inst.total_months - inst.paid_months - inst.closePeriods))

/**
 * A plan's progress (JJ-117): the periods whose bill (statement date) has passed since it entered
 * the app, plus `paid_months` (periods not billed in the app, the user's correction) and the periods
 * closed early. Paying a bill never moves periods: old payments' ticks are in `paid_months` already
 * (migration 0021). `transactions`: the card's rows.
 */
export function installmentView(inst: Installment, statementDay: number, transactions: Transaction[], today: Date): InstallmentView {
  const closePeriods = sumBy(transactions, (t) => {
    const p = paymentOf(t)
    return p?.pay_type === 'installment_close' ? (p.installments.find((i) => i.id === inst.id)?.periods ?? 0) : 0
  })
  const base = { ...inst, paid: 0, left: 0, remaining: 0, closed: false, closePeriods, billed: 0, billedThisCycle: false, startsNextBill: false }
  const billed = billedAt(base, statementDay, today)
  const paid = Math.min(inst.total_months, Math.max(0, inst.paid_months + billed + closePeriods))
  const left = inst.total_months - paid
  const latest = lastDate(statementDay, today)
  const anchor = anchorOf(inst)
  return {
    ...base,
    paid,
    left,
    remaining: round2(left * inst.monthly_amount),
    closed: left === 0,
    billed,
    billedThisCycle: billed > 0 && billedAt(base, statementDay, latest) > billedAt(base, statementDay, addDays(latest, -1)),
    startsNextBill: left > 0 && paid === 0 && !!anchor && anchor >= latest,
  }
}

/** Legacy plan row and its bill payments, for `legacyAnchor`. */
export interface LegacyPlan {
  id: string
  total_months: number
  paid_months: number
  statement_ref?: string | null
  created_at: string
}

/**
 * Pure mirror of the backfill in migration 0021 (JJ-117), for tests. `today`: the migration day.
 * 1. `paid_months` takes the periods its bill payments ticked (not `installment_close`).
 * 2. `L`: the card's latest statement date up to today.
 * 3. `paid_as_of = L` when a payment dated from `L` on ticked it, or it is not on bill `L` (hand-typed,
 *    0 paid, added after `L`); otherwise `L - 1`, so the billed but unpaid period of `L` counts once.
 */
export function legacyAnchor(plan: LegacyPlan, statementDay: number, payments: Transaction[], today: Date) {
  const ticks = payments.filter((t) => {
    const p = paymentOf(t)
    return !!p && p.pay_type !== 'installment_close' && p.installments.some((e) => e.id === plan.id)
  })
  const periods = sumBy(ticks, (t) => paymentOf(t)!.installments.find((e) => e.id === plan.id)!.periods)
  const L = lastDate(statementDay, today)
  const tickedL = ticks.some((t) => startOfDay(new Date(t.tx_date)) >= L && paymentOf(t)!.installments.some((e) => e.id === plan.id && e.periods > 0))
  const created = new Date(plan.created_at)
  const notOnL = !plan.statement_ref && plan.paid_months === 0 && startOfDay(created) > L
  return {
    paid_months: Math.min(plan.total_months, plan.paid_months + periods),
    paid_as_of: ymd(tickedL || notOnL ? L : addDays(L, -1)),
  }
}

// Cards -------------------------------------------------------------------

export interface CardView extends CreditCard {
  /**
   * Normal spending still owed, installment periods already billed included (JJ-117: a period is a
   * charge on its statement date); negative while overpaid (a credit that pays later bills).
   */
  normalSigned: number
  normal: number
  /** Charged from the app this month. */
  chatAdded: number
  installments: InstallmentView[]
  subscriptions: Subscription[]
  payments: Transaction[]
  installmentMonthly: number
  /** This month's bill before payments, what was paid, and what is left. */
  statement: number
  /** What `statement` is made of; the parts always add up to it. */
  billParts: { normal: number; subscriptions: number; installments: number }
  paidThisMonth: number
  remaining: number
  minimumDue: number
  fullyPaid: boolean
  /** Installment periods not billed yet: the bank holds this much of the limit. */
  instRemain: number
  /**
   * JJ-151: normal part of the "used" amount (the limit side): from `used_anchor` when the user typed
   * it, otherwise `normalSigned` as before. Never moved by a bill correction. Negative: a credit.
   */
  usedNormal: number
  /** `usedNormal` comes from `used_anchor`. */
  usedAnchored: boolean
  /** Everything owed on the card, future installment periods included. */
  owed: number
  dueDate: Date
  statementDate: Date
  dueIn: number
}

export function cardView(
  card: CreditCard,
  installments: Installment[],
  subscriptions: Subscription[],
  transactions: Transaction[],
  today: Date,
): CardView {
  // The bill a payment dated today pays (JJ-58): the latest statement date, that day included.
  const statementDate = lastDate(card.statement_day, today)
  const own = transactions.filter((t) => t.card_id === card.id)
  const charges = own.filter((t) => t.type === 'EXPENSE')
  const allPayments = own.filter((t) => t.type === 'CARD_BILL_PAYMENT')
  const payments = allPayments.filter((t) => isSameMonth(new Date(t.tx_date), today))
  const insts = installments.filter((i) => i.card_id === card.id).map((i) => installmentView(i, card.statement_day, own, today))

  const active = insts.filter((i) => !i.closed)
  // Periods billed in the app are charges; a payment pays normal spending, except the installment
  // part an old split or a "ปิดยอด" payment carries (JJ-117).
  const billedCharges = sumBy(insts, (i) => i.monthly_amount * i.billed)
  const normalSigned = round2(
    card.initial_balance + sumBy(charges, (t) => t.amount) + billedCharges - sumBy(allPayments, (t) => t.amount - installmentPart(t)),
  )
  const normal = Math.max(0, normalSigned)
  // Calendar month: this month's period of each open plan, while its statement date is still ahead.
  const monthStatement = dayInMonth(today.getFullYear(), today.getMonth(), card.statement_day)
  const installmentDue =
    monthStatement > startOfDay(today) ? sumBy(active.filter((i) => billedAt(i, card.statement_day, monthStatement) > i.billed), (i) => i.monthly_amount) : 0
  const remaining = Math.max(0, round2(normalSigned + installmentDue))

  const paidThisMonth = sumBy(payments, (t) => t.amount)
  const paidToInstallments = sumBy(payments, installmentPart)
  const statement = round2(remaining + paidThisMonth)
  const normalBeforePayment = Math.max(0, round2(normalSigned + paidThisMonth - paidToInstallments))
  const monthCharges = charges.filter((t) => isSameMonth(new Date(t.tx_date), today))
  // Periods the latest statement billed sit in `normalSigned` (JJ-117) but are installments of this bill.
  const billedInst = Math.min(normalBeforePayment, sumBy(insts.filter((i) => i.billedThisCycle), (i) => i.monthly_amount))
  // Never more than what is owed, e.g. when last month was overpaid.
  const billedSubs = Math.min(round2(normalBeforePayment - billedInst), sumBy(monthCharges.filter((t) => t.metadata.subscription_id), (t) => t.amount))
  const billNormal = round2(normalBeforePayment - billedInst)
  // Estimate: 8% of normal spending, at least ฿500, plus installments in full.
  const minimumNormal = billNormal > 0 ? Math.max(Math.min(billNormal, 500), Math.round(billNormal * 0.08)) : 0
  const minimum = Math.min(statement, minimumNormal + installmentDue + paidToInstallments + billedInst)

  const dueDate = nextDate(card.due_day, today)
  const instRemain = sumBy(insts, (i) => i.remaining)
  const usedNormal = usedNormalOf(card, insts, charges, allPayments) ?? normalSigned
  return {
    ...card,
    normalSigned,
    normal,
    chatAdded: sumBy(monthCharges, (t) => t.amount),
    installments: insts,
    subscriptions: subscriptions.filter((s) => s.card_id === card.id && s.is_active),
    payments,
    installmentMonthly: sumBy(active, (i) => i.monthly_amount),
    statement,
    billParts: {
      normal: round2(normalBeforePayment - billedSubs - billedInst),
      subscriptions: billedSubs,
      installments: round2(statement - normalBeforePayment + billedInst),
    },
    paidThisMonth,
    remaining,
    minimumDue: Math.min(remaining, Math.max(0, round2(minimum - paidThisMonth))),
    fullyPaid: remaining === 0 && paidThisMonth > 0,
    instRemain,
    usedNormal,
    usedAnchored: card.used_anchor != null && !!card.used_anchor_at,
    owed: Math.max(0, round2(normalSigned + instRemain)),
    dueDate,
    statementDate,
    dueIn: daysUntil(dueDate, today),
  }
}

/**
 * JJ-151: a row logged after "used" was typed at `at`: dated a later day, or dated that day and saved
 * after it (a spend logged later the same day still counts). Rows dated before are in the bank's figure.
 */
export function afterUsedAnchor(t: Pick<Transaction, 'tx_date' | 'created_at'>, at: Date) {
  const day = startOfDay(new Date(t.tx_date))
  const anchorDay = startOfDay(at)
  return day > anchorDay || (day.getTime() === anchorDay.getTime() && new Date(t.created_at) > at)
}

/**
 * JJ-151: normal part of "used" now, from the stored anchor: `used_anchor` + charges and installment
 * periods billed after it − the normal part of payments after it. `initial_balance` (the bill side)
 * plays no part. null: no anchor (a card from before 0022), the caller keeps `normalSigned`.
 */
function usedNormalOf(card: CreditCard, insts: InstallmentView[], charges: Transaction[], payments: Transaction[]): number | null {
  if (card.used_anchor == null || !card.used_anchor_at) return null
  const at = new Date(card.used_anchor_at)
  const after = (t: Transaction) => afterUsedAnchor(t, at)
  // Periods billed since the anchor move from the installment hold into normal spending (JJ-117).
  const billedSince = sumBy(insts, (i) => i.monthly_amount * (i.billed - billedAt(i, card.statement_day, startOfDay(at))))
  return round2(
    card.used_anchor + sumBy(charges.filter(after), (t) => t.amount) + billedSince - sumBy(payments.filter(after), (t) => t.amount - installmentPart(t)),
  )
}

/** One debt in the payoff order: a card or a loan. */
export type PayoffItem =
  | { kind: 'card'; id: string; name: string; rate: number; balance: number; card: CardView }
  | { kind: 'loan'; id: string; name: string; rate: number; balance: number; loan: LoanView }

/**
 * Cards still owing (`cardDebt`, as the debt total counts them) and loans with a balance left, in the order to pay them off.
 * Avalanche: highest interest first, then the bigger balance. Snowball: smallest balance first.
 * A loan without a rate counts as 0%, so Avalanche puts it last.
 */
export function payoffOrder(cards: CardView[], loans: LoanView[], strategy: PayoffStrategy): PayoffItem[] {
  const items: PayoffItem[] = [
    ...cards.filter((c) => cardDebt(c) > 0).map((c) => ({ kind: 'card' as const, id: c.id, name: c.card_name, rate: c.interest_rate, balance: cardDebt(c), card: c })),
    ...loans.filter((l) => l.balance > 0).map((l) => ({ kind: 'loan' as const, id: l.id, name: l.name, rate: l.interest_rate ?? 0, balance: l.balance, loan: l })),
  ]
  return items.sort((a, b) => (strategy === 'AVALANCHE' ? b.rate - a.rate || b.balance - a.balance : a.balance - b.balance))
}

/** Cards that share one credit limit, with what they owe together. */
export interface LimitPool {
  limit: number
  owed: number
  cards: CardView[]
}

export const poolKey = (card: Pick<CreditCard, 'id' | 'limit_group'>) => card.limit_group ?? card.id

/**
 * Groups the cards by the credit limit they use. A card of its own is a pool of one. The app keeps
 * the limit the same on every card of a group; if it differs, the highest counts.
 */
export function limitPools(cards: CardView[]) {
  const pools = new Map<string, LimitPool>()
  for (const c of cards) {
    const pool = pools.get(poolKey(c)) ?? { limit: 0, owed: 0, cards: [] }
    pools.set(poolKey(c), { limit: Math.max(pool.limit, c.credit_limit), owed: round2(pool.owed + c.owed), cards: [...pool.cards, c] })
  }
  return pools
}

/** A card's part of the debt total: credit on normal spending is not netted against installments left (JJ-89). */
export const cardDebt = (c: Pick<CardView, 'normalSigned' | 'instRemain'>) => round2(Math.max(0, c.normalSigned) + c.instRemain)

/** What the user owes across cards and loans, split the way the debt tab shows it. */
export function debtParts(cards: Pick<CardView, 'normalSigned' | 'instRemain'>[], loanBalances: number[]) {
  const normal = sumBy(cards, (c) => Math.max(0, c.normalSigned))
  const installments = sumBy(cards, (c) => c.instRemain)
  const loans = round2(loanBalances.reduce((n, b) => n + b, 0))
  return { normal, installments, loans, total: round2(normal + installments + loans) }
}

/** Whether the "used" amount in the bank's app holds installment periods not billed yet: not at ttb (JJ-141). */
export const usedHoldsFuture = (bank: string) => bank !== 'TTB'

/**
 * The card's normal spending, from the "used" amount a bank app shows, which already holds the
 * installment periods left. Returned as the `initial_balance` to store. `installmentsInUsed`: how much
 * of `used` is installments; less than all periods left at banks that show billed ones only (JJ-141).
 */
export function initialFromUsed(used: number, card?: CardView, installmentsInUsed = card?.instRemain ?? 0) {
  if (!card) return used
  const normal = round2(used - installmentsInUsed)
  return normal === card.normalSigned ? card.initial_balance : round2(card.initial_balance + normal - card.normalSigned)
}

// Cash and monthly summary ------------------------------------------------

/**
 * How a deposit or withdrawal changes the account it belongs to: deposits add, withdrawals take
 * away. 0 for a move between wallets, which leaves the money as it was; see `walletEffect`.
 */
export const transferSign = (t: Pick<Transaction, 'metadata'>) => (t.metadata.transfer === 'wallet' ? 0 : t.metadata.transfer === 'withdraw' ? -1 : 1)

/** A deposit into, or withdrawal from, an account: not a move between wallets. */
export const isAccountTransfer = (t: Pick<Transaction, 'type' | 'metadata'>) => t.type === 'TRANSFER' && t.metadata.transfer !== 'wallet'

/** Money moved into savings or investments, less what came back out. Positive leaves less cash. */
export const netTransfers = (transactions: Transaction[]) =>
  round2(transactions.reduce((sum, t) => (isAccountTransfer(t) ? sum + transferSign(t) * t.amount : sum), 0))

const isCashOut = (t: Transaction) => t.type === 'CARD_BILL_PAYMENT' || (t.type === 'EXPENSE' && t.payment_method === 'CASH_TRANSFER')

/** Income recorded this month. */
export const monthIncome = (transactions: Transaction[], today: Date) =>
  sumBy(transactions.filter((t) => t.type === 'INCOME' && isSameMonth(new Date(t.tx_date), today)), (t) => t.amount)

/** `toCome` is income expected later this month, such as a salary not paid yet. */
export function cashSummary(transactions: Transaction[], cards: CardView[], today: Date, toCome = 0) {
  const month = transactions.filter((t) => isSameMonth(new Date(t.tx_date), today))
  const income = round2(monthIncome(transactions, today) + toCome)
  // Savings are still the user's money, but no longer cash to spend.
  const cashLeft = round2(income - sumBy(month.filter(isCashOut), (t) => t.amount) - netTransfers(month))
  return { income, cashLeft, afterCards: round2(cashLeft - sumBy(cards, (c) => c.remaining)) }
}

export interface DayTotal {
  day: number
  income: number
  expense: number
  transactions: Transaction[]
  /** 0 = nothing spent, 4 = close to the highest day of the month. */
  heat: number
  isToday: boolean
  isFuture: boolean
}

/** Same rule as `isLoanPayment` in loans.ts, kept here so this file doesn't import loans.ts back. */
const isLoanRow = (t: Pick<Transaction, 'type' | 'metadata'>) => t.type === 'EXPENSE' && !!t.metadata.loan_id

/**
 * `income` is the month's INCOME rows only; income still to come is never added in (JJ-53).
 * Loan payments are paid debt, like card bill payments: they are left out of `expense`, the days,
 * and the categories, and counted in `loanPaid` instead (JJ-53).
 */
export function monthSummary(transactions: Transaction[], year: number, month: number, today: Date) {
  const list = transactions.filter((t) => isSameMonth(new Date(t.tx_date), new Date(year, month, 1)))
  const isSpending = (t: Transaction) => t.type === 'EXPENSE' && !isLoanRow(t)
  const expenses = list.filter(isSpending)
  const loanPayments = list.filter(isLoanRow)
  const payments = list.filter((t) => t.type === 'CARD_BILL_PAYMENT')
  // Moves between wallets are not savings: the money stays as it was.
  const transfers = list.filter(isAccountTransfer)
  const income = sumBy(list.filter((t) => t.type === 'INCOME'), (t) => t.amount)
  const expense = sumBy(expenses, (t) => t.amount)
  const total = daysInMonth(year, month)
  const todayStart = startOfDay(today)

  const days: DayTotal[] = Array.from({ length: total }, (_, i) => {
    const date = new Date(year, month, i + 1)
    const own = list.filter((t) => new Date(t.tx_date).getDate() === i + 1)
    return {
      day: i + 1,
      income: sumBy(own.filter((t) => t.type === 'INCOME'), (t) => t.amount),
      expense: sumBy(own.filter(isSpending), (t) => t.amount),
      transactions: own.sort((a, b) => a.tx_date.localeCompare(b.tx_date)),
      heat: 0,
      isToday: date.getTime() === todayStart.getTime(),
      isFuture: date > todayStart,
    }
  })
  const highest = Math.max(...days.map((d) => d.expense), 1)
  for (const d of days) d.heat = d.expense > 0 ? Math.max(1, Math.ceil((d.expense / highest) * 4)) : 0

  const byCategory = new Map<string, CategoryRef & { key: string; amount: number; count: number }>()
  for (const t of expenses) {
    const key = t.category_id ?? t.category
    const entry = byCategory.get(key) ?? { amount: 0, count: 0 }
    byCategory.set(key, { key, category: t.category, category_id: t.category_id, amount: round2(entry.amount + t.amount), count: entry.count + 1 })
  }

  return {
    income,
    expense,
    cardPaid: sumBy(payments, (t) => t.amount),
    loanPaid: sumBy(loanPayments, (t) => t.amount),
    /** Net amount moved into savings and investments. */
    transferred: netTransfers(transfers),
    days,
    categories: [...byCategory.values()]
      .map((entry) => ({ ...entry, percent: (entry.amount / expense) * 100 }))
      .sort((a, b) => b.amount - a.amount),
  }
}
