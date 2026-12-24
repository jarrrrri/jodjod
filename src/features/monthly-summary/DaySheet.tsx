import { ChevronRight, Plus } from 'lucide-react'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { Sheet } from '../../components/ui/Sheet'
import { cardLabel } from '../../lib/deletedLabel'
import { monthSummary } from '../../lib/calculators'
import { baht, longDate, timeOf } from '../../lib/format'
import { useData } from '../../store/data'
import { openSheet, useUi } from '../../store/ui'
import type { Transaction } from '../../types/database'

export function DaySheet({ date }: { date: Date }) {
  const transactions = useData((s) => s.transactions)
  const cards = useData((s) => s.cards)
  const deletedCards = useData((s) => s.deletedCards)
  const today = useUi((s) => s.today)
  const day = monthSummary(transactions, date.getFullYear(), date.getMonth(), today).days[date.getDate() - 1]
  const method = (t: Transaction) =>
    t.type === 'INCOME' ? 'เข้าบัญชี' : t.type === 'TRANSFER' ? 'ไม่นับเป็นรายจ่าย/รายรับ' : t.payment_method === 'CREDIT_CARD' ? cardLabel(t, cards, deletedCards) : 'โอน/เงินสด'
  // Money back from savings reads as money in, money put away as money out. A move between wallets is neither.
  const sign = (t: Transaction) =>
    t.type === 'INCOME' || (t.type === 'TRANSFER' && t.metadata.transfer === 'withdraw') ? '+' : t.type === 'TRANSFER' && t.metadata.transfer !== 'wallet' ? '−' : ''
  return (
    <Sheet
      title={longDate(date)}
      subtitle={`${day.transactions.length} รายการ · แตะรายการเพื่อแก้ไขหรือลบ`}
      action={
        <button onClick={() => openSheet({ kind: 'tx', date })} className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-indigo-50 px-3 text-[13px] font-semibold text-indigo-700">
          <Plus size={15} /> เพิ่ม
        </button>
      }
    >
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col rounded-[14px] bg-rose-50 px-3 py-2.5">
          <span className="text-xs text-rose-700">จ่ายวันนี้</span>
          <span className="text-lg font-bold text-rose-800">{baht(day.expense)}</span>
        </div>
        <div className="flex flex-col rounded-[14px] bg-emerald-50 px-3 py-2.5">
          <span className="text-xs text-emerald-700">รับวันนี้</span>
          <span className="text-lg font-bold text-emerald-800">{baht(day.income)}</span>
        </div>
      </div>
      <div className="flex flex-col">
        {day.transactions.map((t) => (
          <button key={t.id} onClick={() => openSheet({ kind: 'tx', tx: t, date: new Date(t.tx_date) })} className="flex items-center gap-3 border-b border-slate-100 py-2.5 text-left">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
              <span className="max-w-full text-[15px] font-semibold break-words">{t.item_title}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <CategoryBadge of={t} />
                <span className="text-[11px] text-muted">
                  {timeOf(new Date(t.tx_date))} · {method(t)}
                  {t.metadata.subscription_id && ' · บันทึกอัตโนมัติ'}
                  {t.is_edited && ' · แก้ไขแล้ว'}
                </span>
              </div>
            </div>
            <span className={`shrink-0 text-[15px] font-bold ${t.type === 'INCOME' ? 'text-emerald-700' : t.type === 'TRANSFER' ? 'text-teal-700' : ''}`}>
              {sign(t)}
              {baht(t.amount)}
            </span>
            <ChevronRight size={16} className="shrink-0 text-slate-400" />
          </button>
        ))}
        {day.transactions.length === 0 && <span className="py-5 text-center text-[13px] text-muted">ไม่มีรายการในวันนี้</span>}
      </div>
    </Sheet>
  )
}
