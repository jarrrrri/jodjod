import { Check } from 'lucide-react'
import type { Milestone } from '../../lib/goals'

const label = (m: Milestone) => (m.kind === 'item' ? `ปิด ${m.name}` : m.percent >= 100 ? 'ปลดหนี้หมด' : `ปลดหนี้ ${m.percent}%`)

/** Milestones: passed ones get a green ✓ "ผ่านแล้ว", the next one "ใกล้แล้ว", the rest stay plain. Nothing is stored. */
export function Milestones({ list }: { list: Milestone[] }) {
  return (
    <section aria-label="หมุดหมาย" className="mx-4 mt-3 flex shrink-0 flex-col rounded-[20px] border border-slate-200 bg-white px-4 py-2">
      <h3 className="py-1.5 text-[15px] font-bold">หมุดหมาย</h3>
      {list.map((m) => (
        <div
          key={m.kind === 'item' ? `item-${m.id}` : `p-${m.percent}`}
          data-milestone={m.passed ? 'passed' : m.near ? 'near' : 'plain'}
          className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-0"
        >
          <span
            aria-hidden="true"
            className={`grid size-6 shrink-0 place-items-center rounded-full ${m.passed ? 'bg-emerald-600 text-white' : m.near ? 'border-2 border-indigo-400' : 'border-2 border-slate-200'}`}
          >
            {m.passed && <Check size={14} strokeWidth={3} />}
          </span>
          <span className={`min-w-0 flex-1 text-sm break-words ${m.passed || m.near ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{label(m)}</span>
          {m.passed && <span className="text-xs font-semibold text-emerald-700">ผ่านแล้ว</span>}
          {m.near && <span className="text-xs font-semibold text-indigo-700">ใกล้แล้ว</span>}
        </div>
      ))}
    </section>
  )
}
