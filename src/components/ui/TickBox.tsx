import { Check } from 'lucide-react'

/** Rose tick box of a row in select mode (JJ-100, JJ-171). Decorative: the row itself carries role="checkbox". */
export function TickBox({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`grid size-[22px] shrink-0 place-items-center rounded-md border-2 ${on ? 'border-rose-600 bg-rose-600 text-white' : 'border-slate-300 bg-white'}`}>
      {on && <Check size={14} strokeWidth={3} />}
    </span>
  )
}
