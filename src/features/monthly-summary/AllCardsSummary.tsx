import { ChevronLeft } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { allCardsSummary, type AllCardsSummary as Summary } from '../../lib/allCardsSummary'
import type { CycleView } from '../../lib/billingCycle'
import { baht, dayMonth, monthYear } from '../../lib/format'
import { useCycleViews, useData } from '../../store/data'
import { useUi } from '../../store/ui'

interface Props {
  year: number
  /** 0-based, like `Date#getMonth`. */
  month: number
  /** Back to the monthly summary of the same month. */
  onBack: () => void
}

/** "สรุปบัตรทุกใบ" (JJ-54), opened from the monthly summary. */
export function AllCardsSummary({ year, month, onBack }: Props) {
  const views = useCycleViews()
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const summary = useMemo(() => allCardsSummary(views, transactions, year, month, today), [views, transactions, year, month, today])
  return <AllCardsSummaryView summary={summary} title={monthYear(new Date(year, month, 1))} onBack={onBack} />
}

const approx = (exact: boolean, n: number) => `${exact ? '' : '~'}${baht(n)}`
const dateRange = (a: Date, b: Date) => (a.getTime() === b.getTime() ? dayMonth(a) : `${dayMonth(a)}–${dayMonth(b)}`)
function dueText(v: CycleView) {
  if (v.state === 'overdue') return `ครบกำหนดไปแล้ว ${-v.dueIn} วัน`
  if (v.state === 'paid') return null
  return v.dueIn === 0 ? 'วันนี้' : `อีก ${v.dueIn} วัน`
}

export function AllCardsSummaryView({ summary: s, title, onBack }: { summary: Summary; title: string; onBack: () => void }) {
  const share = (n: number) => (s.perCardTotal > 0 ? `${Math.round((n / s.perCardTotal) * 100)}%` : '0%')
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 pt-[18px] pb-6">
      <div className="flex shrink-0 items-center gap-1 px-1">
        <button aria-label="กลับไปสรุปรายเดือน" onClick={onBack} className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <div className="flex min-w-0 flex-col">
          <h1 className="text-[22px] font-bold">สรุปบัตรทุกใบ</h1>
          <span className="text-xs text-muted">{title}</span>
        </div>
      </div>

      {/* (ก) */}
      <section aria-label="บิลที่ยังต้องจ่าย" className="flex shrink-0 flex-col gap-1 rounded-[20px] border border-slate-200 bg-white p-4">
        {s.toPay.count === 0 ? (
          <span className="text-[15px] font-bold">ไม่มีบิลที่ยังต้องจ่าย</span>
        ) : (
          <>
            <span className="text-xs font-semibold text-muted">บิลที่ยังต้องจ่ายทั้งหมด</span>
            <span className="text-2xl font-bold">{baht(s.toPay.total)}</span>
            <span className="text-[13px] text-slate-600">
              {s.toPay.count} ใบ · ครบ {dateRange(s.toPay.firstDue!, s.toPay.lastDue!)}
            </span>
            {s.toPay.next && (
              <span className="text-[13px] font-semibold text-indigo-800">
                ครบถัดไป {dayMonth(s.toPay.next.date)} {baht(s.toPay.next.amount)}
              </span>
            )}
          </>
        )}
      </section>

      {/* (ข) */}
      <Card title="ยอดใช้แยกตามการตัดเงิน">
        <Line label="จ่ายสด/โอน" value={baht(s.split.cash)} />
        <Line label="รูดบัตรอยู่ในบิลแล้ว" value={baht(s.split.billed)} />
        <Line label="งวดผ่อนในบิล" value={baht(s.split.installments)} />
        {s.isCurrent && <Line label="ยังไม่ตัดรอบบิล" value={`~${baht(s.split.unbilled)}`} />}
        <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-bold">
          <span>ใช้ไป</span>
          <span>{baht(s.split.total)}</span>
        </div>
      </Card>

      {/* (ค) */}
      {s.isCurrent && s.bills.length > 0 && (
        <Card title="ต้องจ่ายวันไหน">
          {s.bills.map((v) => (
            <div key={v.card.id} data-paid={v.state === 'paid' || undefined} className={`flex items-center gap-3 border-t border-slate-100 py-2 first:border-t-0 ${v.state === 'paid' ? 'opacity-60' : ''}`}>
              <span className="w-14 shrink-0 text-[13px] font-bold">{dayMonth(v.dueDate)}</span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{v.card.card_name}</span>
                <span className="text-[11px] text-muted">
                  บิลตัดยอด {dayMonth(v.statementDate)}
                  {v.state === 'partial' && ` · จ่ายแล้ว ${baht(v.paid)}`}
                </span>
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <span className="text-sm font-bold">{v.state === 'paid' ? 'จ่ายครบแล้ว' : approx(v.exact, v.due)}</span>
                {dueText(v) && <span className={`text-[11px] ${v.state === 'overdue' ? 'text-slate-500' : 'text-muted'}`}>{dueText(v)}</span>}
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* (ง) */}
      {s.isCurrent && s.nextStatements.length > 0 && (
        <Card title="ตัดยอดรอบถัดไป">
          {s.nextStatements.map((v) => (
            <div key={v.card.id} className="flex items-center gap-3 border-t border-slate-100 py-2 first:border-t-0">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{v.card.card_name}</span>
                <span className="text-[11px] text-muted">
                  ตัดยอด {dayMonth(v.nextStatementDate)} · ครบกำหนด {dayMonth(v.nextDueDate)}
                </span>
              </div>
              <span className="shrink-0 text-sm font-bold">~{baht(v.cycleSpend)}</span>
            </div>
          ))}
        </Card>
      )}

      {/* (จ) */}
      {(s.perCard.length > 0 || s.deletedCards > 0) && (
        <Card title={s.isCurrent ? 'แต่ละใบใช้ไปเท่าไหร่เดือนนี้' : 'แต่ละใบใช้ไปเท่าไหร่เดือนนั้น'}>
          {s.perCard.map(({ view: v, spend }) => (
            <div key={v.card.id} className="flex flex-col gap-1 border-t border-slate-100 py-2 first:border-t-0">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold">{v.card.card_name}</span>
                <span className="shrink-0 text-sm font-bold">{baht(spend)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ width: share(spend), background: v.card.card_color }} />
              </div>
              <span className="text-[11px] text-muted">
                ตัดยอดวันที่ {v.card.statement_day} · ครบกำหนดวันที่ {v.card.due_day}
              </span>
              {s.isCurrent && (
                <>
                  <span className="text-[11px] text-slate-600">ยอดรูดรอบนี้ ~{baht(v.cycleSpend)}</span>
                  <span className="text-[11px] text-slate-600">
                    {v.due > 0
                      ? `ครบกำหนดชำระ ${dayMonth(v.dueDate)} · ต้องจ่าย ${approx(v.exact, v.due)}`
                      : v.state === 'noBill'
                        ? 'ยังไม่มีบิล'
                        : `บิลครบกำหนด ${dayMonth(v.dueDate)} · จ่ายครบแล้ว`}
                  </span>
                </>
              )}
            </div>
          ))}
          {s.deletedCards > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 py-2">
              <span className="truncate text-sm font-semibold text-slate-600">บัตรที่ลบแล้ว</span>
              <span className="shrink-0 text-sm font-bold">{baht(s.deletedCards)}</span>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-bold">
            <span>รวมทุกใบ</span>
            <span>{baht(s.perCardTotal)}</span>
          </div>
        </Card>
      )}
    </div>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex shrink-0 flex-col gap-1.5 rounded-[20px] border border-slate-200 bg-white p-4">
      <h2 className="mb-1 font-bold">{title}</h2>
      {children}
    </section>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-slate-700">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}
