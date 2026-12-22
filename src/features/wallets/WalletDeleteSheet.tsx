// JJ-24: asks before deleting a wallet, from its details (W2), or says the default wallet can't be.
// Opened with openSheet({ kind: 'walletDelete', walletId }).
import { ArrowLeftRight } from 'lucide-react'
import { Sheet } from '../../components/ui/Sheet'
import { baht } from '../../lib/format'
import { findWallet, walletBalance } from '../../lib/wallets'
import { useData } from '../../store/data'
import { closeSheet } from '../../store/ui'
import { deleteWallet, transferFirst } from './WalletDeleteModel'

const BOX = 'rounded-xl bg-slate-50 px-3.5 py-3 text-[13px] leading-relaxed text-slate-700'

export function WalletDeleteSheet({ walletId }: { walletId: string }) {
  const wallet = useData((s) => findWallet(s.accounts, walletId))
  const transactions = useData((s) => s.transactions)

  if (!wallet) {
    return (
      <Sheet title="กระเป๋าเงิน">
        <p className={BOX}>ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว</p>
      </Sheet>
    )
  }

  if (wallet.is_default) {
    return (
      <Sheet title={`ลบ “${wallet.name}” ไม่ได้`} closeButton={false}>
        <p className={BOX}>นี่เป็นบัญชีหลัก รายการที่ไม่ได้เลือกกระเป๋าจะนับเข้าใบนี้ ถ้าไม่ได้ใช้แล้ว แก้ชื่อหรือยอดแทนได้</p>
        <button type="button" autoFocus onClick={() => closeSheet()} className="h-[50px] shrink-0 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">
          เข้าใจแล้ว
        </button>
      </Sheet>
    )
  }

  const balance = walletBalance(wallet, transactions)
  return (
    <Sheet title={`ลบ “${wallet.name}” ?`} closeButton={false}>
      <div className={`flex flex-col gap-1.5 ${BOX}`}>
        {balance > 0 && (
          <p>
            ยอดคงเหลือ <b className="font-bold">{baht(balance)}</b> จะหายไปจากยอดรวมทุกกระเป๋า
          </p>
        )}
        <p>รายการที่เคยจดไว้ยังนับอยู่ในสรุปรายเดือน</p>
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
