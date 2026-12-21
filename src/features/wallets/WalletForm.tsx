// Skeleton for JJ-17: add a wallet (W6), a full-screen page over the tab bar. Props are final; the
// body is a placeholder. Opened with openSheet({ kind: 'walletForm' }); saves with `addWallet`.
import { ChevronLeft } from 'lucide-react'
import { closeSheet } from '../../store/ui'
import { ComingSoon } from './ComingSoon'

export function WalletForm() {
  return (
    <div role="dialog" aria-modal="true" aria-label="เพิ่มกระเป๋าเงิน" className="absolute inset-0 z-30 flex flex-col bg-page">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2">
        <button aria-label="ปิด" onClick={() => closeSheet()} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <h1 className="text-lg font-bold">เพิ่มกระเป๋าเงิน</h1>
      </header>
      <ComingSoon />
    </div>
  )
}
