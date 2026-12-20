import { CalendarClock, ChevronLeft, Plus, Repeat } from 'lucide-react'
import { useState } from 'react'
import { Switch } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import { daysUntil } from '../../lib/calculators'
import { baht, shortDate } from '../../lib/format'
import { cycleLabel, monthlyCost, nextBilling, perCycle, yearlyCost } from '../../lib/subscriptions'
import { updateSubscription, useData } from '../../store/data'
import { closeSheet, openSheet, useUi } from '../../store/ui'

type Filter = 'all' | 'card' | 'cash'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'card', label: 'บัตรเครดิต' },
  { id: 'cash', label: 'โอน/เงินสด' },
]

/** Every subscription, whether it is charged to a card or paid by transfer or cash. */
export function SubscriptionsPage() {
  const subscriptions = useData((s) => s.subscriptions)
  const cards = useData((s) => s.cards)
  const today = useUi((s) => s.today)
  const [filter, setFilter] = useState<Filter>('all')

  const active = subscriptions.filter((s) => s.is_active)
  const onCard = active.filter((s) => s.card_id !== null)
  const cash = active.filter((s) => s.card_id === null)
  const all = active
    .map((sub) => {
      const next = nextBilling(sub, today)
      return { sub, card: cards.find((c) => c.id === sub.card_id), next, days: daysUntil(next, today) }
    })
    .sort((a, b) => a.days - b.days)
  const rows = all.filter((r) => filter === 'all' || (r.sub.card_id === null) === (filter === 'cash'))
  const soon = all.filter((r) => r.sub.cycle_months > 1 && r.days <= 60)

  return (
    <div role="dialog" aria-modal="true" aria-label="Subscription ทั้งหมด" className="absolute inset-0 z-20 flex flex-col bg-page pt-[env(safe-area-inset-top)]">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white pr-3 pl-2">
        <button aria-label="ย้อนกลับ" onClick={() => closeSheet()} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <h1 className="flex-1 text-[17px] font-bold">Subscription ทั้งหมด</h1>
        <button onClick={() => openSheet({ kind: 'subscriptionForm', cardId: null })} className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-indigo-600 px-3.5 text-[13px] font-semibold text-white">
          <Plus size={15} /> เพิ่ม
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <section className="flex shrink-0 flex-col gap-3 rounded-[20px] border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-end justify-between gap-x-2.5">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted">เฉลี่ยต่อเดือน</span>
              <span className="text-[26px] leading-tight font-bold tracking-tight">{baht(monthlyCost(active))}</span>
              {active.some((s) => s.cycle_months > 1) && <span className="text-[11px] text-muted">รวมรายการรอบยาวแบบเฉลี่ยแล้ว</span>}
            </div>
            <div className="flex flex-col items-end gap-0.5 text-xs text-muted">
              <span>{active.length} รายการ</span>
              <span>ปีละ {baht(yearlyCost(active))}</span>
              <span>อัตโนมัติ {active.filter((s) => s.auto_record).length} รายการ</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex min-w-0 flex-col rounded-[14px] bg-indigo-50 px-3 py-2.5">
              <span className="text-xs font-semibold text-indigo-700">ผูกบัตร · {onCard.length} รายการ</span>
              <span className="text-[17px] font-bold break-words text-indigo-900">{baht(monthlyCost(onCard))}</span>
            </div>
            <div className="flex min-w-0 flex-col rounded-[14px] bg-emerald-50 px-3 py-2.5">
              <span className="text-xs font-semibold text-emerald-700">โอน/เงินสด · {cash.length} รายการ</span>
              <span className="text-[17px] font-bold break-words text-emerald-800">{baht(monthlyCost(cash))}</span>
            </div>
          </div>
        </section>

        {soon.length > 0 && (
          <section aria-label="รอบยาวที่จะตัดเร็ว ๆ นี้" className="flex shrink-0 flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900">
            <span className="flex items-center gap-1.5 font-bold text-amber-800">
              <CalendarClock size={16} /> รอบยาวที่จะตัดภายใน 60 วัน
            </span>
            {soon.map(({ sub, card, next, days }) => (
              <div key={sub.id} className="flex justify-between gap-2.5">
                <span className="min-w-0 flex-1 break-words">
                  {days === 0 ? 'วันนี้' : `อีก ${days} วัน`} {sub.service_name} จะตัดจาก{card ? `บัตร ${card.card_name}` : 'โอน/เงินสด'} ({shortDate(next)})
                </span>
                <span className="shrink-0 font-bold">{baht(sub.monthly_amount)}</span>
              </div>
            ))}
          </section>
        )}

        <div role="group" aria-label="กรองตามวิธีจ่าย" className="grid shrink-0 grid-cols-3 gap-1 rounded-[14px] bg-slate-200/70 p-1">
          {FILTERS.map((f) => (
            <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`h-10 rounded-[10px] text-[13px] font-semibold ${filter === f.id ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
              {f.label}
            </button>
          ))}
        </div>

        {rows.length > 0 && (
          <div className="flex flex-col gap-1 px-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-semibold text-slate-700">เรียงตามวันตัดเงินที่ใกล้ที่สุด</span>
              <span className="shrink-0 text-[11px] text-muted">บันทึกอัตโนมัติ</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              <b className="text-slate-900">เปิด</b> = แอปบันทึกรายจ่ายให้เองเมื่อถึงวันตัดเงิน · <b className="text-slate-900">ปิด</b> = ต้องพิมพ์บันทึกเองในแชท
            </p>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {rows.map(({ sub, card, next, days }) => (
            <div key={sub.id} className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white pr-3">
              <button aria-label={`แก้ไข ${sub.service_name}`} onClick={() => openSheet({ kind: 'subscriptionForm', cardId: sub.card_id, id: sub.id })} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-1 pl-3 text-left">
                <span aria-hidden="true" className="grid size-[42px] shrink-0 place-items-center rounded-xl bg-violet-100 text-[17px] font-bold text-violet-800 uppercase">
                  {[...sub.service_name][0]}
                </span>
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className="max-w-full truncate text-[15px] font-semibold">{sub.service_name}</span>
                  <span className={`text-xs ${days <= 3 ? 'text-amber-700' : 'text-muted'}`}>
                    {sub.cycle_months > 1 ? `${cycleLabel(sub.cycle_months)} · ตัด ${shortDate(next)}` : `ตัดทุกวันที่ ${sub.billing_day}`} · {days === 0 ? 'วันนี้' : `อีก ${days} วัน`}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    {baht(sub.monthly_amount)} {perCycle(sub.cycle_months)}
                    {sub.cycle_months > 1 && <span className="font-medium text-violet-700"> · ≈ {baht(monthlyCost([sub]))} / เดือน</span>}
                  </span>
                  <span className="flex max-w-full flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span className={`flex max-w-full items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1.5 ${card ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {card ? <CardSwatch color={card.card_color} className="h-2.5 w-3.5 rounded-[2px]" /> : <span className="size-[7px] shrink-0 rounded-full bg-emerald-500" />}
                      <span className="truncate">{card?.card_name ?? 'โอน/เงินสด'}</span>
                    </span>
                    <span className={`flex items-center gap-1 ${sub.auto_record ? 'text-indigo-700' : 'text-slate-500'}`}>
                      <Repeat size={11} /> {sub.auto_record ? 'บันทึกอัตโนมัติ' : 'บันทึกเอง'}
                    </span>
                  </span>
                </span>
              </button>
              <Switch on={sub.auto_record} label={`บันทึก ${sub.service_name} อัตโนมัติ`} onClick={() => void updateSubscription(sub.id, { auto_record: !sub.auto_record })} />
            </div>
          ))}
          {rows.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-[13px] text-muted">ยังไม่มี subscription ในกลุ่มนี้</div>}
        </div>
        <p className="px-1 text-[11px] leading-relaxed text-muted">
          รายการที่ผูกบัตรจะบวกเข้ายอดบัตรเมื่อบันทึกแล้ว ส่วนโอน/เงินสดจะหักจากเงินสดคงเหลือ
        </p>
      </div>
    </div>
  )
}
