import type {
  CreditCard,
  Installment,
  InterestType,
  PaymentDetails,
  RateTier,
  PayoffStrategy,
  PayType,
  Subscription,
  Transaction,
} from '../types/database'
import type { CategoryRef } from './categories'
import type { LoanView } from './loans'

/** Money is summed in baht with satang; rounding each result keeps floats from drifting. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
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

/**
 * The plan is on the bill cut on `statementDate` (JJ-56): it existed by the end of that day. A plan
 * from a statement import (`statement_ref`) is on its statement, and a hand-typed plan with periods
 * already paid (`paid_months > 0`) is an existing plan the bank billed; both count whenever they
 * were added. Old rows without `created_at` count too.
 */
export function onBillAt(inst: Pick<Installment, 'statement_ref' | 'paid_months' | 'created_at'>, statementDate: Date) {
  if (inst.statement_ref || inst.paid_months > 0 || !inst.created_at) return true
  const created = new Date(inst.created_at)
  return Number.isNaN(created.getTime()) || startOfDay(created) <= startOfDay(statementDate)
}

// Installment interest (JJ-01) ---------------------------------------------

/** Used when the user leaves the rate empty: % per month for 'flat', % per year for 'reducing'. */
export const DEFAULT_RATE: Record<'flat' | 'reducing', number> = { flat: 0.74, reducing: 16 }

export interface ScheduleRow {
  period: number
  principal: number
  interest: number
  payment: number
  /** Principal still owed after this period. */
  balance: number
}

type SchedulePlan = Pick<Installment, 'total_amount' | 'monthly_amount' | 'total_months'> &
  Partial<Pick<Installment, 'interest_type' | 'interest_rates'>>

export const interestTypeOf = (inst: Pick<Installment, 'interest_type'>): InterestType => inst.interest_type ?? 'zero'

/** The rate for period `n`: the last tier starting at or before it (the first tier if none does), else the default. */
export function rateAt(tiers: RateTier[] | null | undefined, n: number, fallback: number) {
  const sorted = [...(tiers ?? [])].filter((t) => Number.isFinite(t.rate)).sort((a, b) => a.from - b.from)
  if (!sorted.length) return fallback
  return (sorted.filter((t) => t.from <= n).at(-1) ?? sorted[0]).rate
}

/** Per-period amount for a new plan, from the principal, as the form saves it in `monthly_amount`. */
export function firstPayment(type: InterestType, principal: number, months: number, tiers: RateTier[] | null, manual = 0) {
  if (type === 'manual') return round2(manual)
  if (type === 'zero') return months > 0 ? round2(principal / months) : 0
  return buildSchedule({ total_amount: principal, monthly_amount: 0, total_months: months, interest_type: type, interest_rates: tiers })[0]?.payment ?? 0
}

function buildSchedule(inst: SchedulePlan): ScheduleRow[] {
  const n = Math.max(0, Math.floor(inst.total_months))
  const rows: ScheduleRow[] = []
  const type = interestTypeOf(inst)
  if (!n) return rows
  if (type === 'zero' || type === 'manual') {
    // Every period is `monthly_amount`, as before JJ-01. A 0% plan whose principal is `monthly_amount × n`
    // give or take rounding has its last period settle the satang, so it sums to the principal exactly.
    const m = inst.monthly_amount
    const exact = round2(m * n)
    const base = type === 'zero' && Math.abs(inst.total_amount - exact) <= 0.01 * n ? inst.total_amount : exact
    let balance = base
    for (let k = 1; k <= n; k++) {
      const principal = k === n ? balance : Math.min(balance, m)
      balance = round2(balance - principal)
      rows.push({ period: k, principal: round2(principal), interest: 0, payment: round2(principal), balance })
    }
    return rows
  }
  const P = inst.total_amount
  let balance = P
  if (type === 'flat') {
    // Interest on the full principal every period; the principal is split evenly, the last period takes the satang left.
    const interest = round2((P * rateAt(inst.interest_rates, 1, DEFAULT_RATE.flat)) / 100)
    const part = round2(P / n)
    for (let k = 1; k <= n; k++) {
      const principal = k === n ? balance : Math.min(balance, part)
      balance = round2(balance - principal)
      rows.push({ period: k, principal: round2(principal), interest, payment: round2(principal + interest), balance })
    }
    return rows
  }
  // Reducing balance: interest on what is left, equal payments (annuity). When the rate changes, the
  // payment is worked out again over the periods left at the new rate. The last period clears the balance.
  let payment = 0
  let prevRate = NaN
  for (let k = 1; k <= n; k++) {
    const annual = rateAt(inst.interest_rates, k, DEFAULT_RATE.reducing)
    const r = annual / 1200
    if (annual !== prevRate) {
      const m = n - k + 1
      payment = r === 0 ? round2(balance / m) : round2((balance * r) / (1 - Math.pow(1 + r, -m)))
      prevRate = annual
    }
    const interest = round2(balance * r)
    const principal = k === n ? balance : Math.min(balance, Math.max(0, round2(payment - interest)))
    balance = round2(balance - principal)
    rows.push({ period: k, principal: round2(principal), interest, payment: round2(principal + interest), balance })
  }
  return rows
}

const scheduleCache = new Map<string, ScheduleRow[]>()

/** The plan's periods: principal, interest, payment and principal left after each. */
export function installmentSchedule(inst: SchedulePlan): ScheduleRow[] {
  const key = [interestTypeOf(inst), inst.total_amount, inst.monthly_amount, inst.total_months, JSON.stringify(inst.interest_rates ?? null)].join('|')
  let rows = scheduleCache.get(key)
  if (!rows) {
    if (scheduleCache.size > 500) scheduleCache.clear()
    rows = buildSchedule(inst)
    scheduleCache.set(key, rows)
  }
  return rows
}

/** What period `n` (1 = first) bills; 0 outside the plan. */
export const periodAmount = (inst: SchedulePlan, n: number) => installmentSchedule(inst)[n - 1]?.payment ?? 0

/** Principal still owed once `paid` periods are paid: the installment debt and the amount to close the plan. */
export function balanceAfter(inst: SchedulePlan, paid: number) {
  const rows = installmentSchedule(inst)
  if (paid <= 0) return rows.length ? round2(rows[0].balance + rows[0].principal) : 0
  return rows[Math.min(paid, rows.length) - 1]?.balance ?? 0
}

export interface InstallmentView extends Installment {
  paid: number
  left: number
  /** Principal still owed (`balanceAfter`). */
  remaining: number
  /** The next unpaid period's amount (`periodAmount`); 0 once closed. */
  due: number
  closed: boolean
  paidThisMonth: boolean
  /** This month's "ผ่อนเดือนนี้แล้ว" payment, if it can be undone on its own. */
  undoTxId: string | null
  /** The latest bill's period is ticked (by a payment from its statement date on); see `CardView.cyclePayments`. */
  paidThisCycle: boolean
  /** That bill's "ผ่อนเดือนนี้แล้ว" payment, if it can be undone on its own. */
  cycleUndoTxId: string | null
}

export function installmentView(inst: Installment, transactions: Transaction[], today: Date): InstallmentView {
  let periods = 0
  let paidThisMonth = false
  let undoTxId: string | null = null
  for (const t of transactions) {
    const entry = paymentOf(t)?.installments.find((i) => i.id === inst.id)
    if (!entry) continue
    periods += entry.periods
    if (isSameMonth(new Date(t.tx_date), today)) {
      paidThisMonth = true
      if (paymentOf(t)?.pay_type === 'installment') undoTxId = t.id
    }
  }
  const paid = Math.min(inst.total_months, Math.max(0, inst.paid_months + periods))
  const left = inst.total_months - paid
  return {
    ...inst, paid, left, remaining: balanceAfter(inst, paid), due: periodAmount(inst, paid + 1), closed: left === 0, paidThisMonth, undoTxId,
    paidThisCycle: false, cycleUndoTxId: null,
  }
}

// Credit ticks (JJ-66) ------------------------------------------------------

const CREDIT_TICK = 'credit-tick:'

/** A row made by `creditTicks`: never stored, never shown, never in a wallet. */
export const isCreditTick = (t: Pick<Transaction, 'id'>) => t.id.startsWith(CREDIT_TICK)

/**
 * Installment periods paid by a credit (JJ-66). When normal spending is overpaid as of a statement
 * date, the credit pays that bill's periods, as far as it goes (same greedy order as
 * `allocatePayment`), and is used up by them; no payment is made, so nothing else would tick them.
 * Worked out bill by bill from the first statement after the card's first payment up to `latest`.
 * Each bill that the credit pays periods of gets one row: a bill payment of 0 on its statement day whose
 * installment part is those periods, so its normal part (negative) takes them off the credit. A plan
 * already ticked by a real payment of that bill, added after its statement date, or reconciled by an
 * imported statement of that date or later, is skipped.
 */
export function creditTicks(card: CreditCard, installments: Installment[], own: Transaction[], latest: Date): Transaction[] {
  const charges = own.filter((t) => t.type === 'EXPENSE')
  const payments = own.filter((t) => t.type === 'CARD_BILL_PAYMENT' && !isCreditTick(t))
  if (!payments.length) return []
  const insts = installments.filter((i) => i.card_id === card.id)
  if (!insts.length) return []
  const day = (t: Transaction) => startOfDay(new Date(t.tx_date))
  const first = new Date(Math.min(...payments.map((t) => day(t).getTime())))
  const nextAfter = (d: Date) => {
    const same = dayInMonth(d.getFullYear(), d.getMonth(), card.statement_day)
    return same > d ? same : dayInMonth(d.getFullYear(), d.getMonth() + 1, card.statement_day)
  }
  // Plans a statement import reconciled count the periods billed up to it in `paid_months` (JJ-75, as `plansToTick`).
  const since = statementDay(card.id, own)
  const ticks: Transaction[] = []
  const periodsPaid = (rows: Transaction[], id: string) =>
    sumBy(rows, (t) => paymentOf(t)?.installments.find((e) => e.id === id)?.periods ?? 0)
  for (let date = nextAfter(first); date <= latest; date = nextAfter(date)) {
    const before = [...payments, ...ticks].filter((t) => day(t) < date)
    const credit = -round2(
      card.initial_balance + sumBy(charges.filter((t) => day(t) <= date), (t) => t.amount) - sumBy(before, (t) => t.amount - installmentPart(t)),
    )
    if (credit <= 0) continue
    const next = nextAfter(date)
    const ticked = new Set(
      payments.filter((t) => day(t) >= date && day(t) < next).flatMap((t) => paymentOf(t)?.installments.map((e) => e.id) ?? []),
    )
    let pool = credit
    const paid: { inst: Installment; amount: number }[] = []
    for (const inst of insts) {
      const created = inst.created_at ? new Date(inst.created_at) : null
      if (created && !Number.isNaN(created.getTime()) && startOfDay(created) > date) continue
      if (inst.statement_ref && since && date <= since) continue
      const done = inst.paid_months + periodsPaid(before, inst.id)
      const amount = periodAmount(inst, done + 1)
      if (ticked.has(inst.id) || !onBillAt(inst, date) || amount > pool) continue
      if (done >= inst.total_months) continue
      pool = round2(pool - amount)
      paid.push({ inst, amount })
    }
    if (!paid.length) continue
    ticks.push({
      id: `${CREDIT_TICK}${card.id}:${date.getTime()}`, user_id: card.user_id, tx_date: date.toISOString(), type: 'CARD_BILL_PAYMENT',
      category: 'ชำระบัตรเครดิต', category_id: null, item_title: 'เครดิตจากยอดจ่ายเกิน', amount: 0, payment_method: 'CASH_TRANSFER',
      card_id: card.id, card_name_snapshot: null, account_id: null, is_edited: false, created_at: '',
      metadata: {
        payment: { pay_type: 'custom', installment_amount: sumBy(paid, (p) => p.amount), installments: paid.map((p) => ({ id: p.inst.id, periods: 1 })) },
      },
    })
  }
  return ticks
}

// Cards -------------------------------------------------------------------

export interface CardView extends CreditCard {
  /** Normal spending still owed; negative while a part-payment waits for an installment. */
  normalSigned: number
  normal: number
  /** Charged from the app this month. */
  chatAdded: number
  installments: InstallmentView[]
  subscriptions: Subscription[]
  payments: Transaction[]
  /**
   * Bill payments that pay the same bill as a payment made today: the bill of the latest statement
   * date, from that day on (a payment on the statement day pays the new bill, as in `cycleView`).
   */
  cyclePayments: Transaction[]
  /** Periods a credit paid, as bill payments of 0 (JJ-66, `creditTicks`); `cycleView` adds them to the rows. */
  creditTicks: Transaction[]
  /** Normal spending overpaid as of that statement date: a credit that goes to its periods first. */
  billCredit: number
  installmentMonthly: number
  /** This month's bill before payments, what was paid, and what is left. */
  statement: number
  /** What `statement` is made of; the parts always add up to it. */
  billParts: { normal: number; subscriptions: number; installments: number }
  paidThisMonth: number
  remaining: number
  minimumDue: number
  fullyPaid: boolean
  /** Installment periods not paid yet: the bank holds this much of the limit. */
  instRemain: number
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
  const stored = transactions.filter((t) => t.card_id === card.id && !isCreditTick(t))
  const ticks = creditTicks(card, installments, stored, statementDate)
  // Credit ticks count everywhere below except `payments` (the list on screen).
  const own = [...stored, ...ticks]
  const charges = own.filter((t) => t.type === 'EXPENSE')
  const allPayments = own.filter((t) => t.type === 'CARD_BILL_PAYMENT')
  const payments = allPayments.filter((t) => !isCreditTick(t) && isSameMonth(new Date(t.tx_date), today))
  const nextStatement = dayInMonth(statementDate.getFullYear(), statementDate.getMonth() + 1, card.statement_day)
  const txDay = (t: Transaction) => startOfDay(new Date(t.tx_date))
  const cyclePayments = allPayments.filter((t) => txDay(t) >= statementDate && txDay(t) < nextStatement)
  const insts = installments.filter((i) => i.card_id === card.id).map((i) => {
    const ticks = cyclePayments.filter((t) => paymentOf(t)?.installments.some((e) => e.id === i.id))
    const undo = ticks.filter((t) => paymentOf(t)?.pay_type === 'installment').at(-1)
    return { ...installmentView(i, own, today), paidThisCycle: ticks.length > 0, cycleUndoTxId: undo?.id ?? null }
  })

  const active = insts.filter((i) => !i.closed)
  const installmentDue = sumBy(active.filter((i) => !i.paidThisMonth), (i) => i.due)
  const normalSigned = round2(
    card.initial_balance + sumBy(charges, (t) => t.amount) - sumBy(allPayments, (t) => t.amount - installmentPart(t)),
  )
  const normal = Math.max(0, normalSigned)
  const remaining = Math.max(0, round2(normalSigned + installmentDue))

  const paidThisMonth = sumBy(payments, (t) => t.amount)
  const paidToInstallments = sumBy(payments, installmentPart)
  const statement = round2(remaining + paidThisMonth)
  const normalBeforePayment = Math.max(0, round2(normalSigned + paidThisMonth - paidToInstallments))
  // Estimate: 8% of normal spending, at least ฿500, plus installments in full.
  const minimumNormal = normalBeforePayment > 0 ? Math.max(Math.min(normalBeforePayment, 500), Math.round(normalBeforePayment * 0.08)) : 0
  const minimum = Math.min(statement, minimumNormal + installmentDue + paidToInstallments)

  const monthCharges = charges.filter((t) => isSameMonth(new Date(t.tx_date), today))
  // Never more than what is owed, e.g. when last month was overpaid.
  const billedSubs = Math.min(normalBeforePayment, sumBy(monthCharges.filter((t) => t.metadata.subscription_id), (t) => t.amount))

  const dueDate = nextDate(card.due_day, today)
  // Normal spending owed on the bill: charges up to its statement date, payments before it.
  const normalAtBill = round2(
    card.initial_balance +
      sumBy(charges.filter((t) => txDay(t) <= statementDate), (t) => t.amount) -
      sumBy(allPayments.filter((t) => txDay(t) < statementDate), (t) => t.amount - installmentPart(t)),
  )
  const instRemain = sumBy(insts, (i) => i.remaining)
  return {
    ...card,
    normalSigned,
    normal,
    chatAdded: sumBy(monthCharges, (t) => t.amount),
    installments: insts,
    subscriptions: subscriptions.filter((s) => s.card_id === card.id && s.is_active),
    payments,
    cyclePayments,
    creditTicks: ticks,
    billCredit: Math.max(0, -normalAtBill),
    installmentMonthly: sumBy(active, (i) => i.due),
    statement,
    billParts: {
      normal: round2(normalBeforePayment - billedSubs),
      subscriptions: billedSubs,
      installments: round2(statement - normalBeforePayment),
    },
    paidThisMonth,
    remaining,
    minimumDue: Math.min(remaining, Math.max(0, round2(minimum - paidThisMonth))),
    fullyPaid: remaining === 0 && paidThisMonth > 0,
    instRemain,
    owed: Math.max(0, round2(normalSigned + instRemain)),
    dueDate,
    statementDate,
    dueIn: daysUntil(dueDate, today),
  }
}

/**
 * Splits a bill payment made on the day `card` was built for. It pays the bill of the latest
 * statement date (that day included, as in `cycleView`); that bill's installment periods not ticked yet by
 * another payment of the same bill are ticked off first, as far as the money goes; the rest pays
 * normal spending. The money counts this payment plus the bill's credit and what was already paid on
 * the bill without ticking a period, so a full payment of the bill always leaves each billed period
 * paid exactly once.
 */
export function allocatePayment(card: CardView, amount: number, payType: PayType, prefer: string[] = []): PaymentDetails {
  const ticked = new Set(card.cyclePayments.flatMap((t) => paymentOf(t)?.installments.map((i) => i.id) ?? []))
  const paidNormal = sumBy(card.cyclePayments, (t) => t.amount - installmentPart(t))
  let pool = round2(amount + Math.max(0, card.billCredit + paidNormal))
  const paid: InstallmentView[] = []
  // `prefer`: plans tried first, e.g. those a payment split again ticked before (JJ-74).
  const first = card.installments.filter((i) => prefer.includes(i.id))
  for (const inst of [...first, ...card.installments.filter((i) => !first.includes(i))]) {
    if (inst.closed || ticked.has(inst.id) || !onBillAt(inst, card.statementDate) || inst.due > pool) continue
    pool = round2(pool - inst.due)
    paid.push(inst)
  }
  paid.sort((a, b) => card.installments.indexOf(a) - card.installments.indexOf(b))
  return {
    pay_type: payType,
    installment_amount: sumBy(paid, (i) => i.due),
    installments: paid.map((i) => ({ id: i.id, periods: 1 })),
  }
}

/**
 * A bill payment whose split is never worked out again:
 * - it pays one plan only ("ผ่อนเดือนนี้แล้ว", "ปิดยอดผ่อน"), so its periods stay whatever the amount;
 * - it came from a card statement, whose periods are counted in the plan's `paid_months`.
 */
function keepsSplit(t: Transaction) {
  const p = paymentOf(t)
  return !p || !!t.metadata.statement?.period || p.pay_type === 'installment' || p.pay_type === 'installment_close'
}

/**
 * How bill payment `t` is split once it is `amount` on `date` (JJ-67): as if it were made then, after
 * the payments of its bill made before it (JJ-74). Null keeps the split it has: neither the amount nor
 * the day changed, or it is a payment that keeps its split. `reallocateBills` also gives the other
 * payments of the bills it leaves and joins.
 */
export function reallocatePayment(
  t: Transaction,
  amount: number,
  date: Date,
  card: CreditCard,
  installments: Installment[],
  transactions: Transaction[],
): PaymentDetails | null {
  if (keepsSplit(t)) return null
  return reallocateBills(t, amount, date, card, installments, transactions).get(t.id) ?? null
}

/**
 * Bill payment `t` becomes `amount` on `date` (JJ-74): the new split of every payment of the bill it
 * leaves and of the bill it joins, `t` included, by id. Older bill first; within a bill the payments
 * are split again in the order they were made (`tx_date`, then `created_at`), each seeing only those
 * before it plus the payments that keep their split, whose periods count as ticked already. So the
 * ticks come out as if the payments had been entered one by one. Empty when neither the amount nor
 * the day changed: a title or wallet edit splits nothing again.
 */
export function reallocateBills(
  t: Transaction,
  amount: number,
  date: Date,
  card: CreditCard,
  installments: Installment[],
  transactions: Transaction[],
): Map<string, PaymentDetails> {
  if (t.type !== 'CARD_BILL_PAYMENT') return new Map<string, PaymentDetails>()
  if (amount === t.amount && startOfDay(date).getTime() === startOfDay(new Date(t.tx_date)).getTime()) return new Map<string, PaymentDetails>()
  const moved = { ...t, amount, tx_date: date.toISOString() }
  const rows = transactions.map((r) => (r.id === t.id ? moved : r))
  return resplitBills([billOf(card, t), billOf(card, moved)], card, installments, rows, t)
}

/**
 * Bill payment `t` is deleted (JJ-77): the new split of every other payment of its bill, by id, by
 * the same rule as `reallocateBills`. Empty when `t` is not a payment of `card`.
 */
export function reallocateAfterDelete(t: Transaction, card: CreditCard, installments: Installment[], transactions: Transaction[]) {
  if (t.type !== 'CARD_BILL_PAYMENT' || t.card_id !== card.id) return new Map<string, PaymentDetails>()
  return resplitBills([billOf(card, t)], card, installments, transactions.filter((r) => r.id !== t.id))
}

/** JJ-100: like `reallocateAfterDelete`, for several rows of `card` deleted together. */
export function reallocateAfterDeletes(gone: Transaction[], card: CreditCard, installments: Installment[], transactions: Transaction[]) {
  const paid = gone.filter((t) => t.type === 'CARD_BILL_PAYMENT' && t.card_id === card.id)
  if (!paid.length) return new Map<string, PaymentDetails>()
  const ids = new Set(gone.map((t) => t.id))
  return resplitBills(paid.map((t) => billOf(card, t)), card, installments, transactions.filter((r) => !ids.has(r.id)))
}

/** A payment on the statement day pays the bill issued that day (JJ-58), as in `cardView`. */
const billOf = (card: CreditCard, r: Transaction) => lastDate(card.statement_day, new Date(r.tx_date)).getTime()

/**
 * Splits again every payment of `card` on the bills of `billDays` that does not keep its split, as
 * `reallocateBills` says. `start`: the transactions as they now are; `t`: the moved payment as it
 * was before the edit, if one moved.
 */
function resplitBills(billDays: number[], card: CreditCard, installments: Installment[], start: Transaction[], t?: Transaction) {
  const splits = new Map<string, PaymentDetails>()
  let rows = start
  const time = (r: Transaction) => new Date(r.tx_date).getTime()
  const bills = [...new Set(billDays)].sort((a, b) => a - b)
  const resplit = (bill: number) =>
    rows
      .filter((r) => r.type === 'CARD_BILL_PAYMENT' && r.card_id === card.id && billOf(card, r) === bill && !keepsSplit(r))
      .sort((a, b) => time(a) - time(b) || a.created_at.localeCompare(b.created_at))
  // Not split again yet, so not seen: in the later bill too, or its old ticks could block the older one.
  const later = new Set(bills.flatMap((bill) => resplit(bill).map((r) => r.id)))
  for (const bill of bills) {
    for (const r of resplit(bill)) {
      later.delete(r.id)
      const seen = rows.filter((o) => !later.has(o.id))
      const split = splitAt(t && r.id === t.id ? t : r, r.amount, new Date(r.tx_date), card, installments, seen)
      splits.set(r.id, split)
      rows = rows.map((o) => (o.id === r.id ? { ...o, metadata: { ...o.metadata, payment: split } } : o))
    }
  }
  return splits
}

/** The split of bill payment `t` once it is `amount` on `date`, with `transactions` as the rows there are. */
function splitAt(t: Transaction, amount: number, date: Date, card: CreditCard, installments: Installment[], transactions: Transaction[]) {
  const before = paymentOf(t)!
  const had = new Set(before.installments.map((i) => i.id))
  // A plan added after the payment was recorded has it in `paid_months` already.
  const plans = installments.filter((i) => had.has(i.id) || i.created_at <= t.created_at)
  // Periods of deleted plans can't be worked out again. They stay while the money covers them, or
  // their part would turn into a payment of normal spending.
  const gone = before.installments.filter((e) => !installments.some((i) => i.id === e.id))
  // `monthly_amount` per period: exact for 0%, flat and manual plans and statement plans (JJ-01); a reducing
  // plan's periods differ by satang (or more across rate tiers), close enough to tell whether money covers them.
  const known = sumBy(before.installments, (e) => (installments.find((i) => i.id === e.id)?.monthly_amount ?? 0) * e.periods)
  const goneAmount = gone.length ? Math.max(0, round2(before.installment_amount - known)) : 0
  const keepGone = gone.length > 0 && goneAmount <= amount

  // Plans a statement import reconciled count the periods billed before it in `paid_months` (JJ-75):
  // a payment now dated before that statement ticks none of theirs anew, and keeps the ticks it had
  // if it was dated before it already. A kept tick keeps its full period, even when the payment is
  // now lower: the shortfall goes back on normal spending, so the card's total owed stays right.
  const since = statementDay(card.id, transactions)
  const held = since && startOfDay(date) < since ? plans.filter((i) => i.statement_ref) : []
  const wasBefore = !!since && startOfDay(new Date(t.tx_date)) < since
  const kept = wasBefore ? before.installments.filter((e) => held.some((i) => i.id === e.id)) : []
  const keptAmount = sumBy(kept, (e) => (installments.find((i) => i.id === e.id)?.monthly_amount ?? 0) * e.periods)
  const fixed = [...(keepGone ? gone : []), ...kept]
  const fixedAmount = round2((keepGone ? goneAmount : 0) + keptAmount)

  const others = transactions.filter((o) => o.id !== t.id)
  const open = plans.filter((i) => !held.includes(i))
  // The plans it ticked come first: lowering one payment unticks its own plan, not another's.
  const prefer = before.installments.map((e) => e.id)
  const split = allocatePayment(cardView(card, open, [], others, date), Math.max(0, round2(amount - fixedAmount)), before.pay_type, prefer)
  return fixed.length
    ? { ...split, installment_amount: round2(split.installment_amount + fixedAmount), installments: [...fixed, ...split.installments] }
    : split
}

/**
 * The latest statement date imported on the card (JJ-75): the `period` of its newest row from a
 * statement. Null when none was imported, or an import saved only plan changes (known gap).
 */
export function statementDay(cardId: string, transactions: Transaction[]): Date | null {
  let latest: Date | null = null
  for (const t of transactions) {
    const period = t.card_id === cardId ? t.metadata.statement?.period : undefined
    const [y, m, d] = period?.split('-').map(Number) ?? []
    if (!y || !m || !d) continue
    const day = new Date(y, m - 1, d)
    if (!latest || day > latest) latest = day
  }
  return latest
}

/** The plans a new bill payment on `date` may tick: none a statement dated after it reconciled (JJ-75). */
export function plansToTick(cardId: string, installments: Installment[], transactions: Transaction[], date: Date) {
  const since = statementDay(cardId, transactions)
  return since && startOfDay(date) < since ? installments.filter((i) => !(i.card_id === cardId && i.statement_ref)) : installments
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

/**
 * The card's normal spending, from the "used" amount a bank app shows, which already holds the
 * installment periods left. Returned as the `initial_balance` to store.
 */
export function initialFromUsed(used: number, card?: CardView) {
  if (!card) return used
  const normal = round2(used - card.instRemain)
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
