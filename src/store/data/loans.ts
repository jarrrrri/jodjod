import { loanBaseFor, loanExtraTitle, loanPaymentTitle, type LoanView } from '../../lib/loans'
import * as loanService from '../../services/loanService'
import { LOAN_CATEGORY, type LoanType } from '../../types/database'
import { useData, commit, without, patched, find, serverFields, newId } from './core'
import { addTransactions, methodFields } from './transactions'

// Loans ---------------------------------------------------------------------

export interface LoanInput {
  type: LoanType
  name: string
  lender: string
  /** Principal owed now. */
  balance: number
  monthly: number
  day: number
  rate: number | null
  total: number | null
  /** Periods paid so far. */
  paid: number
}

const loanFields = (input: LoanInput, base: { base_balance: number; paid_months: number }) => ({
  type: input.type,
  name: input.name.trim(),
  lender: input.lender.trim() || null,
  ...base,
  monthly_amount: input.monthly,
  due_day: input.day,
  interest_rate: input.rate,
  total_months: input.total,
})

export function addLoan(input: LoanInput) {
  const sort_order = Math.max(0, ...useData.getState().loans.map((l) => l.sort_order)) + 1
  const row = { id: newId(), ...loanFields(input, loanBaseFor(input.balance, input.paid, null, [])), sort_order }
  return commit(
    (d) => ({ loans: [...d.loans, { ...row, ...serverFields() }] }),
    (d) => ({ loans: without(d.loans, row.id) }),
    () => loanService.addLoan(row),
  )
}

/** Typing in a new balance or number of periods paid keeps the payments recorded in the app. */
export function updateLoan(id: string, input: LoanInput) {
  const { loans, transactions } = useData.getState()
  const before = find(loans, id)
  if (!before) return Promise.resolve(false)
  const patch = loanFields(input, loanBaseFor(input.balance, input.paid, before, transactions))
  return commit(
    (d) => ({ loans: patched(d.loans, id, patch) }),
    (d) => ({ loans: patched(d.loans, id, before) }),
    () => loanService.updateLoan(id, patch),
  )
}

/** Its payments stay in the history as expenses. */
export function deleteLoan(id: string) {
  const before = find(useData.getState().loans, id)
  if (!before) return Promise.resolve(false)
  return commit(
    (d) => ({ loans: without(d.loans, id) }),
    (d) => ({ loans: [...d.loans, before] }),
    () => loanService.deleteLoan(id),
  )
}

/**
 * Records a loan payment of `amount` from the wallet `walletId` (null: the default wallet).
 * `extra`: an extra payment (โปะ, JJ-142), which is not a period and goes to principal in full.
 */
export const payLoan = (loan: Pick<LoanView, 'id' | 'name'>, amount: number, walletId: string | null, extra = false) =>
  addTransactions([
    {
      id: newId(),
      tx_date: new Date().toISOString(),
      type: 'EXPENSE',
      category: LOAN_CATEGORY,
      category_id: null,
      item_title: extra ? loanExtraTitle(loan) : loanPaymentTitle(loan),
      amount,
      ...methodFields(null),
      account_id: walletId,
      is_edited: false,
      metadata: extra ? { loan_id: loan.id, loan_extra: true } : { loan_id: loan.id },
    },
  ])

