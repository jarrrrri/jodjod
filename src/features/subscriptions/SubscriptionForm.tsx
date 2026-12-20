import { useState, type FormEvent } from 'react'
import { Chip, digitsOnly, ErrorNote, Field, FormButtons, moneyOnly } from '../../components/ui/controls'
import { CardSwatch, Sheet } from '../../components/ui/Sheet'
import { toNumber } from '../../lib/format'
import { addSubscription, deleteSubscription, updateSubscription, useData } from '../../store/data'
import { closeSheet, openSheet } from '../../store/ui'

const POPULAR = ['Netflix', 'Spotify Premium', 'YouTube Premium', 'Disney+ Hotstar', 'iCloud+', 'Google One', 'ChatGPT Plus', 'Apple Music']

/** Adds a subscription paid with `cardId` (null is cash), or edits the one with `id`. */
export function SubscriptionForm({ cardId: initialCard, id }: { cardId: string | null; id?: string }) {
  const cards = useData((s) => s.cards)
  const item = useData((s) => s.subscriptions.find((x) => x.id === id))
  const [cardId, setCardId] = useState(initialCard)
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
    const row = { card_id: cardId, service_name: name.trim(), monthly_amount: amount, billing_day: day, is_active: true }
    closeSheet()
    void (item ? updateSubscription(item.id, row) : addSubscription(row))
  }

  const remove =
    item &&
    (() =>
      openSheet({
        kind: 'confirm',
        title: `ลบ ${item.service_name} ?`,
        body: 'แค่ลบออกจากแอปนี้ ถ้าต้องการหยุดการตัดเงินจริง ต้องยกเลิกที่ผู้ให้บริการด้วย',
        yes: 'ลบเลย',
        closes: 1,
        onYes: () => void deleteSubscription(item.id),
      }))

  return (
    <Sheet title={item ? 'แก้ไข Subscription' : 'เพิ่ม Subscription'} subtitle="รายจ่ายที่ตัดอัตโนมัติทุกเดือน">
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
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">จ่ายด้วย</span>
          <div className="flex flex-wrap gap-2">
            <Chip active={cardId === null} onClick={() => setCardId(null)}>
              <CardSwatch color="#10B981" /> โอน/เงินสด
            </Chip>
            {cards.map((c) => (
              <Chip key={c.id} active={cardId === c.id} onClick={() => setCardId(c.id)}>
                <CardSwatch color={c.card_color} /> {c.card_name}
              </Chip>
            ))}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-muted">ถึงวันตัดเงิน แอปจะบันทึกเป็นรายจ่ายและ{cardId ? 'บวกเข้ายอดบัตรที่เลือก' : 'หักจากเงินสดคงเหลือ'}ให้เอง ไม่ต้องจดในแชทซ้ำ{!item && ' ถ้าวันตัดของเดือนนี้ผ่านไปแล้ว จะเริ่มเดือนหน้า'}</p>
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อบริการ ยอดต่อเดือน และวันที่ตัดเงิน (1–31)</ErrorNote>}
        <FormButtons saveLabel={item ? 'บันทึกการแก้ไข' : 'เพิ่ม Subscription'} onDelete={remove} />
      </form>
    </Sheet>
  )
}
