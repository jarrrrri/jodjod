import { CreditCard } from 'lucide-react'
import { useState } from 'react'
import type { CycleView } from '../../lib/billingCycle'
import { useData } from '../../store/data'
import { openCardDetail, payAskedBill } from './billActions'
import { askText } from './billAsk'

/**
 * "Paid the bill?" above today's messages (JJ-52): pay what is left of it in full in one tap, with
 * undo, or open the card to pay part of it.
 */
export function BillAskRow({ view }: { view: CycleView }) {
  const accounts = useData((s) => s.accounts)
  const [saving, setSaving] = useState(false)

  async function payInFull() {
    if (saving) return
    setSaving(true)
    await payAskedBill(view, accounts)
    setSaving(false)
  }

  return (
    <div className="flex shrink-0 flex-col gap-2.5 rounded-2xl bg-slate-100 px-3.5 py-3">
      <span className="flex gap-2 text-[13px] leading-normal text-slate-700">
        <CreditCard size={16} className="mt-0.5 shrink-0 text-slate-500" />
        <span>{askText(view)}</span>
      </span>
      <div className="flex gap-2">
        <button onClick={() => void payInFull()} disabled={saving} className="h-10 flex-1 rounded-[10px] bg-indigo-600 text-[13px] font-bold text-white disabled:bg-slate-300">
          จ่ายเต็มบิลแล้ว
        </button>
        <button onClick={() => openCardDetail(view.card.id)} className="h-10 shrink-0 rounded-[10px] border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700">
          จ่ายไม่เต็ม / ดูบิล ›
        </button>
      </div>
    </div>
  )
}
