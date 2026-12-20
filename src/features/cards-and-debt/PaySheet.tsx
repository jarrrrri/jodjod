import { Info } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Field, moneyOnly } from '../../components/ui/controls'
import { OnCard, Sheet } from '../../components/ui/Sheet'
import { round2, type CardView } from '../../lib/calculators'
import { baht, shortDate, toNumber } from '../../lib/format'
import { payBill } from '../../store/data'
import { closeSheet, showToast } from '../../store/ui'

type Type = 'min' | 'custom' | 'full'

export function PaySheet({ card }: { card: CardView }) {
  const [type, setType] = useState<Type>('full')
  const [custom, setCustom] = useState('')
  const typed = toNumber(custom)
  const amount = type === 'full' ? card.remaining : type === 'min' ? card.minimumDue : typed > 0 ? typed : 0
  const tooMuch = amount > card.remaining
  const valid = amount > 0 && !tooMuch

  const warning = tooMuch
    ? `ยอดที่ระบุเกินยอดที่ต้องชำระ (${baht(card.remaining)})`
    : type === 'custom' && amount > 0 && amount < card.minimumDue
      ? `ต่ำกว่ายอดขั้นต่ำ ${baht(card.minimumDue)} อาจมีค่าปรับและดอกเบี้ยผิดนัดชำระ`
      : amount > 0 && amount < card.remaining
        ? `ส่วนที่เหลือ ${baht(round2(card.remaining - amount))} อาจถูกคิดดอกเบี้ย ${card.interest_rate}% ต่อปี`
        : ''

  function confirm(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    closeSheet()
    void payBill(card, amount, type).then((saved) => {
      if (saved) showToast(`บันทึกการชำระ ${baht(amount)} แล้ว`)
    })
  }

  const options: { type: Type; label: string; sub: string; amount: string; disabled?: boolean }[] = [
    {
      type: 'min',
      label: 'ขั้นต่ำ',
      sub: card.minimumDue > 0 ? 'ประมาณ 8% รวมงวดผ่อน · ดูยอดจริงในใบแจ้งหนี้' : 'จ่ายขั้นต่ำครบแล้ว',
      amount: baht(card.minimumDue),
      disabled: card.minimumDue <= 0,
    },
    { type: 'custom', label: 'ระบุเอง', sub: 'ใส่ยอดที่ต้องการชำระ', amount: typed > 0 ? baht(typed) : '฿—' },
    { type: 'full', label: 'ตามยอด (เต็มจำนวน)', sub: 'ไม่เสียดอกเบี้ย', amount: baht(card.remaining) },
  ]

  return (
    <Sheet title="ชำระบิลบัตร" subtitle={<span className="flex flex-wrap gap-x-1.5"><OnCard label="" card={card} />· ครบกำหนด {shortDate(card.dueDate)}</span>}>
      <form noValidate onSubmit={confirm} className="flex flex-col gap-3.5">
        <div role="radiogroup" aria-label="เลือกยอดที่จะชำระ" className="flex flex-col gap-2">
          {options.map((o) => {
            const on = type === o.type
            return (
              <button
                key={o.type}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={o.disabled}
                onClick={() => setType(o.type)}
                className={`flex items-center gap-3 rounded-[14px] border-[1.5px] px-3.5 py-3 text-left disabled:bg-slate-50 disabled:text-slate-400 ${on ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}
              >
                <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600' : 'border-slate-300'}`}>{on && <span className="size-2.5 rounded-full bg-indigo-600" />}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-semibold">{o.label}</span>
                  <span className={`text-xs ${o.disabled ? '' : 'text-muted'}`}>{o.sub}</span>
                </span>
                <span className="shrink-0 font-bold">{o.amount}</span>
              </button>
            )
          })}
        </div>
        {type === 'custom' && <Field autoFocus label="ระบุยอดที่จะชำระ (บาท)" inputMode="decimal" placeholder="เช่น 3,000" value={custom} onValue={(v) => setCustom(moneyOnly(v))} />}
        {warning && (
          <div role="alert" className={`rounded-xl px-3 py-2.5 text-[13px] leading-relaxed ${tooMuch ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>
            {warning}
          </div>
        )}
        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
          <Info size={16} className="mt-px shrink-0" />
          กดยืนยันแล้ว แอปจะบันทึกรายการ “ชำระบัตรเครดิต” ของวันนี้ให้อัตโนมัติ (จ่ายจากโอน/เงินสด) แอปไม่ได้โอนเงินให้ ต้องชำระกับธนาคารเอง
        </div>
        <button disabled={!valid} className="h-[52px] rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">
          {valid ? `ยืนยันชำระ ${baht(amount)}` : 'ระบุยอดที่จะชำระ'}
        </button>
      </form>
    </Sheet>
  )
}
