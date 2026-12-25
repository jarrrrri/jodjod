import { LOAN_CATEGORY, type Loan, type LoanType, type Transaction } from '../types/database'
import { dayInMonth, daysUntil, isSameMonth, round2 } from './calculators'

export const LOAN_TYPES: { id: LoanType; label: string; short: string; fg: string; bg: string }[] = [
  { id: 'home', label: 'ผ่อนบ้าน', short: 'บ้าน', fg: '#C2410C', bg: '#FFEDD5' },
  { id: 'car', label: 'ผ่อนรถ', short: 'รถ', fg: '#0369A1', bg: '#E0F2FE' },
  { id: 'personal', label: 'สินเชื่อส่วนบุคคล', short: 'ส่วนบุคคล', fg: '#7C3AED', bg: '#EDE9FE' },
  { id: 'other', label: 'อื่นๆ', short: 'อื่นๆ', fg: '#475569', bg: '#F1F5F9' },
]
export const loanStyle = (type: LoanType) => LOAN_TYPES.find((t) => t.id === type) ?? LOAN_TYPES[3]

/** "สินเชื่อรถ", "สินเชื่อบ้าน"...; a personal loan is already "สินเชื่อส่วนบุคคล". */
export const loanLabel = (type: LoanType) => (type === 'personal' ? loanStyle(type).label : `สินเชื่อ${loanStyle(type).short}`)

export const isLoanPayment = (t: Pick<Transaction, 'type' | 'metadata'>) => t.type === 'EXPENSE' && !!t.metadata.loan_id
/** JJ-142: an extra payment (โปะ) is not a period and pays no interest; all of it reduces principal. */
export const isLoanExtra = (t: Pick<Transaction, 'metadata'>) => t.metadata.loan_extra === true

export interface LoanView extends Loan {
  /** Principal still owed. */
  balance: number
  /** Periods paid, in the app or before it. */
  paid: number
  /** Periods left; estimated from the balance when the number of periods isn't known. */
  left: number
  closed: boolean
  /** This month's regular payment (a period), which "ยกเลิก" deletes. */
  paidTx: Transaction | null
  /** This month's extra payments (โปะ), oldest first. */
  extraTxs: Transaction[]
  /** A regular payment that leaves the balance at exactly 0: the balance plus this month's interest. */
  payoff: number
  /** Still to pay this month. */
  due: number
  /** This month's due date. */
  dueDate: Date
  dueIn: number
  /** The month of the last period, if any are left. */
  endMonth: Date | null
}

/**
 * Part of a payment that brings the principal down. A car loan in Thailand is usually at a flat
 * rate, and the balance the user types in already holds its interest, so all of it counts.
 */
const monthInterest = (loan: Loan, balance: number) => (loan.type === 'car' || !loan.interest_rate || balance <= 0 ? 0 : round2((balance * loan.interest_rate) / 1200))

/** A regular payment pays one month's interest first; an extra payment goes to principal in full. */
function principalPart(loan: Loan, balance: number, t: Transaction) {
  const interest = isLoanExtra(t) ? 0 : monthInterest(loan, balance)
  return Math.min(balance, Math.max(0, round2(t.amount - interest)))
}

const paymentsOf = (loan: Pick<Loan, 'id'>, transactions: Transaction[]) =>
  transactions.filter((t) => isLoanPayment(t) && t.metadata.loan_id === loan.id).sort((a, b) => a.tx_date.localeCompare(b.tx_date))

export function loanView(loan: Loan, transactions: Transaction[], today: Date): LoanView {
  const payments = paymentsOf(loan, transactions)
  const regular = payments.filter((t) => !isLoanExtra(t))
  let balance = loan.base_balance
  for (const t of payments) balance = round2(balance - principalPart(loan, balance, t))
  balance = Math.max(0, balance)
  const paid = loan.paid_months + regular.length
  const thisMonth = (t: Transaction) => isSameMonth(new Date(t.tx_date), today)
  const paidTx = regular.findLast(thisMonth) ?? null
  const payoff = round2(balance + monthInterest(loan, balance))
  const left = loan.total_months ? Math.max(0, loan.total_months - paid) : balance > 0 ? Math.ceil(balance / loan.monthly_amount) : 0
  const closed = balance <= 0 || left === 0
  const dueDate = dayInMonth(today.getFullYear(), today.getMonth(), loan.due_day)
  // Paid this month: the periods left start next month.
  const endMonth = left > 0 ? new Date(today.getFullYear(), today.getMonth() + left - (paidTx ? 0 : 1), 1) : null
  return {
    ...loan,
    balance,
    paid,
    left,
    closed,
    paidTx,
    extraTxs: payments.filter((t) => isLoanExtra(t) && thisMonth(t)),
    payoff,
    // "ค่างวดนี้" never asks for more than paying the loan off.
    due: closed || paidTx ? 0 : Math.min(loan.monthly_amount, payoff),
    dueDate,
    dueIn: daysUntil(dueDate, today),
    endMonth,
  }
}

/**
 * The `base_balance` and `paid_months` that show `balance` and `paid`, keeping the payments made in the app.
 * Extra payments are not periods. With interest, each payment's interest follows the base, so the base is
 * found by secant steps, then nudged by a satang to the closest balance shown. Each payment's interest is
 * rounded, so some balances can't be reached: the shown balance can be a few satang off the typed one, more
 * at high rates over many payments (about ฿0.20 at 28% over 84 payments). The PO accepted this (JJ-142,
 * 25 ธ.ค. 69). It doesn't build up: typing the shown balance again keeps it.
 */
export function loanBaseFor(balance: number, paid: number, loan: Loan | null, transactions: Transaction[]) {
  if (!loan) return { base_balance: balance, paid_months: paid }
  const regular = paymentsOf(loan, transactions).filter((t) => !isLoanExtra(t))
  const now = new Date()
  const shown = (base: number) => loanView({ ...loan, base_balance: base }, transactions, now).balance
  let [b0, f0] = [loan.base_balance, shown(loan.base_balance)]
  let [b1, f1] = [round2(b0 + balance - f0), 0]
  for (let i = 0; i < 30; i++) {
    f1 = shown(b1)
    if (f1 === balance || b1 === b0) break
    // A paid-off stretch is flat: step 1:1 there.
    const slope = (f1 - f0) / (b1 - b0) > 0 ? (f1 - f0) / (b1 - b0) : 1
    ;[b0, f0] = [b1, f1]
    b1 = round2(b1 + (balance - f1) / slope)
  }
  const gap = (b: number) => Math.abs(shown(b) - balance)
  for (let i = 0; i < 100 && gap(b1) > 0; i++) {
    const step = shown(b1) < balance ? 0.01 : -0.01
    if (gap(round2(b1 + step)) >= gap(b1)) break
    b1 = round2(b1 + step)
  }
  return { base_balance: b1, paid_months: Math.max(0, paid - regular.length) }
}

export const loanPaymentTitle = (loan: Pick<Loan, 'name'>) => `ค่างวด ${loan.name}`
export const loanExtraTitle = (loan: Pick<Loan, 'name'>) => `โปะ ${loan.name}`
export { LOAN_CATEGORY }
