import { PartyPopper } from 'lucide-react'
import { baht } from '../../lib/format'
import type { GoalCelebration } from '../../lib/goals'

/** G4 "เป้าปลดหนี้ · จุดหมายใหม่": under the reply to a payment that closed a debt or passed a % step (JJ-87). */
export function GoalChatCard({ card }: { card: GoalCelebration }) {
  return (
    <section
      aria-label="เป้าปลดหนี้ · จุดหมายใหม่"
      className="flex w-[292px] max-w-full flex-col gap-2 rounded-[18px] rounded-tl border border-indigo-100 bg-indigo-50 px-3.5 py-3"
    >
      <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
        <PartyPopper size={15} className="shrink-0" />
        เป้าปลดหนี้ · จุดหมายใหม่
      </span>
      {card.done && (
        <span className="flex flex-col gap-0.5">
          <span className="text-[17px] font-bold text-slate-900">ปลดหนี้หมดแล้ว!</span>
          <span className="text-[13px] leading-relaxed text-slate-600">ปิดครบทุกก้อนตามที่ตั้งใจไว้ เก่งมาก</span>
        </span>
      )}
      {card.closed.map((name) => (
        <span key={name} className="text-[15px] font-bold text-slate-900">
          ปิดหนี้ {name} ได้แล้ว
        </span>
      ))}
      {!card.done &&
        card.percents.map((p) => (
          <span key={p} className="text-[15px] font-bold text-slate-900">
            ถึงจุดหมาย {p}% แล้ว
          </span>
        ))}
      <span className="text-[13px] text-slate-700">
        ปิดได้แล้ว <b className="font-bold text-slate-900">{card.closedCount}</b> จาก {card.itemCount} ก้อน · ปลดไปแล้ว{' '}
        <b className="font-bold text-slate-900">{card.paidPercent}%</b>
      </span>
      {card.next && (
        <span className="rounded-[10px] bg-white px-2.5 py-1.5 text-xs text-slate-700">
          ก้อนต่อไป: <b className="font-semibold text-slate-900">{card.next.name}</b> เหลือ {baht(card.next.balance)}
        </span>
      )}
    </section>
  )
}
