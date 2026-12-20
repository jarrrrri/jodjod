import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Chip, digitsOnly, ErrorNote, Field, FormButtons, moneyOnly, Switch } from '../../components/ui/controls'
import { CardSwatch, Sheet } from '../../components/ui/Sheet'
import { baht, dateInput, monthShort, toNumber } from '../../lib/format'
import { cycleLabel, earliestMonth, monthFromIndex, monthIndex, nextBilling } from '../../lib/subscriptions'
import { addSubscription, deleteSubscription, updateSubscription, useData } from '../../store/data'
import { closeSheet, openSheet, useUi } from '../../store/ui'

const POPULAR = ['Netflix', 'Spotify Premium', 'YouTube Premium', 'Disney+ Hotstar', 'iCloud+', 'Google One', 'ChatGPT Plus', 'Apple Music']
const CYCLES = [[1, 'รายเดือน'], [3, '3 เดือน'], [6, '6 เดือน'], [12, 'รายปี']] as const
const VIOLET = { fg: '#5B21B6', bg: '#EDE9FE' }

/** Adds a subscription paid with `cardId` (null is cash), or edits the one with `id`. */
export function SubscriptionForm({ cardId: initialCard, id }: { cardId: string | null; id?: string }) {
  const cards = useData((s) => s.cards)
  const today = useUi((s) => s.today)
  const item = useData((s) => s.subscriptions.find((x) => x.id === id))
  const [cardId, setCardId] = useState(initialCard)
  const [name, setName] = useState(item?.service_name ?? '')
  const [amountText, setAmount] = useState(item ? String(item.monthly_amount) : '')
  const [dayText, setDay] = useState(item ? String(item.billing_day) : '')
  const preset = CYCLES.some(([months]) => months === (item?.cycle_months ?? 1))
  const [custom, setCustom] = useState(!preset)
  const [cycleText, setCycle] = useState(String(item?.cycle_months ?? 1))
  const [pickedMonth, setMonth] = useState(item && item.cycle_months > 1 ? monthIndex(nextBilling(item, today)) : 0)
  const [auto, setAuto] = useState(item?.auto_record ?? true)
  const [tried, setTried] = useState(false)
  const amount = toNumber(amountText)
  const day = Number(dayText)
  const cycle = Number(cycleText)
  const cycleOk = cycle >= 1 && cycle <= 36
  const isLong = cycleOk && cycle > 1
  const firstMonth = earliestMonth(day, today, item)
  const month = Math.max(pickedMonth, firstMonth)
  const valid = name.trim() !== '' && amount > 0 && day >= 1 && day <= 31 && cycleOk

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const row = { card_id: cardId, service_name: name.trim(), monthly_amount: amount, billing_day: day, cycle_months: cycle, anchor_month: isLong ? dateInput(monthFromIndex(month)) : null, auto_record: auto, is_active: true }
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
    <Sheet title={item ? 'แก้ไข Subscription' : 'เพิ่ม Subscription'} subtitle="รายจ่ายที่ตัดเงินเป็นรอบ">
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">เลือกเร็ว</span>
          <div className="flex flex-wrap gap-2">
            {POPULAR.map((p) => (
              <Chip key={p} active={name === p} colors={VIOLET} onClick={() => setName(p)}>
                {p}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="ชื่อบริการ" placeholder="เช่น Netflix, Spotify, iCloud+" value={name} onValue={setName} />
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">รอบการจ่าย</span>
          <div role="group" aria-label="รอบการจ่าย" className="flex flex-wrap gap-2">
            {CYCLES.map(([months, label]) => (
              <Chip
                key={months}
                active={!custom && cycle === months}
                colors={VIOLET}
                onClick={() => {
                  setCustom(false)
                  setCycle(String(months))
                }}
              >
                {label}
              </Chip>
            ))}
            <Chip
              active={custom}
              colors={VIOLET}
              onClick={() => {
                setCustom(true)
                if (!custom) setCycle('')
              }}
            >
              กำหนดเอง
            </Chip>
          </div>
          {custom && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              ทุก
              <input autoFocus={!item} aria-label="จำนวนเดือนต่อรอบ" inputMode="numeric" autoComplete="off" placeholder="2" value={cycleText} onChange={(e) => setCycle(digitsOnly(e.target.value, 2))} className="h-11 w-[72px] rounded-[10px] border-[1.5px] border-indigo-500 text-center text-base font-semibold placeholder:text-slate-400" />
              เดือน (1–36)
            </label>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={cycle === 1 ? 'ยอดต่อเดือน (บาท)' : cycle === 12 ? 'ยอดต่อปี (บาท)' : 'ยอดต่อรอบ (บาท)'} inputMode="decimal" placeholder="0" value={amountText} onValue={(v) => setAmount(moneyOnly(v))} />
          <Field label={cycle === 1 ? 'ตัดเงินทุกวันที่' : 'ตัดเงินวันที่'} inputMode="numeric" placeholder="1–31" value={dayText} onValue={(v) => setDay(digitsOnly(v, 2))} />
          {isLong && amount > 0 && <span className="col-span-2 -mt-1.5 text-xs text-violet-800">≈ {baht(Math.round(amount / cycle))} / เดือน</span>}
        </div>
        {isLong && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-slate-700">เดือนที่ตัดครั้งถัดไป</span>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="เดือนก่อนหน้า" disabled={month <= firstMonth} onClick={() => setMonth(month - 1)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-300 text-slate-700 disabled:text-slate-300">
                <ChevronLeft size={18} />
              </button>
              <span aria-live="polite" className="grid h-11 flex-1 place-items-center rounded-xl bg-violet-50 text-[15px] font-bold text-violet-950">
                {monthShort(monthFromIndex(month))}
              </span>
              <button type="button" aria-label="เดือนถัดไป" onClick={() => setMonth(month + 1)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-300 text-slate-700">
                <ChevronRight size={18} />
              </button>
            </div>
            <span className="text-xs text-muted">
              จากนั้นตัด{cycleLabel(cycle)} · {[0, 1, 2].map((k) => monthShort(monthFromIndex(month + k * cycle))).join(', ')}…
            </span>
          </div>
        )}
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
        <div className={`flex items-center gap-3 rounded-[14px] border px-3.5 py-3 ${auto ? 'border-indigo-200 bg-indigo-50' : 'border-slate-200 bg-slate-50'}`}>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold">บันทึกอัตโนมัติ</span>
            <span className="text-xs leading-relaxed text-slate-600">
              {auto
                ? `ถึงวันตัดเงิน แอปจะบันทึกเป็นรายจ่ายและ${cardId ? 'บวกเข้ายอดบัตรที่เลือก' : 'หักจากเงินสดคงเหลือ'}ให้เอง${!item && cycle === 1 ? ' ถ้าวันตัดของเดือนนี้ผ่านไปแล้ว จะเริ่มเดือนหน้า' : ''}`
                : 'แอปจะไม่บันทึกให้ ต้องพิมพ์ในแชทเองเมื่อจ่ายแล้ว'}
            </span>
          </div>
          <Switch on={auto} label="บันทึกอัตโนมัติ" onClick={() => setAuto(!auto)} />
        </div>
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อบริการ ยอดเงิน วันที่ตัดเงิน (1–31) และรอบการจ่าย (1–36 เดือน)</ErrorNote>}
        <FormButtons saveLabel={item ? 'บันทึกการแก้ไข' : 'เพิ่ม Subscription'} onDelete={remove} />
      </form>
    </Sheet>
  )
}
