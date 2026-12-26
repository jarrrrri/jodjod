import { History, X } from 'lucide-react'

export const SUGGEST_ID = 'chat-suggest'

/** JJ-11: usual names above the chat input. The input keeps focus, so every press skips the default. */
export function SuggestPopover({ items, typed, onPick, onDismiss }: { items: string[]; typed: string; onPick: (name: string) => void; onDismiss: (name: string) => void }) {
  const keep = (e: { preventDefault: () => void }) => e.preventDefault()
  const n = typed.trim().length
  return (
    <div className="absolute inset-x-0 bottom-full z-20 mb-2" onPointerDown={keep} onMouseDown={keep}>
      <div className="rounded-2xl border border-slate-200 bg-white py-1 shadow-lg">
        <div className="px-4 pt-1.5 pb-0.5 text-xs font-bold text-slate-500">จดบ่อย</div>
        <ul id={SUGGEST_ID} role="listbox" aria-label="รายการที่จดบ่อย">
          {items.map((name) => (
            <li key={name} role="option" aria-selected="false" onClick={() => onPick(name)} className="flex min-h-11 cursor-pointer items-center gap-2 pl-4 text-base">
              <History size={16} aria-hidden="true" className="shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1 truncate">
                <b>{name.slice(0, n)}</b>
                {name.slice(n)}
              </span>
              <button
                type="button"
                aria-label={`ไม่แนะนำ ${name} อีก`}
                onClick={(e) => {
                  e.stopPropagation()
                  onDismiss(name)
                }}
                className="grid size-11 shrink-0 place-items-center text-slate-400"
              >
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div aria-hidden="true" className="ml-6 size-3 -translate-y-1.5 rotate-45 border-r border-b border-slate-200 bg-white" />
    </div>
  )
}
