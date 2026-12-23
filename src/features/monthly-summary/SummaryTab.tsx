import { ChevronDown, ChevronRight, CreditCard } from 'lucide-react'
import { useMemo, useState } from 'react'
import { stillToPay } from '../../lib/billingCycle'
import { monthSummary, type DayTotal } from '../../lib/calculators'
import { categoryStyle } from '../../lib/categories'
import { baht, compact, longDate, monthYear, shortMonthYear } from '../../lib/format'
import { cardsButtonSubtitle, splitText, summaryTop, type SplitPart } from '../../lib/monthlySummary'
import { useCycleViews, useData, useIncomeToCome, useLoanViews } from '../../store/data'
import { openSheet, useUi } from '../../store/ui'
import { AccountButton } from '../auth/Account'
import { AllCardsSummary } from './AllCardsSummary'

const HEAT = ['bg-white', 'bg-amber-50', 'bg-amber-100', 'bg-amber-200', 'bg-amber-400']

/** Mounted fresh each time the tab opens, so it always starts at the current month. */
export function SummaryTab() {
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const [back, setBack] = useState(0) // months before the current one
  const [open, setOpen] = useState(false)
  const [allCards, setAllCards] = useState(false) // "สรุปบัตรทุกใบ" page (JJ-54) open
  const month = new Date(today.getFullYear(), today.getMonth() - back, 1)
  const year = month.getFullYear()
  const index = month.getMonth()
  const toCome = useIncomeToCome()
  const cycleViews = useCycleViews()
  const loans = useLoanViews()
  const top = useMemo(() => summaryTop(transactions, cycleViews, loans, year, index, today, toCome), [transactions, cycleViews, loans, year, index, today, toCome])
  const toPay = useMemo(() => stillToPay(cycleViews, loans), [cycleViews, loans])
  const s = top.summary

  // Back keeps `back`, so the summary shows the same month again.
  if (allCards) return <AllCardsSummary year={year} month={index} onBack={() => setAllCards(false)} />

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 pt-[18px] pb-6">
      <div className="relative flex shrink-0 items-center gap-2 px-1">
        <h1 className="flex-1 text-[22px] font-bold">สรุปรายเดือน</h1>
        <button aria-haspopup="listbox" aria-expanded={open} aria-label={`เลือกเดือน ตอนนี้ ${monthYear(month)}`} onClick={() => setOpen(!open)} className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold">
          {shortMonthYear(month)}
          <ChevronDown size={16} />
        </button>
        <AccountButton />
        {open && (
          <>
            <button aria-label="ปิดรายการเดือน" tabIndex={-1} className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <div role="listbox" aria-label="เลือกเดือน" className="absolute top-11 right-0 z-20 flex max-h-[360px] w-[230px] flex-col gap-0.5 overflow-y-auto rounded-[14px] border border-slate-200 bg-white p-1.5 shadow-xl">
              {Array.from({ length: 12 }, (_, i) => (
                <button
                  key={i}
                  role="option"
                  aria-selected={i === back}
                  onClick={() => {
                    setBack(i)
                    setOpen(false)
                  }}
                  className={`flex h-11 shrink-0 items-center justify-between rounded-[10px] px-3 text-sm ${i === back ? 'bg-indigo-50 font-bold text-indigo-800' : 'font-medium'}`}
                >
                  {monthYear(new Date(today.getFullYear(), today.getMonth() - i, 1))}
                  {i === 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">เดือนนี้</span>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <section aria-label="สรุปเดือนนี้" className="flex shrink-0 flex-col gap-2.5 rounded-[20px] border border-slate-200 bg-white p-3">
        <div className="grid grid-cols-3 gap-2">
          <Box label="เงินเข้า" value={baht(top.income)} note={top.toCome > 0 ? `รอเข้า ${baht(top.toCome)}` : undefined} className="bg-emerald-50 text-emerald-800" />
          <Box label="ใช้ไป" value={baht(top.spent)} className="bg-rose-50 text-rose-800" />
          <Box label={top.box3.label} value={baht(top.box3.value)} className="bg-indigo-50 text-indigo-800" />
        </div>
        {top.showCards && <SplitBar parts={top.parts} />}
        {top.showCards && (
          <button onClick={() => setAllCards(true)} className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2 text-left">
            <CreditCard size={16} className="shrink-0 text-indigo-700" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-[13px] font-semibold">สรุปบัตรทุกใบ</span>
              <span className="text-[11px] text-muted">{cardsButtonSubtitle(toPay.cards, today)}</span>
            </div>
            <ChevronRight size={16} className="shrink-0 text-slate-400" />
          </button>
        )}
      </section>

      <section className="flex shrink-0 flex-col gap-2.5 rounded-[20px] border border-slate-200 bg-white p-3.5">
        <div className="flex items-baseline justify-between px-0.5">
          <h2 className="font-bold">ใช้จ่ายรายวัน</h2>
          <span className="text-[11px] text-muted">แตะวันที่เพื่อดูรายการ</span>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'].map((d, i) => (
            <span key={d} aria-hidden="true" className={`text-center text-[11px] font-semibold ${i === 0 ? 'text-rose-700' : 'text-muted'}`}>
              {d}
            </span>
          ))}
          {Array.from({ length: month.getDay() }, (_, i) => (
            <span key={`blank${i}`} />
          ))}
          {s.days.map((d) => (
            <DayCell key={d.day} day={d} date={new Date(year, index, d.day)} />
          ))}
        </div>
        <div className="flex items-center justify-between text-[11px] text-muted">
          <span className="flex items-center gap-1">
            น้อย
            {HEAT.slice(1).map((c) => (
              <span key={c} className={`size-3.5 rounded ${c}`} />
            ))}
            มาก
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            มีรายรับ
          </span>
        </div>
      </section>

      <section className="flex shrink-0 flex-col gap-3.5 rounded-[20px] border border-slate-200 bg-white p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">ใช้จ่ายตามหมวด</h2>
          <button onClick={() => openSheet({ kind: 'categories' })} className="-my-1.5 flex h-8 items-center gap-0.5 pl-2 text-xs font-bold text-indigo-700">
            จัดการหมวด <ChevronRight size={15} />
          </button>
        </div>
        {s.categories.length === 0 ? <p className="py-4 text-center text-[13px] text-muted">ยังไม่มีรายจ่ายในเดือนนี้</p> : <CategoryPie categories={s.categories} total={s.expense} />}
      </section>
    </div>
  )
}

function Box({ label, value, note, className }: { label: string; value: string; note?: string; className: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 rounded-[14px] px-2.5 py-2 ${className}`}>
      <span className="text-[11px] font-semibold">{label}</span>
      <span className="text-base leading-tight font-bold break-words">{value}</span>
      {note && <span className="text-[10px]">{note}</span>}
    </div>
  )
}

const SPLIT_COLOR: Record<SplitPart['key'], string> = { cash: 'bg-amber-400', card: 'bg-indigo-500', unbilled: 'bg-indigo-200' }

/** How ใช้ไป left: cash/transfer, card (billed + installments), not billed yet (current month). */
function SplitBar({ parts }: { parts: SplitPart[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div role="img" aria-label={`ใช้ไปแยกตามการตัดเงิน ${splitText(parts)}`} className="flex h-2 overflow-hidden rounded-full bg-slate-100">
        {parts.map((p) => p.percent > 0 && <span key={p.key} className={SPLIT_COLOR[p.key]} style={{ width: `${p.percent}%` }} />)}
      </div>
      <div aria-hidden="true" className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-700">
        {parts.map((p) => (
          <span key={p.key} className="flex items-center gap-1">
            <span className={`size-2 rounded-full ${SPLIT_COLOR[p.key]}`} />
            {p.label} <span className="font-semibold">{`${p.approx ? '~' : ''}${baht(p.value)}`}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

function DayCell({ day, date }: { day: DayTotal; date: Date }) {
  const text = day.heat >= 3 ? 'text-amber-900' : date.getDay() === 0 ? 'text-rose-700' : 'text-slate-700'
  return (
    <button
      disabled={day.isFuture}
      aria-label={`${longDate(date)} ${day.isFuture ? 'ยังไม่ถึง' : `ใช้จ่าย ${baht(day.expense)}${day.income ? ` รายรับ ${baht(day.income)}` : ''}`}`}
      onClick={() => openSheet({ kind: 'day', date })}
      className={`relative flex h-[50px] min-w-0 flex-col items-center justify-between rounded-[10px] border px-0.5 py-1 ${
        day.isFuture ? 'border-transparent bg-slate-50 text-slate-400' : `${HEAT[day.heat]} ${text} ${day.heat ? 'border-transparent' : 'border-slate-100'}`
      } ${day.isToday ? 'outline-2 -outline-offset-2 outline-indigo-600' : ''}`}
    >
      <span className={`text-[13px] ${day.isToday ? 'font-bold' : 'font-medium'}`}>{day.day}</span>
      {!day.isFuture && <span className="text-[10px] font-semibold">{day.expense ? compact(day.expense) : '–'}</span>}
      {day.income > 0 && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-emerald-500" />}
    </button>
  )
}

function CategoryPie({ categories, total }: { categories: ReturnType<typeof monthSummary>['categories']; total: number }) {
  const custom = useData((s) => s.categories)
  const style = (c: (typeof categories)[number]) => categoryStyle(c, custom)
  const upTo = (n: number) => categories.slice(0, n).reduce((sum, c) => sum + c.percent, 0)
  const stops = categories.map((c, i) => `${style(c).pie} ${upTo(i)}% ${upTo(i + 1)}%`)
  const label = (c: (typeof categories)[number]) => style(c).label
  return (
    <>
      <div className="flex items-center gap-4">
        <div
          role="img"
          aria-label={`สัดส่วนรายจ่าย ${categories.map((c) => `${label(c)} ${c.percent.toFixed(1)}%`).join(', ')}`}
          className="grid size-[140px] shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(${stops.join(', ')})` }}
        >
          <div className="flex size-[84px] flex-col items-center justify-center rounded-full bg-white">
            <span className="text-[10px] text-muted">รวม</span>
            <span className={`font-bold ${total >= 100000 ? 'text-[11px]' : 'text-sm'}`}>{baht(total)}</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2 text-xs">
          {categories.map((c) => (
            <div key={c.key} className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: style(c).pie }} />
              <span className="min-w-0 flex-1 truncate text-slate-700">{label(c)}</span>
              <span className="font-bold">{c.percent.toFixed(1)}%</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col">
        {categories.map((c) => (
          <div key={c.key} className="flex items-center gap-2.5 border-t border-slate-100 py-2">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: style(c).pie }} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold">{label(c)}</span>
              <span className="text-[11px] text-muted">
                {c.count} รายการ · {c.percent.toFixed(1)}% ของรายจ่าย
              </span>
            </div>
            <span className="shrink-0 text-sm font-bold">{baht(c.amount)}</span>
          </div>
        ))}
      </div>
    </>
  )
}
