import { Chip } from '../../components/ui/controls'
import { payWallets, walletColor, walletLabel } from '../../lib/wallets'
import type { Account } from '../../types/database'

interface Props {
  accounts: Account[]
  /** The wallet picked; null while the wallets are not loaded. */
  walletId: string | null
  onPick: (id: string) => void
  /** The wallet the saved payment came from: listed even when it is hidden from "จ่ายจาก" or deleted. */
  savedId?: string | null
}

/** "จ่ายจาก" of a card bill payment: the wallets the user pays from. Never a card. */
export function PayFromChips({ accounts, walletId, onPick, savedId }: Props) {
  const wallets = payWallets(accounts, savedId)
  return (
    <div role="group" aria-label="จ่ายจาก" className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-slate-700">จ่ายจาก</span>
      <div className="flex flex-wrap gap-2">
        {wallets.map((w) => (
          <Chip key={w.id} active={walletId === w.id} onClick={() => onPick(w.id)}>
            <span className="size-[9px] shrink-0 rounded-full" style={{ backgroundColor: w.archived_at ? '#94A3B8' : walletColor(w).fg }} />
            <span className="min-w-0 truncate">{walletLabel(w)}</span>
          </Chip>
        ))}
        {!wallets.length && <span className="text-[13px] text-muted">โอน/เงินสด</span>}
      </div>
    </div>
  )
}
