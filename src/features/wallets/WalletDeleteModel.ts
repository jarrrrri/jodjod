// What the sheet that deletes a wallet (JJ-24) does, kept apart from the sheet so it can be tested.
import { findWallet, isLastWallet } from '../../lib/wallets'
import { archiveWallet, useData } from '../../store/data'
import { closeWalletDetail, replaceSheet, showToast, useUi } from '../../store/ui'
import { loadPickedWallet, savePickedWallet } from '../chat-logger/payFrom'

/**
 * Deletes the wallet and goes back to the wallet list, past its details. The list shows at once; if
 * saving fails the wallet comes back, with a toast from the store.
 */
export async function deleteWallet(id: string) {
  const { accounts } = useData.getState()
  const wallet = findWallet(accounts, id)
  // Gone already: a second tap, or deleted on another device.
  if (!wallet) return false
  // Refused, with the store's toast, before the details close: the user stays where they were.
  if (isLastWallet(accounts, id)) return archiveWallet(id)
  if (wallet.is_default) return false
  closeWalletDetail()
  // Shown at once; the popstate that follows agrees.
  useUi.setState({ sheets: [], walletDetailId: null })
  const saved = await archiveWallet(id)
  if (!saved) return false
  // While it was being saved the chat already used the default wallet; see `chatWallet`.
  if (useUi.getState().chatWalletId === id) useUi.setState({ chatWalletId: null })
  if (loadPickedWallet() === id) savePickedWallet(null)
  showToast(`ลบ “${wallet.name}” แล้ว`)
  return true
}

/** Opens the transfer sheet in place of this one, with everything the wallet holds filled in. */
export const transferFirst = (walletId: string, balance: number) => replaceSheet({ kind: 'walletFlow', walletId, mode: 'xfer', amount: balance })
