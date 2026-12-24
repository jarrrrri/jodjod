// JJ-24: asks before deleting a wallet, from its details (W2). JJ-38: the default wallet too, naming the one that takes its place.
// Opened with openSheet({ kind: 'walletDelete', walletId }).
import { ArrowLeftRight } from 'lucide-react'
import { Sheet } from '../../components/ui/Sheet'
import { linkedCount, linkedLine } from '../../lib/deletedLabel'
import { baht } from '../../lib/format'
import { recurringMoving } from '../../lib/subscriptions'
import { findWallet, nextDefaultWallet, walletBalance } from '../../lib/wallets'
import { activeGoal, useData } from '../../store/data'
import { closeSheet } from '../../store/ui'
import { deleteWallet, transferFirst } from './WalletDeleteModel'

const BOX = 'rounded-xl bg-slate-50 px-3.5 py-3 text-[13px] leading-relaxed text-slate-700'

export function WalletDeleteSheet({ walletId }: { walletId: string }) {
  const wallet = useData((s) => findWallet(s.accounts, walletId))
  const transactions = useData((s) => s.transactions)
  const accounts = useData((s) => s.accounts)
  const subscriptions = useData((s) => s.subscriptions)
  const goal = useData((s) => activeGoal(s.goals, 'save'))

  if (!wallet) {
    return (
      <Sheet title="กระเป๋าเงิน">
        <p className={BOX}>ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว</p>
      </Sheet>
    )
  }

  const balance = walletBalance(wallet, transactions)
  const linked = linkedLine(linkedCount(transactions, 'account', wallet.id), 'account')
  const moving = recurringMoving(subscriptions, accounts, wallet.id)
  const nextName = wallet.is_default ? nextDefaultWallet(accounts, wallet.id)?.name : undefined
  return (
    <Sheet title={`ลบ “${wallet.name}” ?`} closeButton={false}>
      <div className={`flex flex-col gap-1.5 ${BOX}`}>
        {/* JJ-86: a warning, not a block; the goal then asks for a new wallet. */}
        {goal && goal.account_id === wallet.id && <p className="font-semibold text-amber-800">กระเป๋านี้ผูกกับเป้า “{goal.name}” อยู่</p>}
        {balance > 0 && (
          <p>
            ยอดคงเหลือ <b className="font-bold">{baht(balance)}</b> จะหายไปจากยอดรวมทุกกระเป๋า
          </p>
        )}
        {linked && <p>{linked}</p>}
        {moving && (
          <p>
            รายการประจำ {moving.count} รายการที่ใช้กระเป๋านี้จะเปลี่ยนไปใช้ “{moving.target.name}”
          </p>
        )}
        <p>รายการที่เคยจดไว้ยังนับอยู่ในสรุปรายเดือน</p>
        {nextName && <p>“{nextName}” จะเป็นบัญชีหลักแทน รายการที่ไม่ได้เลือกกระเป๋าจะนับเข้าใบนี้</p>}
        <p>ลบแล้วกู้คืนไม่ได้</p>
      </div>
      {balance > 0 && (
        <button
          type="button"
          onClick={() => transferFirst(wallet.id, balance)}
          className="flex h-[50px] shrink-0 items-center justify-center gap-1.5 rounded-[14px] border border-slate-200 bg-white text-[15px] font-semibold text-[#4338CA]"
        >
          <ArrowLeftRight size={16} aria-hidden /> โอนเงินไปกระเป๋าอื่นก่อน
        </button>
      )}
      <div className="grid shrink-0 grid-cols-2 gap-2.5">
        <button type="button" autoFocus onClick={() => closeSheet()} className="h-[50px] rounded-[14px] border border-slate-300 text-[15px] font-semibold text-slate-700">
          ยกเลิก
        </button>
        <button type="button" onClick={() => void deleteWallet(wallet.id)} className="h-[50px] rounded-[14px] bg-[#E11D48] text-[15px] font-semibold text-white">
          ลบบัญชี
        </button>
      </div>
    </Sheet>
  )
}
