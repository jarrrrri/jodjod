import { Target } from 'lucide-react'
import { baht } from '../../lib/format'

/** G1: the debt now and the way into G2. With an active goal G3 (JJ-85) shows instead. */
export function DebtGoalStart({ total, itemCount, onSet }: { total: number; itemCount: number; onSet: () => void }) {
  return (
    <section aria-label="เป้าปลดหนี้" className="mx-4 mt-3 flex shrink-0 flex-col gap-3 rounded-[20px] border border-indigo-100 bg-indigo-50 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-700">
          <Target size={20} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-[17px] leading-snug font-bold break-words text-slate-900">
            หนี้ {itemCount} ก้อน · รวม {baht(total)}
          </h2>
          <span className="text-[13px] leading-relaxed text-slate-600">ตั้งเป้าว่าอยากปลดหนี้หมดเมื่อไร แอปจะบอกว่าต้องจ่ายเดือนละเท่าไร และฉลองให้ทุกครั้งที่ปิดหนี้ได้หนึ่งก้อน</span>
        </div>
      </div>
      <button onClick={onSet} className="flex h-11 items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white">
        ตั้งเป้าปลดหนี้
      </button>
    </section>
  )
}
