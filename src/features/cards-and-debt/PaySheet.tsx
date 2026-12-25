import { Info } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { OnCard, Sheet } from '../../components/ui/Sheet'
import { cycleView } from '../../lib/billingCycle'
import type { CardView } from '../../lib/calculators'
import { baht, shortDate, toNumber } from '../../lib/format'
import { checkSpend, findWallet } from '../../lib/wallets'
import { payBill, useData } from '../../store/data'
import { closeSheet, showToast, useUi } from '../../store/ui'
import { pickedWalletId } from '../chat-logger/payMethod'
import { PayFromChips } from '../wallets/PayFromChips'
import { PayOptions, type PayOption } from './PayOptions'
import { payMax, payNote } from './payNote'

/** "ahead" (JJ-63) is all of "ยอดรูดรอบนี้" when there is no bill left to pay; it saves as "custom". */
type Type = 'min' | 'custom' | 'full' | 'ahead'

export function PaySheet({ card }: { card: CardView }) {
  const [custom, setCustom] = useState('')
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  // JJ-51: "เต็มบิล" is what is left of the latest bill, "ขั้นต่ำ" that bill's minimum (JJ-50).
  const cycle = useMemo(() => cycleView(card, transactions, today), [card, transactions, today])
  const { due, minimum, minimumStored, dueDate, cycleSpend, nextStatementDate } = cycle
  // JJ-63: up to "ยอดรูดรอบนี้" may be paid ahead; the part above `due` comes off the next bill.
  const max = payMax(cycle)
  const hasBill = due > 0
  const [picked, setType] = useState<Type>(hasBill ? 'full' : 'ahead')
  // The bill may be paid off from another device while the sheet is open, or come due.
  const type: Type = hasBill ? (picked === 'ahead' ? 'full' : picked) : picked === 'custom' ? 'custom' : 'ahead'
  const [pickedWallet, setPickedWallet] = useState<string | null>(null)
  // The default wallet until one is picked, and again if the one picked is deleted from another device.
  const walletId = pickedWalletId({ cardId: null, walletId: pickedWallet }, undefined, accounts)
  const wallet = findWallet(accounts, walletId)
  const typed = toNumber(custom)
  const amount = type === 'full' ? due : type === 'min' ? minimum : type === 'ahead' ? cycleSpend : typed > 0 ? typed : 0
  const note = payNote(amount, { due, max, minimum, custom: type === 'custom', interestRate: card.interest_rate })
  const valid = amount > 0 && note?.tone !== 'rose'

  // Only a warning, as in the chat: the balance in the app may be behind the real one.
  const spend = wallet && valid ? checkSpend(wallet, amount, transactions) : undefined

  function confirm(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    closeSheet()
    void payBill(card, amount, type === 'ahead' ? 'custom' : type, walletId).then((saved) => {
      if (saved) showToast(`บันทึกการชำระ ${baht(amount)} แล้ว`)
    })
  }

  const customOption: PayOption<Type> = { type: 'custom', label: 'ระบุเอง', sub: type === 'custom' ? 'พิมพ์ยอดในช่องทางขวา' : 'ใส่ยอดที่ต้องการชำระ', amount: typed > 0 ? baht(typed) : '฿—' }
  const options: PayOption<Type>[] = hasBill ? [
    {
      type: 'min',
      label: 'ขั้นต่ำ',
      sub: minimum <= 0 ? 'จ่ายขั้นต่ำครบแล้ว' : minimumStored ? 'ตามใบแจ้งยอด หักที่จ่ายไปแล้ว' : 'ประมาณ 8% รวมงวดผ่อน · ดูยอดจริงในใบแจ้งหนี้',
      amount: baht(minimum),
      disabled: minimum <= 0,
    },
    customOption,
    { type: 'full', label: 'ตามยอด (เต็มจำนวน)', sub: 'ไม่เสียดอกเบี้ย', amount: baht(due) },
  ] : [
    { type: 'ahead', label: 'ยอดรูดรอบนี้ทั้งหมด', sub: 'จ่ายล่วงหน้า หักจากบิลรอบหน้า', amount: baht(cycleSpend), disabled: cycleSpend <= 0 },
    customOption,
  ]
  const tone = { rose: 'bg-rose-50 text-rose-700', amber: 'bg-amber-50 text-amber-800', neutral: 'bg-slate-50 text-slate-700' }

  return (
    <Sheet title="ชำระบิลบัตร" subtitle={<span className="flex flex-wrap gap-x-1.5"><OnCard label="" card={card} />· {hasBill ? `ครบกำหนด ${shortDate(dueDate)}` : `ตัดยอด ${shortDate(nextStatementDate)}`}</span>}>
      <form noValidate onSubmit={confirm} className="flex flex-col gap-3.5">
        <PayOptions options={options} value={type} onPick={setType} customType="custom" custom={custom} onCustom={setCustom} />
        {note && (
          <div role={note.tone === 'neutral' ? 'status' : 'alert'} className={`rounded-xl px-3 py-2.5 text-[13px] leading-relaxed ${tone[note.tone]}`}>
            {note.text}
          </div>
        )}
        <PayFromChips accounts={accounts} walletId={walletId} onPick={setPickedWallet} />
        {spend && spend.status !== 'ok' && <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed break-words text-amber-800">{spend.message}</p>}
        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
          <Info size={16} className="mt-px shrink-0" />
          กดยืนยันแล้ว แอปจะบันทึกรายการ “ชำระบัตรเครดิต” ของวันนี้ให้อัตโนมัติ {wallet && `และหักยอดจาก ${wallet.name} `}แอปไม่ได้โอนเงินให้ ต้องชำระกับธนาคารเอง
        </div>
        <button disabled={!valid} className="h-[52px] rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">
          {valid ? `ยืนยันชำระ ${baht(amount)}` : 'ระบุยอดที่จะชำระ'}
        </button>
      </form>
    </Sheet>
  )
}
