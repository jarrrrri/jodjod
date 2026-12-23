import { useMemo } from 'react'
import { leftToSpend, type CycleView } from '../../lib/billingCycle'
import { baht } from '../../lib/format'
import { findWallet } from '../../lib/wallets'
import { deleteTransaction, payFullBill, useCycleViews, useData, useLoanViews } from '../../store/data'
import { selectTab, showToast, useUi } from '../../store/ui'
import type { Account } from '../../types/database'
import { pickedWalletId } from './payMethod'

/** "เหลือใช้ได้" (money rule 7), worked out the same way for the chat header and its sheet. */
export function useLeftToSpend() {
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const subscriptions = useData((s) => s.subscriptions)
  const today = useUi((s) => s.today)
  const cycles = useCycleViews()
  const loans = useLoanViews()
  return useMemo(() => leftToSpend(accounts, transactions, cycles, subscriptions, loans, today), [accounts, transactions, cycles, subscriptions, loans, today])
}

/** Card `id`'s details in บัญชีของฉัน → บัตร. */
export function openCardDetail(id: string) {
  selectTab('cards')
  useUi.setState({ accountTab: 'cards', debtTab: 'card', cardId: id })
}

/**
 * "จ่ายเต็มบิลแล้ว": one bill payment of what is left of the latest bill, today, from the default
 * wallet (JJ-38), shaped like PaySheet "เต็มบิล". The toast's "ยกเลิก" deletes it again.
 */
export async function payAskedBill(view: CycleView, accounts: Account[]) {
  // The default wallet now: null when there is none, like PaySheet.
  const walletId = pickedWalletId({ cardId: null, walletId: null }, undefined, accounts)
  const from = findWallet(accounts, walletId)?.name ?? 'บัญชีหลัก'
  const amount = view.due
  const { id, saved } = payFullBill(view.card, amount, walletId)
  const ok = await saved
  if (ok) showToast(`บันทึกจ่ายเต็มบิล ${baht(amount)} จาก${from}แล้ว`, { label: 'ยกเลิก', run: () => void deleteTransaction(id) })
  return ok
}
