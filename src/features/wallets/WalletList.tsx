// Skeleton for JJ-14: the wallets tab (W1, W8, W9). Props are final; the body is a placeholder.
// CardsTab shows this once WALLET_LIST_READY is turned on there.
import { ComingSoon } from './ComingSoon'

/** The "กระเป๋าเงิน" tab: wallets in groups (see `walletGroups`), with their balances. */
export function WalletList() {
  return (
    <section className="flex flex-col gap-1 px-4 pt-3.5">
      <h2 className="text-[15px] font-bold">กระเป๋าเงิน</h2>
      <ComingSoon />
    </section>
  )
}
