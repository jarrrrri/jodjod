import { useMemo } from 'react'
import { cycleView, type CycleView } from '../../lib/billingCycle'
import { cardView, monthIncome, type CardView } from '../../lib/calculators'
import { incomeToCome } from '../../lib/subscriptions'
import { loanView, type LoanView } from '../../lib/loans'
import { useUi } from '../ui'
import { useData } from './core'

// Derived -------------------------------------------------------------------

/** Recurring income (or the profile's monthly income) still to come this month. */
export function useIncomeToCome() {
  const { subscriptions, transactions, profile } = useData()
  const today = useUi((s) => s.today)
  return useMemo(
    () => incomeToCome(subscriptions, profile?.monthly_income ?? 0, monthIncome(transactions, today), today),
    [subscriptions, transactions, profile, today],
  )
}


/** Every loan with its balance and this month's payment worked out from the latest data. */
export function useLoanViews(): LoanView[] {
  const { loans, transactions } = useData()
  const today = useUi((s) => s.today)
  return useMemo(() => loans.map((l) => loanView(l, transactions, today)), [loans, transactions, today])
}

/** Every card with its balance, bill and installments worked out from the latest data. */
export function useCardViews(): CardView[] {
  const { cards, installments, subscriptions, transactions } = useData()
  const today = useUi((s) => s.today)
  return useMemo(
    () => cards.map((c) => cardView(c, installments, subscriptions, transactions, today)),
    [cards, installments, subscriptions, transactions, today],
  )
}

/** Every card's real billing cycle (latest bill, paid, spending this cycle), worked out once for all screens. */
export function useCycleViews(): CycleView[] {
  const cards = useCardViews()
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  return useMemo(() => cards.map((c) => cycleView(c, transactions, today)), [cards, transactions, today])
}
