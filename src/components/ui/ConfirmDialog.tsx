import { CircleCheck, Trash2 } from 'lucide-react'
import { closeSheet, type Sheet } from '../../store/ui'

export function ConfirmDialog({ sheet }: { sheet: Extract<Sheet, { kind: 'confirm' }> }) {
  const danger = sheet.danger ?? true
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-6">
      <button aria-label="ยกเลิก" tabIndex={-1} className="absolute inset-0 size-full bg-slate-900/50" onClick={() => closeSheet()} />
      <div role="alertdialog" aria-modal="true" aria-label={sheet.title} className="relative flex w-full max-w-80 flex-col items-center gap-2.5 rounded-[20px] bg-white px-5 pt-5 pb-4 text-center">
        <span className={`grid size-12 place-items-center rounded-full ${danger ? 'bg-rose-50 text-rose-700' : 'bg-violet-50 text-violet-800'}`}>
          {danger ? <Trash2 size={22} /> : <CircleCheck size={22} />}
        </span>
        <h2 className="text-[17px] font-bold break-words">{sheet.title}</h2>
        <p className="text-[13px] leading-relaxed whitespace-pre-line text-slate-600">{sheet.body}</p>
        <div className="mt-2 grid w-full grid-cols-2 gap-2.5">
          <button autoFocus className="h-11 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700" onClick={() => closeSheet()}>
            ยกเลิก
          </button>
          <button
            className={`h-11 rounded-xl text-sm font-semibold text-white ${danger ? 'bg-rose-600' : 'bg-indigo-600'}`}
            onClick={() => {
              closeSheet(1 + (sheet.closes ?? 0))
              sheet.onYes()
            }}
          >
            {sheet.yes}
          </button>
        </div>
      </div>
    </div>
  )
}
