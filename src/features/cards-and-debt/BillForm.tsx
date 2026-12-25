import { useMemo, useState, type FormEvent } from 'react'
import { ErrorNote } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { OnCard, Sheet } from '../../components/ui/Sheet'
import { cycleView, sameCut } from '../../lib/billingCycle'
import { dateInput, shortDate, toNumber } from '../../lib/format'
import type { CardView } from '../../lib/calculators'
import { saveBill, useData } from '../../store/data'
import { closeSheet, showToast, useUi } from '../../store/ui'

/** JJ-141: the latest bill's total and minimum, as the bank printed them. */
export function BillForm({ card }: { card: CardView }) {
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const v = useMemo(() => cycleView(card, transactions, today), [card, transactions, today])
  const stored = card.bill_minimum != null && card.bill_date && sameCut(card.bill_date, dateInput(v.statementDate))
  const [total, setTotal] = useState(v.state === 'noBill' ? '' : String(v.bill))
  const [minimum, setMinimum] = useState(stored ? String(card.bill_minimum) : '')
  const [tried, setTried] = useState(false)
  const amount = toNumber(total)
  const min = minimum.trim() ? toNumber(minimum) : null
  const error = !total.trim() || !(amount >= 0) ? 'กรุณากรอกยอดบิล' : min !== null && !(min >= 0 && min <= amount) ? 'ยอดขั้นต่ำต้องไม่เกินยอดบิล' : ''

  function save(e: FormEvent) {
    e.preventDefault()
    if (error) return setTried(true)
    closeSheet()
    void saveBill(card.id, amount, min).then((ok) => showToast(ok ? 'แก้ยอดบิลแล้ว' : 'แก้ยอดบิลไม่สำเร็จ'))
  }

  return (
    <Sheet title="แก้ยอดบิลล่าสุด" subtitle={<span className="flex flex-wrap gap-x-1.5"><OnCard label="" card={card} />· บิลวันที่ {shortDate(v.statementDate)}</span>}>
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <MoneyField label="ยอดบิลเต็มจำนวน" placeholder="0" value={total} onValue={setTotal} />
        <MoneyField label="ขั้นต่ำ (ไม่บังคับ)" placeholder="ให้แอปประมาณ" value={minimum} onValue={setMinimum} />
        <p className="text-xs leading-relaxed text-muted">
          กรอกตามใบแจ้งยอด ก่อนหักที่จ่ายไปแล้ว แอปจะหักยอดที่จ่ายตั้งแต่วันที่ {shortDate(v.statementDate)} ให้เอง ส่วนยอดรูดหลังวันนั้นไปอยู่บิลรอบหน้า
        </p>
        {tried && error && <ErrorNote>{error}</ErrorNote>}
        <button className="h-[50px] rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">บันทึกยอดบิล</button>
      </form>
    </Sheet>
  )
}
