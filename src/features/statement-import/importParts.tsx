// Shared by the card and the bank account statement import.
import { Check, CircleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

/** While the file is read: `stages` in order, `stage` the one running. */
export function LoadStep({ stages, stage, name, onCancel }: { stages: string[]; stage: number; name: string; onCancel: () => void }) {
  const percent = Math.round(((stage + 1) / stages.length) * 100)
  return (
    <div role="status" aria-live="polite" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5.5 p-6">
      <div className="relative size-24">
        <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" className="-rotate-90">
          <circle cx="48" cy="48" r="40" fill="none" stroke="#E0E7FF" strokeWidth="8" />
          <circle cx="48" cy="48" r="40" fill="none" stroke="#4F46E5" strokeWidth="8" strokeLinecap="round" strokeDasharray="251.3" strokeDashoffset={251.3 * (1 - percent / 100)} className="transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none" />
        </svg>
        <span className="absolute inset-0 grid place-items-center text-xl font-bold text-indigo-900">{percent}%</span>
      </div>
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="text-[17px] font-bold">กำลังอ่าน Statement</span>
        <span className="text-[13px] break-all text-muted">{name}</span>
      </div>
      <ul className="flex w-full max-w-[300px] flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
        {stages.map((label, i) => {
          const done = i < stage
          const now = i === stage
          return (
            <li key={label} className={`flex items-center gap-2.5 text-sm ${now ? 'font-bold text-slate-900' : done ? 'text-slate-600' : 'text-slate-400'}`}>
              <span aria-hidden="true" className={`grid size-[22px] shrink-0 place-items-center rounded-full border-2 ${done ? 'border-emerald-500 bg-emerald-500 text-white' : now ? 'border-indigo-500' : 'border-slate-300'}`}>
                {done && <Check size={13} strokeWidth={3} />}
              </span>
              {label}
            </li>
          )
        })}
      </ul>
      <button onClick={onCancel} className="h-10 rounded-[10px] border border-slate-300 bg-white px-4 text-[13px] font-semibold text-slate-700">
        ยกเลิก
      </button>
    </div>
  )
}

export const Notice = ({ children }: { children: ReactNode }) => (
  <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-normal text-amber-900">
    <CircleAlert size={14} className="mt-px shrink-0" />
    <span>{children}</span>
  </div>
)
