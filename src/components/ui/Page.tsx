import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { closeSheet } from '../../store/ui'

/** A full-screen page opened on top of the tabs. */
export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="absolute inset-0 z-20 flex flex-col bg-page pt-[env(safe-area-inset-top)]">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white pr-3 pl-2">
        <button aria-label="ย้อนกลับ" onClick={() => closeSheet()} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <h1 className="flex-1 text-[17px] font-bold">{title}</h1>
        {action}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4 pb-[max(16px,env(safe-area-inset-bottom))]">{children}</div>
    </div>
  )
}
