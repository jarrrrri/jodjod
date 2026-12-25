import type { Account, CreditCard, Installment, Subscription, Transaction } from '../types/database'
import { cardView, dayInMonth, daysUntil, installmentPart, isCreditTick, isSameMonth, lastDate, nextDate, onBillAt, round2, type CardView, type LimitPool } from './calculators'
import { dateInput } from './format'
import { isLoanPayment, type LoanView } from './loans'
import { isBillingMonth, isHandled, monthIndex } from './subscriptions'
import { walletsTotal } from './wallets'

/**
 * The card's real billing cycle (JJ-50): the latest bill, what was paid on it and what was charged
 * since. `cardView` stays calendar-month based for the screens that still use it.
 */

const sumBy = <T>(items: T[], pick: (item: T) => number) => round2(items.reduce((total, item) => total + pick(item), 0))
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
/** The local day a row falls on, without its time. */
const txDay = (t: Pick<Transaction, 'tx_date'>) => startOfDay(new Date(t.tx_date))

type CycleCard = Pick<CreditCard, 'statement_day' | 'due_day'>

// Dates -------------------------------------------------------------------

/** The latest statement date; on the statement day itself, today. */
export const latestStatementDate = (card: Pick<CreditCard, 'statement_day'>, today: Date) => lastDate(card.statement_day, today)

/** The statement date after the latest one, never today. */
export function nextStatementDate(card: Pick<CreditCard, 'statement_day'>, today: Date) {
  const latest = latestStatementDate(card, today)
  return dayInMonth(latest.getFullYear(), latest.getMonth() + 1, card.statement_day)
}

/** The statement date before the latest one: where the billed cycle starts (exclusive). */
export function previousStatementDate(card: Pick<CreditCard, 'statement_day'>, today: Date) {
  const latest = latestStatementDate(card, today)
  return dayInMonth(latest.getFullYear(), latest.getMonth() - 1, card.statement_day)
}

/** Days a printed statement date may be off `statement_day` and still be that cut (weekends, holidays; JJ-57). */
export const STATEMENT_SHIFT_DAYS = 3

const dayGap = (a: Date, b: Date) => Math.abs(Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86_400_000))
const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`)

/** Days from a printed statement date to the nearest `statement_day` (that month or either side). */
export function statementDayGap(statementDay: number, printed: string) {
  const d = dayOf(printed)
  return Math.min(...[-1, 0, 1].map((n) => dayGap(d, dayInMonth(d.getFullYear(), d.getMonth() + n, statementDay))))
}

/**
 * A date stored on the card is the latest bill's (JJ-57, JJ-141): printed within
 * `STATEMENT_SHIFT_DAYS` of the latest statement date. An older or a later cut is too far away.
 */
const isLatestCut = (printed: string | null | undefined, statementDate: Date) =>
  !!printed && dayGap(dayOf(printed), statementDate) <= STATEMENT_SHIFT_DAYS

/** Two printed dates of the same cut (see `STATEMENT_SHIFT_DAYS`). */
export const sameCut = (a: string, b: string) => dayGap(dayOf(a), dayOf(b)) <= STATEMENT_SHIFT_DAYS

/** Due date of the latest bill: the first `due_day` after the latest statement date (next month when it is earlier in the month). */
export const billDueDate = (card: CycleCard, today: Date) => nextDate(card.due_day, addDays(latestStatementDate(card, today), 1))

/** Due date of the next bill, the one spending this cycle goes into. */
export const nextDueDate = (card: CycleCard, today: Date) => nextDate(card.due_day, addDays(nextStatementDate(card, today), 1))

/**
 * Money rule 3: a charge on this card dated after its latest statement date is not billed yet.
 * Current month only: a row of a past month is always billed (PO answer c).
 */
export function isUnbilled(tx: Pick<Transaction, 'tx_date' | 'type' | 'card_id'>, card: Pick<CreditCard, 'id' | 'statement_day'>, today: Date) {
  if (tx.type !== 'EXPENSE' || tx.card_id !== card.id) return false
  const day = txDay(tx)
  return isSameMonth(day, today) && day > latestStatementDate(card, today)
}

// One card ----------------------------------------------------------------

export type CycleState = 'noBill' | 'unpaid' | 'partial' | 'paid' | 'overdue'

/** What the latest bill is made of: `typed + carried + spending + subscriptions + installments - payments = bill` (before the floor at 0). */
export interface BillBreakdown {
  /** `initial_balance`, counted entirely as the latest bill. */
  typed: number
  /** Normal spending still owed from before the previous statement date (negative: credit). */
  carried: number
  /** Charges of the billed cycle, recurring ones left out. */
  spending: number
  /** Recurring charges of the billed cycle. */
  subscriptions: number
  installments: number
  /** Normal part of the payments of the billed cycle (its first statement day included, its last not), i.e. paid on the bill before. */
  payments: number
}

/**
 * Where an exact bill comes from: equal to the printed total of an imported statement, equal to the
 * total the user typed for this bill ('edited', JJ-141), or only the balance typed on the card.
 */
export type BillSource = 'statement' | 'edited' | 'typed'

export interface CycleView {
  card: CardView
  statementDate: Date
  /** The cycle billed on `statementDate` started the day after this. */
  previousStatementDate: Date
  /** Also when a card with no bill gets its first one. */
  nextStatementDate: Date
  dueDate: Date
  dueIn: number
  nextDueDate: Date
  /** Owed on the latest statement date, an unpaid earlier bill included. */
  bill: number
  /** Installment periods inside `bill`. */
  billedInstallments: number
  /** Bill payments from the latest statement date on (that day included) that count against this bill (normal part + billed periods). */
  paid: number
  /** Part of `paid` that went to installment periods of this bill (future periods paid early not included). */
  paidToInstallments: number
  due: number
  /** Paid over the bill: comes off spending this cycle. */
  overpaid: number
  minimum: number
  /** `minimum` comes from the bank's figure stored for this bill, not from the 8% estimate (JJ-141). */
  minimumStored: boolean
  /** Card charges after the latest statement date. */
  cycleCharges: number
  /** "ยอดรูดรอบนี้": `cycleCharges` less `overpaid`, at least 0. */
  cycleSpend: number
  state: CycleState
  /** The bill is exact (no `~`): from an imported statement, or exactly what the user typed. */
  exact: boolean
  exactSource: BillSource | null
  /** When that statement was imported (ISO), for "ตรงกับใบแจ้งยอดที่นำเข้าเมื่อ …". */
  importedAt: string | null
  /** Whole baht, if `due` is left unpaid for a month. Never part of any debt total. */
  interestEstimate: number
  breakdown: BillBreakdown
  /** How much of the credit limit the card holds; see `freeLimit`. */
  limitUsed: number
}

/**
 * Installment periods billed on the statement of `date`: one for every plan on that bill
 * (`onBillAt`: added by then, from a statement, or with periods already paid) still open then. A
 * payment on the statement day pays that bill (JJ-58), so it does not count here.
 */
export function billedInstallmentsAt(card: CardView, transactions: Transaction[], date: Date) {
  return sumBy(billedPlansAt(card, transactions, date), (inst) => inst.monthly_amount)
}

/** Periods of plan `id` that bill payments in `payments` paid. */
const periodsPaid = (payments: Transaction[], id: string) =>
  sumBy(payments, (t) => t.metadata.payment?.installments.find((i) => i.id === id)?.periods ?? 0)

/** The stored rows plus the periods a credit paid (JJ-66), each once. */
const withCreditTicks = (card: CardView, transactions: Transaction[]) => [...transactions.filter((t) => !isCreditTick(t)), ...card.creditTicks]

/** The plans with a period on the statement of `date` (see `billedInstallmentsAt`). */
function billedPlansAt(card: CardView, transactions: Transaction[], date: Date) {
  const own = withCreditTicks(card, transactions).filter((t) => t.card_id === card.id && t.type === 'CARD_BILL_PAYMENT' && txDay(t) < date)
  return card.installments.filter(
    (inst) => onBillAt(inst, date) && Math.min(inst.total_months, inst.paid_months + periodsPaid(own, inst.id)) < inst.total_months,
  )
}

export function cycleView(card: CardView, transactions: Transaction[], today: Date): CycleView {
  const statementDate = latestStatementDate(card, today)
  const previous = previousStatementDate(card, today)
  const own = withCreditTicks(card, transactions).filter((t) => t.card_id === card.id)
  const charges = own.filter((t) => t.type === 'EXPENSE')
  const payments = own.filter((t) => t.type === 'CARD_BILL_PAYMENT')
  const upTo = (list: Transaction[], date: Date) => list.filter((t) => txDay(t) <= date)
  const between = (list: Transaction[]) => list.filter((t) => txDay(t) > previous && txDay(t) <= statementDate)
  const after = (list: Transaction[]) => list.filter((t) => txDay(t) > statementDate)
  // Charges on a statement day are on that bill; payments on it pay that bill (JJ-58), as `allocatePayment` does.
  const paidBefore = (date: Date) => payments.filter((t) => txDay(t) < date)
  const billPayments = payments.filter((t) => txDay(t) >= previous && txDay(t) < statementDate)
  const normalPart = (t: Transaction) => t.amount - installmentPart(t)

  const billedInstallments = billedInstallmentsAt(card, transactions, statementDate)
  const billedCharges = between(charges)
  const subscriptions = sumBy(billedCharges.filter((t) => t.metadata.subscription_id), (t) => t.amount)
  const breakdown: BillBreakdown = {
    typed: card.initial_balance,
    carried: round2(sumBy(upTo(charges, previous), (t) => t.amount) - sumBy(paidBefore(previous), normalPart)),
    spending: round2(sumBy(billedCharges, (t) => t.amount) - subscriptions),
    subscriptions,
    installments: billedInstallments,
    payments: sumBy(billPayments, normalPart),
  }
  // Negative when an earlier overpayment is still a credit; it then comes off spending this cycle.
  const rawBill = round2(
    breakdown.typed + breakdown.carried + breakdown.spending + breakdown.subscriptions + breakdown.installments - breakdown.payments,
  )
  const bill = Math.max(0, rawBill)

  const cyclePayments = payments.filter((t) => txDay(t) >= statementDate)
  // Only the installment periods inside this bill count against it, per plan: closing a plan early
  // pays its future periods, which are not part of the bill, are no credit on normal spending and do
  // not pay another plan's period (JJ-65).
  const paidToInstallments = round2(
    sumBy(billedPlansAt(card, transactions, statementDate), (inst) =>
      Math.min(inst.monthly_amount, periodsPaid(cyclePayments, inst.id) * inst.monthly_amount),
    ),
  )
  const paid = round2(sumBy(cyclePayments, normalPart) + paidToInstallments)
  const due = Math.max(0, round2(bill - paid))
  const overpaid = Math.max(0, round2(paid - rawBill))
  const cycleCharges = sumBy(after(charges), (t) => t.amount)
  const cycleSpend = Math.max(0, round2(cycleCharges - overpaid))

  // Same estimate as `cardView`: 8% of normal spending, at least ฿500, plus installments in full.
  const billNormal = Math.max(0, round2(bill - billedInstallments))
  const minimumNormal = billNormal > 0 ? Math.max(Math.min(billNormal, 500), Math.round(billNormal * 0.08)) : 0
  // The bank's own minimum when this bill's is stored (JJ-141).
  const stored = isLatestCut(card.bill_date, statementDate)
  const minimumStored = stored && card.bill_minimum != null
  const billMinimum = minimumStored ? card.bill_minimum! : minimumNormal + billedInstallments
  const minimum = Math.max(0, round2(Math.min(bill, billMinimum) - paid))

  const dueDate = billDueDate(card, today)
  const state: CycleState =
    bill === 0 ? (paid > 0 ? 'paid' : 'noBill') : due === 0 ? 'paid' : startOfDay(today) > dueDate ? 'overdue' : paid > 0 ? 'partial' : 'unpaid'

  // Only a bill equal to the stored total is the bank's or the user's figure (JJ-141).
  const hasTotal = stored && card.bill_total != null
  const matches = hasTotal && round2(Math.max(0, card.bill_total!)) === bill
  const onCard = isLatestCut(card.last_statement_date, statementDate)
  const imported = own.find((t) => t.metadata.statement?.period === dateInput(statementDate))
  const chatInBill = upTo(charges, statementDate).some((t) => !t.metadata.statement)
  const exactSource: BillSource | null = matches && card.bill_source ? (card.bill_source === 'user' ? 'edited' : 'statement') : chatInBill || hasTotal ? null : 'typed'

  return {
    card,
    statementDate,
    previousStatementDate: previous,
    nextStatementDate: nextStatementDate(card, today),
    dueDate,
    dueIn: daysUntil(dueDate, today),
    nextDueDate: nextDueDate(card, today),
    bill,
    billedInstallments,
    paid,
    paidToInstallments,
    due,
    overpaid,
    minimum,
    minimumStored,
    cycleCharges,
    cycleSpend,
    state,
    exact: exactSource !== null,
    exactSource,
    importedAt: (onCard ? card.last_statement_imported_at : null) ?? imported?.metadata.statement?.at ?? null,
    interestEstimate: due > 0 ? Math.round((due * card.interest_rate) / 100 / 12) : 0,
    breakdown,
    // = unpaid normal part of the bill + spending this cycle + installment periods left. `instRemain`
    // already holds the period inside the bill, so it is counted once (from `normalSigned`, which is
    // the bill's normal part less normal payments plus this cycle's charges).
    limitUsed: round2(Math.max(0, card.normalSigned) + card.instRemain),
  }
}

/** The bill before it stops at 0: negative when an earlier overpayment is still a credit. */
export const signedBill = ({ breakdown: b }: CycleView) => round2(b.typed + b.carried + b.spending + b.subscriptions + b.installments - b.payments)

/**
 * JJ-141: the `initial_balance` that makes the latest bill exactly `total`, so the debt, the limit and
 * what is left to pay all follow. Moving the balance can add or drop credit ticks (JJ-66), which move
 * the bill again, so it is worked out in steps; null if it does not settle. `signed`: `total` is a
 * `signedBill`, so a credit is hit exactly too, not only "nothing to pay".
 */
export function initialForBill(card: CreditCard, total: number, installments: Installment[], transactions: Transaction[], today: Date, signed = false): number | null {
  let initial = card.initial_balance
  for (let i = 0; i < 24; i++) {
    const v = cycleView(cardView({ ...card, initial_balance: initial }, installments, [], transactions, today), transactions, today)
    const raw = signedBill(v)
    if ((signed ? raw : v.bill) === round2(total)) return initial
    initial = round2(initial + total - raw)
  }
  return null
}

// All cards ---------------------------------------------------------------

/**
 * Money rule 6, "วงเงินว่าง": the limit less what every card of the pool holds. Negative `free` is
 * "เกินวงเงิน ฿X". Cards of one `limit_group` get the same answer.
 */
export function freeLimit(pool: LimitPool, cycleViews: CycleView[]) {
  const ids = new Set(pool.cards.map((c) => c.id))
  const used = sumBy(cycleViews.filter((v) => ids.has(v.card.id)), (v) => v.limitUsed)
  return { limit: pool.limit, used, free: round2(pool.limit - used) }
}

/** Card bills still to pay and loan installments not paid this month. */
export function stillToPay(cycleViews: CycleView[], loans: LoanView[]) {
  const owing = cycleViews.filter((v) => v.due > 0)
  const dates = owing.map((v) => v.dueDate.getTime())
  return {
    cards: {
      total: sumBy(owing, (v) => v.due),
      count: owing.length,
      nextDue: dates.length ? new Date(Math.min(...dates)) : null,
      lastDue: dates.length ? new Date(Math.max(...dates)) : null,
    },
    loans: { total: sumBy(loans, (l) => l.due) },
  }
}

/** Recurring payments not on a card, billed this month and not recorded or handled yet. */
export const recurringUnpaid = (subs: Subscription[], today: Date) =>
  sumBy(
    subs.filter((s) => s.kind === 'out' && s.is_active && !s.card_id && isBillingMonth(s, monthIndex(today)) && !isHandled(s, today)),
    (s) => s.monthly_amount,
  )

/**
 * Money rule 7, "เหลือใช้ได้": all money in wallets (savings included) less every unpaid card bill,
 * recurring payments not on a card and loan installments still unpaid this month. Spending this cycle
 * is not taken off.
 */
export function leftToSpend(wallets: Account[], transactions: Transaction[], cycleViews: CycleView[], subs: Subscription[], loans: LoanView[], today: Date) {
  const total = walletsTotal(wallets, transactions)
  const toPay = stillToPay(cycleViews, loans)
  const subscriptions = recurringUnpaid(subs, today)
  const recurring = round2(subscriptions + toPay.loans.total)
  return {
    value: round2(total - toPay.cards.total - recurring),
    walletsTotal: total,
    cards: toPay.cards.total,
    recurring,
    /** The two parts of `recurring`. */
    subscriptions,
    loans: toPay.loans.total,
  }
}

/**
 * Where the month's spending went (monthly summary): cash and transfers (loan payments left out),
 * card charges already billed, installment periods billed on a statement of this month, and card
 * charges not billed yet (current month only). `total` ("ใช้ไป") is the sum of the four.
 */
export function monthSpendSplit(transactions: Transaction[], cycleViews: CycleView[], year: number, month: number, today: Date) {
  const first = new Date(year, month, 1)
  const expenses = transactions.filter((t) => t.type === 'EXPENSE' && isSameMonth(new Date(t.tx_date), first))
  const cards = new Map(cycleViews.map((v) => [v.card.id, v.card]))
  const cash = sumBy(expenses.filter((t) => t.payment_method === 'CASH_TRANSFER' && !isLoanPayment(t)), (t) => t.amount)
  const onCard = expenses.filter((t) => t.payment_method === 'CREDIT_CARD')
  const unbilledRows = onCard.filter((t) => {
    const card = t.card_id ? cards.get(t.card_id) : undefined
    return !!card && isUnbilled(t, card, today)
  })
  const unbilled = sumBy(unbilledRows, (t) => t.amount)
  const billed = round2(sumBy(onCard, (t) => t.amount) - unbilled)
  const todayStart = startOfDay(today)
  const installments = sumBy(cycleViews, (v) => {
    const date = dayInMonth(year, month, v.card.statement_day)
    return date <= todayStart ? billedInstallmentsAt(v.card, transactions, date) : 0
  })
  return { cash, billed, installments, unbilled, total: round2(cash + billed + installments + unbilled) }
}
