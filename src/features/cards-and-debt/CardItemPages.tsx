import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { ProgressBar } from '../../components/ui/controls'
import type { CardView } from '../../lib/calculators'
import { baht, dayMonth, shortDate } from '../../lib/format'
import { cycleLabel, monthlyCost, nextBilling, perCycle } from '../../lib/subscriptions'
import { closeSheet, openSheet, useUi } from '../../store/ui'
import { Empty, InstallmentChip } from './CardsTab'

/** JJ-145: the full page of one card's installments or recurring charges, shaped like CardLinkedPage. */
function ItemsPage({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="absolute inset-0 z-20 flex flex-col bg-page pt-[env(safe-area-inset-top)]">
      <header className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-white py-2 pr-3 pl-2">
        <button aria-label="กลับ" onClick={() => closeSheet()} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <div className="flex min-w-0 flex-col">
          <h1 className="text-[17px] font-bold break-words">{title}</h1>
          <span className="text-xs text-muted">{summary}</span>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-4 pt-3 pb-4">{children}</div>
    </div>
  )
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-violet-300 text-sm font-semibold text-violet-800">
      <Plus size={15} /> {label}
    </button>
  )
}

export function CardInstallmentsPage({ card }: { card: CardView }) {
  return (
    <ItemsPage title={`รายการผ่อนชำระ ${card.card_name}`} summary={`${card.installments.length} รายการ · ${baht(card.installmentMonthly)} / เดือน`}>
      {card.installments.map((i) => (
        <button key={i.id} onClick={() => openSheet({ kind: 'installment', id: i.id })} className="flex flex-col gap-2 rounded-[14px] border border-slate-100 bg-slate-50 p-3 text-left">
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-sm font-semibold break-words">{i.item_name}</span>
            <span className="text-[13px] font-semibold text-violet-800">{baht(i.monthly_amount)} / งวด</span>
            <ChevronRight size={16} className="shrink-0 text-slate-400" />
          </span>
          <ProgressBar percent={(i.paid / i.total_months) * 100} className="h-1.5 bg-slate-200 text-violet-600" />
          <span className="flex justify-between gap-2 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              งวดที่ {i.paid}/{i.total_months}
              <InstallmentChip item={i} />
            </span>
            {!i.closed && <span>เหลืออีก {baht(i.remaining)}</span>}
          </span>
        </button>
      ))}
      {card.installments.length === 0 && <Empty>ไม่มีรายการผ่อนชำระในบัตรนี้</Empty>}
      <AddButton label="เพิ่มรายการผ่อน" onClick={() => openSheet({ kind: 'installmentForm', cardId: card.id })} />
    </ItemsPage>
  )
}

export function CardSubscriptionsPage({ card }: { card: CardView }) {
  const today = useUi((s) => s.today)
  return (
    <ItemsPage title={`รายจ่ายประจำ ${card.card_name}`} summary={`${card.subscriptions.length} รายการ · เฉลี่ย ${baht(monthlyCost(card.subscriptions))} / เดือน`}>
      {card.subscriptions.map((s) => (
        <button
          key={s.id}
          aria-label={`แก้ไข ${s.service_name}`}
          onClick={() => openSheet({ kind: 'subscriptionForm', cardId: card.id, id: s.id })}
          className="flex items-center gap-3 rounded-[14px] border border-slate-100 bg-slate-50 px-3 py-2.5 text-left"
        >
          <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-[10px] bg-violet-100 font-bold text-violet-800 uppercase">
            {[...s.service_name][0]}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-semibold">{s.service_name}</span>
            <span className="text-xs text-muted">
              {s.cycle_months > 1 ? `${cycleLabel(s.cycle_months)} · ครั้งถัดไป ${shortDate(nextBilling(s, today))}` : `ตัดทุกวันที่ ${s.billing_day} · ครั้งถัดไป ${dayMonth(nextBilling(s, today))}`} ·{' '}
              {s.auto_record ? 'บันทึกอัตโนมัติ' : 'บันทึกเอง'}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end text-sm font-bold">
            {baht(s.monthly_amount)}
            {s.cycle_months > 1 && <span className="text-[11px] font-normal text-muted">{perCycle(s.cycle_months)}</span>}
          </span>
          <ChevronRight size={16} className="shrink-0 text-slate-400" />
        </button>
      ))}
      {card.subscriptions.length === 0 && <Empty>ยังไม่มีรายจ่ายประจำที่ผูกกับบัตรนี้</Empty>}
      <AddButton label="เพิ่มรายจ่ายประจำ" onClick={() => openSheet({ kind: 'subscriptionForm', cardId: card.id })} />
    </ItemsPage>
  )
}
