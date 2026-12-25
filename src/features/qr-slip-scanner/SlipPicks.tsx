import { ChevronDown, Plus } from 'lucide-react'
import { useId, useRef, useState, type CSSProperties } from 'react'
import { Chip } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import { categoryStyle, customRef } from '../../lib/categories'
import { walletColor } from '../../lib/wallets'
import { useData } from '../../store/data'
import { openSheet } from '../../store/ui'
import { targetWallet } from '../chat-logger/payFrom'
import { walletChoices } from '../chat-logger/payMethod'
import type { Slip } from './readSlip'
import { sameCategory, slipCategoryChoices, slipTarget, type SlipData, type SlipPicked } from './slipCaption'

interface SlipChoice {
  id: string
  label: string
  active: boolean
  dot?: string
  colors?: { fg: string; bg: string }
  onPick: () => void
}

/** The category and "จ่ายด้วย" of one slip, each changed by tapping it. `onPick` gets only what changed. */
export function SlipPicks({ slip, title, picked, data, onPick }: { slip: Slip; title: string; picked: SlipPicked; data: SlipData; onPick: (change: SlipPicked) => void }) {
  const { custom, cards, accounts } = data
  const { category, pay } = slipTarget(slip, title, picked, data)
  const style = categoryStyle(category, custom)
  const walletId = pay.to.cardId ? undefined : targetWallet(accounts, pay.to)?.id
  const categories: SlipChoice[] = slipCategoryChoices(custom).map((c) => {
    const { label, fg, bg } = categoryStyle(c, custom)
    return { id: c.category_id ?? c.category, label, colors: { fg, bg }, active: sameCategory(c, category), onPick: () => onPick({ category: c }) }
  })
  const payChoices: SlipChoice[] = [
    ...walletChoices(accounts).map((w) => ({ id: w.id, label: w.name, dot: walletColor(w).fg, active: walletId === w.id, onPick: () => onPick({ pay: { walletId: w.id } }) })),
    ...cards.map((c) => ({ id: c.id, label: c.card_name, dot: c.card_color, active: pay.to.cardId === c.id, onPick: () => onPick({ pay: { cardId: c.id } }) })),
  ]
  function newCategory() {
    openSheet({
      kind: 'categoryForm',
      type: 'out',
      onCreated: (id) => {
        const made = useData.getState().categories.find((c) => c.id === id)
        if (made) onPick({ category: customRef(made) })
      },
    })
  }
  return (
    <div className="flex flex-col gap-1 text-[13px]">
      <PickRow
        label={picked.category && sameCategory(picked.category, category) ? 'หมวด' : 'หมวดที่ตรวจพบ'}
        value={style.label}
        style={{ color: style.fg, background: style.bg }}
        choices={categories}
        onNew={newCategory}
      />
      <PickRow label="จ่ายด้วย" value={pay.label} dot={pay.color} choices={payChoices} />
    </div>
  )
}

/** A row with what is picked now. Tapping it shows the choices below; picking one closes them again. */
function PickRow({ label, value, dot, style, choices, onNew }: { label: string; value: string; dot?: string; style?: CSSProperties; choices: SlipChoice[]; onNew?: () => void }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  // The focused choice goes away with the list, so focus goes back to the row.
  function close() {
    setOpen(false)
    button.current?.focus({ preventScroll: true })
  }
  return (
    <div className="flex flex-col gap-2">
      <button ref={button} type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left">
        <span className="shrink-0 text-muted">{label}</span>
        <span className={`flex min-w-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold ${style ? '' : 'bg-slate-100 text-slate-700'}`} style={style}>
          {dot && <CardSwatch color={dot} className="size-2 rounded-full" />}
          <span className="truncate">{value}</span>
          <ChevronDown size={14} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div id={id} role="group" aria-label={`เลือก${label === 'จ่ายด้วย' ? 'บัญชีหรือบัตรที่จ่าย' : 'หมวด'}`} className="flex flex-wrap gap-2 pb-2">
          {choices.map((c) => (
            <Chip
              key={c.id}
              active={c.active}
              colors={c.colors}
              onClick={() => {
                c.onPick()
                close()
              }}
            >
              {c.dot && <CardSwatch color={c.dot} className="size-2 rounded-full" />}
              <span className="min-w-0 truncate">{c.label}</span>
            </Chip>
          ))}
          {onNew && (
            <button
              type="button"
              onClick={() => {
                close()
                onNew()
              }}
              className="flex h-[38px] items-center gap-1 rounded-full border-[1.5px] border-dashed border-slate-400 px-3 text-[13px] font-semibold text-slate-700"
            >
              <Plus size={14} /> หมวดใหม่
            </button>
          )}
        </div>
      )}
    </div>
  )
}
