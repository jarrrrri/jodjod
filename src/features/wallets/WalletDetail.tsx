// Skeleton for JJ-15: a wallet's details (W2). Props are final; the body is a placeholder.
// Shown by App in place of the accounts tab while `useUi.walletDetailId` is set; see `openWalletDetail`.
import { ChevronLeft } from 'lucide-react'
import { useData } from '../../store/data'
import { closeWalletDetail } from '../../store/ui'
import { ComingSoon } from './ComingSoon'

export function WalletDetail({ walletId }: { walletId: string }) {
  const wallet = useData((s) => s.accounts.find((a) => a.id === walletId))
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-6">
      <header className="flex h-14 items-center gap-1 px-2">
        <button aria-label="กลับ" onClick={closeWalletDetail} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <h1 className="truncate text-lg font-bold">{wallet?.name ?? 'กระเป๋าเงิน'}</h1>
      </header>
      <ComingSoon />
    </div>
  )
}
