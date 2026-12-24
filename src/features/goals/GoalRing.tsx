/** A progress ring with the percent in the middle; shared by the debt (G3) and savings (JJ-86) goals. */
export function GoalRing({ percent, label, tone = 'indigo' }: { percent: number; label: string; tone?: 'indigo' | 'emerald' }) {
  const p = Math.min(100, Math.max(0, percent))
  const r = 52
  const length = 2 * Math.PI * r
  return (
    <div role="img" aria-label={`${label} ${p}%`} className="relative grid size-[132px] shrink-0 place-items-center">
      <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="12" className="stroke-indigo-300" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - p / 100)}
          className={tone === 'emerald' ? 'stroke-emerald-500' : 'stroke-indigo-600'}
        />
      </svg>
      <span className="relative flex flex-col items-center leading-tight">
        <span className="text-[11px] font-medium text-slate-500">{label}</span>
        <span className="text-[26px] font-bold text-slate-900">{p}%</span>
      </span>
    </div>
  )
}
