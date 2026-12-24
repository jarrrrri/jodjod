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

export interface LoanView extends Loan {
  /** Principal still owed. */
  balance: number
  /** Periods paid, in the app or before it. */
  paid: number
  /** Periods left; estimated from the balance when the number of periods isn't known. */
  left: number
  closed: boolean
  /** This month's payment, which "ยกเลิก" deletes. */
  paidTx: Transaction | null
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
function principalPart(loan: Loan, balance: number, amount: number) {
  const interest = loan.type === 'car' || !loan.interest_rate ? 0 : round2((balance * loan.interest_rate) / 1200)
  return Math.min(balance, Math.max(0, round2(amount - interest)))
}

const paymentsOf = (loan: Pick<Loan, 'id'>, transactions: Transaction[]) =>
  transactions.filter((t) => isLoanPayment(t) && t.metadata.loan_id === loan.id).sort((a, b) => a.tx_date.localeCompare(b.tx_date))

export function loanView(loan: Loan, transactions: Transaction[], today: Date): LoanView {
  const payments = paymentsOf(loan, transactions)
  let balance = loan.base_balance
  for (const t of payments) balance = round2(balance - principalPart(loan, balance, t.amount))
  const paid = loan.paid_months + payments.length
  const paidTx = payments.findLast((t) => isSameMonth(new Date(t.tx_date), today)) ?? null
  const left = loan.total_months ? Math.max(0, loan.total_months - paid) : balance > 0 ? Math.ceil(balance / loan.monthly_amount) : 0
  const closed = balance <= 0 || left === 0
  const dueDate = dayInMonth(today.getFullYear(), today.getMonth(), loan.due_day)
  // Paid this month: the periods left start next month.
  const endMonth = left > 0 ? new Date(today.getFullYear(), today.getMonth() + left - (paidTx ? 0 : 1), 1) : null
  return {
    ...loan,
    balance: Math.max(0, balance),
    paid,
    left,
    closed,
    paidTx,
    due: closed || paidTx ? 0 : loan.monthly_amount,
    dueDate,
    dueIn: daysUntil(dueDate, today),
    endMonth,
  }
}

/** The `base_balance` and `paid_months` that show `balance` and `paid`, keeping the payments made in the app. */
export function loanBaseFor(balance: number, paid: number, loan: Loan | null, transactions: Transaction[]) {
  if (!loan) return { base_balance: balance, paid_months: paid }
  const payments = paymentsOf(loan, transactions)
  const view = loanView(loan, transactions, new Date())
  return {
    base_balance: round2(balance + loan.base_balance - view.balance),
    paid_months: Math.max(0, paid - payments.length),
  }
}

export const loanPaymentTitle = (loan: Pick<Loan, 'name'>) => `ค่างวด ${loan.name}`
export { LOAN_CATEGORY }
