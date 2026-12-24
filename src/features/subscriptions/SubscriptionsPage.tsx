import { CalendarClock, ChevronLeft, Plus, Repeat } from 'lucide-react'
import { useState } from 'react'
import { Switch } from '../../components/ui/controls'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { CardSwatch } from '../../components/ui/Sheet'
import { daysUntil } from '../../lib/calculators'
import { baht, shortDate } from '../../lib/format'
import { cycleLabel, defaultCategory, monthlyCost, nextBilling, perCycle, subscriptionWallet } from '../../lib/subscriptions'
import { walletColor } from '../../lib/wallets'
import { updateSubscription, useData } from '../../store/data'
import { closeSheet, openSheet, useUi } from '../../store/ui'

type Filter = 'all' | 'out' | 'in'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'out', label: 'รายจ่าย' },
  { id: 'in', label: 'รายรับ' },
]

/** Every recurring item: money in, and money out by card or by transfer or cash. */
export function SubscriptionsPage() {
  const subscriptions = useData((s) => s.subscriptions)
  const cards = useData((s) => s.cards)
  const accounts = useData((s) => s.accounts)
  const today = useUi((s) => s.today)
  const [filter, setFilter] = useState<Filter>('all')

  const active = subscriptions.filter((s) => s.is_active)
  const incomes = active.filter((s) => s.kind === 'in')
  const outgoing = active.filter((s) => s.kind === 'out')
  const net = monthlyCost(incomes) - monthlyCost(outgoing)
  const all = active
    .map((sub) => {
      const next = nextBilling(sub, today)
      const card = sub.kind === 'out' ? cards.find((c) => c.id === sub.card_id) : undefined
      // JJ-73: the wallet picked, or the default wallet when none was or it was deleted.
      const wallet = sub.kind === 'out' && sub.card_id ? undefined : subscriptionWallet(sub, accounts)
      return { sub, card, wallet, next, days: daysUntil(next, today) }
    })
    .sort((a, b) => a.days - b.days)
  const rows = all.filter((r) => filter === 'all' || r.sub.kind === filter)
  const soon = all.filter((r) => r.sub.cycle_months > 1 && r.days <= 60)

  return (
    <div role="dialog" aria-modal="true" aria-label="รายการประจำ" className="absolute inset-0 z-20 flex flex-col bg-page pt-[env(safe-area-inset-top)]">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white pr-3 pl-2">
        <button aria-label="ย้อนกลับ" onClick={() => closeSheet()} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <h1 className="flex-1 text-[17px] font-bold">รายการประจำ</h1>
        <button
          onClick={() => openSheet({ kind: 'subscriptionForm', cardId: null, type: filter === 'in' ? 'in' : 'out' })}
          className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-indigo-600 px-3.5 text-[13px] font-semibold text-white">
          <Plus size={15} /> เพิ่ม
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <section className="flex shrink-0 flex-col gap-3 rounded-[20px] border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex min-w-0 flex-col rounded-[14px] bg-emerald-50 px-3 py-2.5">
              <span className="text-xs font-semibold text-emerald-700">รายรับประจำ · {incomes.length}</span>
              <span className="text-[17px] font-bold break-words text-emerald-800">{baht(monthlyCost(incomes))}</span>
            </div>
            <div className="flex min-w-0 flex-col rounded-[14px] bg-rose-50 px-3 py-2.5">
              <span className="text-xs font-semibold text-rose-700">รายจ่ายประจำ · {outgoing.length}</span>
              <span className="text-[17px] font-bold break-words text-rose-800">{baht(monthlyCost(outgoing))}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2.5 border-t border-slate-100 pt-2.5">
            <span className="text-[13px] font-semibold text-slate-700">เหลือหลังหักรายการประจำ</span>
            <span className={`text-lg font-bold ${net < 0 ? 'text-rose-700' : ''}`}>
              {net < 0 && '−'}
              {baht(Math.abs(net))} / เดือน
            </span>
          </div>
          <span className="text-[11px] text-muted">
            ต่อเดือน เฉลี่ยรายการรอบยาวแล้ว · อัตโนมัติ {active.filter((s) => s.auto_record).length} จาก {active.length} รายการ
          </span>
        </section>

        {soon.length > 0 && (
          <section aria-label="รอบยาวที่จะตัดเร็ว ๆ นี้" className="flex shrink-0 flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900">
            <span className="flex items-center gap-1.5 font-bold text-amber-800">
              <CalendarClock size={16} /> รอบยาวที่จะตัดภายใน 60 วัน
            </span>
            {soon.map(({ sub, card, wallet, next, days }) => (
              <div key={sub.id} className="flex justify-between gap-2.5">
                <span className="min-w-0 flex-1 break-words">
                  {days === 0 ? 'วันนี้' : `อีก ${days} วัน`} {sub.service_name} {sub.kind === 'in' ? `จะเข้า${wallet?.name ?? 'บัญชี'}` : `จะตัดจาก${card ? `บัตร ${card.card_name}` : (wallet?.name ?? 'โอน/เงินสด')}`} ({shortDate(next)})
                </span>
                <span className="shrink-0 font-bold">{baht(sub.monthly_amount)}</span>
              </div>
            ))}
          </section>
        )}

        <div role="group" aria-label="กรองตามประเภท" className="grid shrink-0 grid-cols-3 gap-1 rounded-[14px] bg-slate-200/70 p-1">
          {FILTERS.map((f) => (
            <button key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`h-10 rounded-[10px] text-[13px] font-semibold ${filter === f.id ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
              {f.label}
            </button>
          ))}
        </div>

        {rows.length > 0 && (
          <div className="flex flex-col gap-1 px-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-semibold text-slate-700">เรียงตามวันที่ใกล้ที่สุด</span>
              <span className="shrink-0 text-[11px] text-muted">บันทึกอัตโนมัติ</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              <b className="text-slate-900">เปิด</b> = แอปบันทึกให้เองทุกครั้งที่ถึงรอบ · <b className="text-slate-900">ปิด</b> = ต้องพิมพ์บันทึกเองในแชท
            </p>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {rows.map(({ sub, card, wallet, next, days }) => {
            const income = sub.kind === 'in'
            const wcolor = wallet ? walletColor(wallet) : null
            const verb = income ? 'เข้า' : 'ตัด'
            return (
              <div key={sub.id} className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white pr-3">
                <button aria-label={`แก้ไข ${sub.service_name}`} onClick={() => openSheet({ kind: 'subscriptionForm', cardId: sub.card_id, id: sub.id })} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-1 pl-3 text-left">
                  <span aria-hidden="true" className={`grid size-[42px] shrink-0 place-items-center rounded-xl text-[17px] font-bold uppercase ${income ? 'bg-emerald-100 text-emerald-700' : 'bg-violet-100 text-violet-800'}`}>
                    {[...sub.service_name][0]}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                    <span className="max-w-full truncate text-[15px] font-semibold">{sub.service_name}</span>
                    <span className={`text-xs ${days <= 3 ? 'text-amber-700' : 'text-muted'}`}>
                      {sub.cycle_months > 1 ? `${cycleLabel(sub.cycle_months)} · ${verb} ${shortDate(next)}` : `${income ? 'เงินเข้า' : 'ตัด'}ทุกวันที่ ${sub.billing_day}`} · {days === 0 ? 'วันนี้' : `อีก ${days} วัน`}
                      {income && sub.weekend_shift && ' · เลี่ยงเสาร์-อาทิตย์'}
                    </span>
                    <span className={`text-xs font-semibold ${income ? 'text-emerald-700' : 'text-slate-700'}`}>
                      {income && '+'}
                      {baht(sub.monthly_amount)} {perCycle(sub.cycle_months)}
                      {sub.cycle_months > 1 && <span className="font-medium text-violet-700"> · ≈ {baht(monthlyCost([sub]))} / เดือน</span>}
                    </span>
                    <span className="flex max-w-full flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <CategoryBadge of={{ category: sub.category ?? defaultCategory(sub.kind), category_id: sub.category_id }} />
                      <span className={`flex max-w-full items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1.5 ${card ? 'bg-indigo-50 text-indigo-700' : wcolor ? '' : 'bg-emerald-50 text-emerald-700'}`} style={!card && wcolor ? { backgroundColor: wcolor.bg, color: wcolor.fg } : undefined}>
                        {card ? <CardSwatch color={card.card_color} className="h-2.5 w-3.5 rounded-[2px]" /> : <span className={`size-[7px] shrink-0 rounded-full ${wcolor ? '' : 'bg-emerald-500'}`} style={wcolor ? { backgroundColor: wcolor.fg } : undefined} />}
                        <span className="truncate">{card?.card_name ?? wallet?.name ?? (income ? 'เข้าบัญชี' : 'โอน/เงินสด')}</span>
                      </span>
                      <span className={`flex items-center gap-1 ${sub.auto_record ? 'text-indigo-700' : 'text-slate-500'}`}>
                        <Repeat size={11} /> {sub.auto_record ? 'บันทึกอัตโนมัติ' : 'บันทึกเอง'}
                      </span>
                    </span>
                  </span>
                </button>
                <Switch on={sub.auto_record} label={`บันทึก ${sub.service_name} อัตโนมัติ`} onClick={() => void updateSubscription(sub.id, { auto_record: !sub.auto_record })} />
              </div>
            )
          })}
          {rows.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-[13px] text-muted">ยังไม่มีรายการในกลุ่มนี้</div>}
        </div>
        <p className="px-1 text-[11px] leading-relaxed text-muted">
          รายจ่ายที่ผูกบัตรถูกรวมในยอดที่ต้องชำระของบัตรนั้นแล้ว รายรับประจำที่เปิดอัตโนมัติถูกนับในเงินสดคงเหลือของเดือนนั้น
        </p>
      </div>
    </div>
  )
}
