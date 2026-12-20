import { useState, type FormEvent } from 'react'
import { Chip, digitsOnly, ErrorNote, Field, FormButtons, moneyOnly } from '../../components/ui/controls'
import { OnCard, Sheet } from '../../components/ui/Sheet'
import type { CardView } from '../../lib/calculators'
import { toNumber } from '../../lib/format'
import { addSubscription, deleteSubscription, updateSubscription } from '../../store/data'
import { closeSheet, openSheet } from '../../store/ui'
import type { Subscription } from '../../types/database'

const POPULAR = ['Netflix', 'Spotify Premium', 'YouTube Premium', 'Disney+ Hotstar', 'iCloud+', 'Google One', 'ChatGPT Plus', 'Apple Music']

export function SubscriptionForm({ card, item }: { card: CardView; item?: Subscription }) {
  const [name, setName] = useState(item?.service_name ?? '')
  const [amountText, setAmount] = useState(item ? String(item.monthly_amount) : '')
  const [dayText, setDay] = useState(item ? String(item.billing_day) : '')
  const [tried, setTried] = useState(false)
  const amount = toNumber(amountText)
  const day = Number(dayText)
  const valid = name.trim() !== '' && amount > 0 && day >= 1 && day <= 31

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const row = { card_id: card.id, service_name: name.trim(), monthly_amount: amount, billing_day: day, is_active: true }
    closeSheet()
    void (item ? updateSubscription(item.id, row) : addSubscription(row))
  }

  const remove =
    item &&
    (() =>
      openSheet({
        kind: 'confirm',
        title: `ลบ ${item.service_name} ออกจากบัตรนี้?`,
        body: 'แค่ลบออกจากแอปนี้ ถ้าต้องการหยุดการตัดเงินจริง ต้องยกเลิกที่ผู้ให้บริการด้วย',
        yes: 'ลบเลย',
        closes: 1,
        onYes: () => void deleteSubscription(item.id),
      }))

  return (
    <Sheet title={item ? 'แก้ไข Subscription' : 'เพิ่ม Subscription'} subtitle={<OnCard label="ผูกกับบัตร" card={card} />}>
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">เลือกเร็ว</span>
          <div className="flex flex-wrap gap-2">
            {POPULAR.map((p) => (
              <Chip key={p} active={name === p} colors={{ fg: '#5B21B6', bg: '#EDE9FE' }} onClick={() => setName(p)}>
                {p}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="ชื่อบริการ" placeholder="เช่น Netflix, Spotify, iCloud+" value={name} onValue={setName} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="ยอดต่อเดือน (บาท)" inputMode="decimal" placeholder="0" value={amountText} onValue={(v) => setAmount(moneyOnly(v))} />
          <Field label="ตัดเงินทุกวันที่" inputMode="numeric" placeholder="1–31" value={dayText} onValue={(v) => setDay(digitsOnly(v, 2))} />
        </div>
        <p className="text-xs leading-relaxed text-muted">ใช้เตือนและดูยอดรวมต่อเดือน ยังไม่บวกเข้ายอดบัตรเอง เมื่อถูกตัดเงินให้จดในแชท</p>
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อบริการ ยอดต่อเดือน และวันที่ตัดเงิน (1–31)</ErrorNote>}
        <FormButtons saveLabel={item ? 'บันทึกการแก้ไข' : 'เพิ่ม Subscription'} onDelete={remove} />
      </form>
    </Sheet>
  )
}
