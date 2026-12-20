import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { CardSwatch } from '../../components/ui/Sheet'
import { daysUntil, round2 } from '../../lib/calculators'
import { baht } from '../../lib/format'
import { nextBilling } from '../../lib/subscriptions'
import { useData } from '../../store/data'
import { closeSheet, openSheet, useUi } from '../../store/ui'
import type { Subscription } from '../../types/database'

type Filter = 'all' | 'card' | 'cash'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'card', label: 'บัตรเครดิต' },
  { id: 'cash', label: 'โอน/เงินสด' },
]

const total = (list: Subscription[]) => round2(list.reduce((sum, s) => sum + s.monthly_amount, 0))

/** Every subscription, whether it is charged to a card or paid by transfer or cash. */
export function SubscriptionsPage() {
  const subscriptions = useData((s) => s.subscriptions)
  const cards = useData((s) => s.cards)
  const today = useUi((s) => s.today)
  const [filter, setFilter] = useState<Filter>('all')

  const active = subscriptions.filter((s) => s.is_active)
  const onCard = active.filter((s) => s.card_id !== null)
  const cash = active.filter((s) => s.card_id === null)
  const rows = { all: active, card: onCard, cash }[filter]
    .map((sub) => ({ sub, card: cards.find((c) => c.id === sub.card_id), days: daysUntil(nextBilling(sub, today), today) }))
    .sort((a, b) => a.days - b.days)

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
              <span className="text-xs text-muted">รวมต่อเดือน</span>
              <span className="text-[26px] leading-tight font-bold tracking-tight">{baht(total(active))}</span>
            </div>
            <span className="text-xs text-muted">
              {active.length} รายการ · ปีละ {baht(round2(total(active) * 12))}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex min-w-0 flex-col rounded-[14px] bg-indigo-50 px-3 py-2.5">
              <span className="text-xs font-semibold text-indigo-700">ผูกบัตร · {onCard.length} รายการ</span>
              <span className="text-[17px] font-bold break-words text-indigo-900">{baht(total(onCard))}</span>
            </div>
            <div className="flex min-w-0 flex-col rounded-[14px] bg-emerald-50 px-3 py-2.5">
              <span className="text-xs font-semibold text-emerald-700">โอน/เงินสด · {cash.length} รายการ</span>
              <span className="text-[17px] font-bold break-words text-emerald-800">{baht(total(cash))}</span>
            </div>
          </div>
        </section>

        <div role="group" aria-label="กรองตามวิธีจ่าย" className="grid shrink-0 grid-cols-3 gap-1 rounded-[14px] bg-slate-200/70 p-1">
          {FILTERS.map((f) => (
            <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`h-10 rounded-[10px] text-[13px] font-semibold ${filter === f.id ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
              {f.label}
            </button>
          ))}
        </div>

        {rows.length > 0 && (
          <div className="flex items-baseline justify-between gap-2 px-1">
            <span className="text-[13px] font-semibold text-slate-700">เรียงตามวันตัดเงินที่ใกล้ที่สุด</span>
            <span className="shrink-0 text-[11px] text-muted">แตะเพื่อแก้ไข</span>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {rows.map(({ sub, card, days }) => (
            <button key={sub.id} aria-label={`แก้ไข ${sub.service_name}`} onClick={() => openSheet({ kind: 'subscriptionForm', cardId: sub.card_id, id: sub.id })} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left">
              <span aria-hidden="true" className="grid size-[42px] shrink-0 place-items-center rounded-xl bg-violet-100 text-[17px] font-bold text-violet-800 uppercase">
                {[...sub.service_name][0]}
              </span>
              <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                <span className="max-w-full truncate text-[15px] font-semibold">{sub.service_name}</span>
                <span className={`text-xs ${days <= 3 ? 'text-amber-700' : 'text-muted'}`}>{days === 0 ? 'ตัดเงินวันนี้' : `ตัดทุกวันที่ ${sub.billing_day} · อีก ${days} วัน`}</span>
                <span className={`flex max-w-full items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1.5 text-[11px] font-semibold ${card ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}`}>
                  {card ? <CardSwatch color={card.card_color} className="h-2.5 w-3.5 rounded-[2px]" /> : <span className="size-[7px] shrink-0 rounded-full bg-emerald-500" />}
                  <span className="truncate">{card?.card_name ?? 'โอน/เงินสด'}</span>
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <span className="text-[15px] font-bold">{baht(sub.monthly_amount)}</span>
                <span className="text-[11px] text-muted">/ เดือน</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-slate-400" />
            </button>
          ))}
          {rows.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-[13px] text-muted">ยังไม่มี subscription ในกลุ่มนี้</div>}
        </div>
        <p className="px-1 text-[11px] leading-relaxed text-muted">
          ถึงวันตัดเงิน แอปจะบันทึกเป็นรายจ่ายให้เอง รายการที่ผูกบัตรจะบวกเข้ายอดบัตรนั้น ส่วนโอน/เงินสดจะหักจากเงินสดคงเหลือ
        </p>
      </div>
    </div>
  )
}
