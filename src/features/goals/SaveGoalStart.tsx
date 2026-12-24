import { PiggyBank } from 'lucide-react'
import { SAVE_IDEAS } from '../../lib/goals'

/** S1: no debt and no savings goal. A chip fills S2's name; "ตั้งเอง" leaves it empty. */
export function SaveGoalStart({ onPick }: { onPick: (name: string) => void }) {
  return (
    <section aria-label="เป้าเก็บเงิน" className="mx-4 mt-3 flex shrink-0 flex-col gap-3 rounded-[20px] border border-emerald-100 bg-emerald-50 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
          <PiggyBank size={20} />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-[17px] leading-snug font-bold text-slate-900">ไม่มีหนี้คงค้างแล้ว เยี่ยมมาก!</h2>
          <span className="text-[13px] leading-relaxed text-slate-600">ต่อไปลองตั้งเป้าเก็บเงิน แอปจะบอกว่าต้องเก็บเดือนละเท่าไร และคอยดูว่าใกล้ถึงเป้าแค่ไหน</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="ไอเดียเป้าหมาย">
        {SAVE_IDEAS.map((idea) => (
          <button
            key={idea}
            onClick={() => onPick(idea === 'ตั้งเอง' ? '' : idea)}
            className="h-9 rounded-full border border-emerald-200 bg-white px-3.5 text-[13px] font-semibold text-emerald-800"
          >
            {idea}
          </button>
        ))}
      </div>
      <button onClick={() => onPick('')} className="flex h-11 items-center justify-center rounded-xl bg-emerald-600 text-sm font-semibold text-white">
        ตั้งเป้าเก็บเงิน
      </button>
    </section>
  )
}

/** With debt: the way into S2 under the debt goal. */
export function SaveGoalLink({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="mx-4 mt-2 flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-emerald-700">
      <PiggyBank size={16} aria-hidden /> หรือตั้งเป้าเก็บเงินควบคู่ไปด้วย
    </button>
  )
}
