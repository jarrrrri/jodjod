// JJ-05: swipe right to delete one message (1g); long press or "เลือก" to delete several (1h).
import { Check, Trash2 } from 'lucide-react'
import { useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import {
  confirmDelete, dragOffset, gestureOf, LONG_PRESS_MS, messageLabel, movedAway, restOffset, selectedOf, setOpen, startSelect, stopSelect,
  SWIPE_OPEN, tapAction, toggleSelected, useMessageSelect, type Message,
} from './messageSelect'

type DropLocal = (ids: string[]) => void

/** A tap within this long after a swipe or long press belongs to that gesture, not to the message. */
const SWALLOW_MS = 700

interface Gesture {
  start: { x: number; y: number } | null
  pointer: number
  kind: 'swipe' | 'scroll' | 'press' | null
  offset: number
  timer?: number
  swallowUntil: number
}

export function MessageRow({ message, dropLocal, children }: { message: Message; dropLocal: DropLocal; children: ReactNode }) {
  const { id } = message
  const selecting = useMessageSelect((s) => s.selecting)
  const checked = useMessageSelect((s) => s.selected.includes(id))
  const isOpen = useMessageSelect((s) => s.open === id)
  const [drag, setDrag] = useState<number | null>(null)
  const g = useRef<Gesture>({ start: null, pointer: -1, kind: null, offset: 0, swallowUntil: 0 })
  const offset = selecting ? 0 : (drag ?? (isOpen ? SWIPE_OPEN : 0))

  const stopTimer = () => {
    window.clearTimeout(g.current.timer)
    g.current.timer = undefined
  }

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const s = g.current
    stopTimer()
    Object.assign(s, { start: { x: e.clientX, y: e.clientY }, pointer: e.pointerId, kind: null, swallowUntil: 0 })
    if (selecting) return
    s.timer = window.setTimeout(() => {
      s.timer = undefined
      s.kind = 'press'
      s.swallowUntil = Date.now() + SWALLOW_MS
      setDrag(null)
      startSelect(id)
      navigator.vibrate?.(15)
    }, LONG_PRESS_MS)
  }

  function move(e: PointerEvent) {
    const s = g.current
    if (!s.start || e.pointerId !== s.pointer) return
    const dx = e.clientX - s.start.x
    const dy = e.clientY - s.start.y
    if (movedAway(dx, dy)) stopTimer()
    if (selecting || s.kind === 'press' || s.kind === 'scroll') return
    if (!s.kind) {
      s.kind = gestureOf(dx, dy)
      if (s.kind !== 'swipe') return
      e.currentTarget.setPointerCapture?.(e.pointerId)
      // Only one open at a time.
      if (useMessageSelect.getState().open !== id) setOpen(null)
    }
    s.offset = dragOffset(isOpen, dx)
    setDrag(s.offset)
  }

  function up() {
    const s = g.current
    stopTimer()
    // The click that follows a long press or swipe belongs to it, however long the press was held.
    if (s.kind === 'press') s.swallowUntil = Date.now() + SWALLOW_MS
    if (s.kind === 'swipe') {
      s.swallowUntil = Date.now() + SWALLOW_MS
      if (restOffset(s.offset)) setOpen(id)
      else if (useMessageSelect.getState().open === id) setOpen(null)
      setDrag(null)
    }
    s.start = null
  }

  function click(e: MouseEvent) {
    const action = tapAction({
      swallow: Date.now() < g.current.swallowUntil,
      selecting,
      anyOpen: useMessageSelect.getState().open !== null,
      onDeleteButton: !!(e.target as Element).closest?.('[data-swipe-delete]'),
    })
    g.current.swallowUntil = 0
    if (action === 'pass') return
    e.preventDefault()
    e.stopPropagation()
    if (action === 'toggle') toggleSelected(id)
    if (action === 'close') setOpen(null)
  }

  return (
    <div
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={click}
      onContextMenu={(e) => selecting || g.current.kind === 'press' || g.current.timer !== undefined ? e.preventDefault() : undefined}
      className={`relative flex items-start gap-2 overflow-x-clip [touch-action:pan-y] select-none [-webkit-touch-callout:none] ${selecting ? 'cursor-pointer' : ''}`}
    >
      {selecting && (
        <button
          type="button"
          aria-pressed={checked}
          aria-label={`เลือกข้อความ ${messageLabel(message)}`}
          className={`mt-2.5 grid size-6 shrink-0 place-items-center rounded-full border-2 ${checked ? 'border-[#4F46E5] bg-[#4F46E5] text-white' : 'border-slate-300 bg-white'}`}
        >
          {checked && <Check size={14} strokeWidth={3} />}
        </button>
      )}
      {offset > 0 && (
        <button
          type="button"
          data-swipe-delete
          aria-label="ลบข้อความนี้"
          onClick={() => confirmDelete([message], dropLocal)}
          style={{ opacity: Math.min(1, offset / SWIPE_OPEN) }}
          className="absolute top-1/2 left-0 grid size-14 -translate-y-1/2 place-items-center rounded-2xl border-[1.5px] border-[#E11D48] bg-white text-[#E11D48]"
        >
          <Trash2 size={22} />
        </button>
      )}
      <div
        inert={selecting}
        className="flex min-w-0 flex-1 flex-col"
        style={{ transform: offset ? `translateX(${offset}px)` : undefined, transition: drag === null ? 'transform 150ms ease-out' : 'none' }}
      >
        {children}
      </div>
    </div>
  )
}

/** The header in select mode: cancel, how many are picked, delete. */
export function SelectBar({ messages, dropLocal }: { messages: Message[]; dropLocal: DropLocal }) {
  const selected = useMessageSelect((s) => s.selected)
  const picked = selectedOf(messages, selected)
  return (
    <header className="flex min-h-[69px] shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-3.5">
      <button type="button" onClick={stopSelect} className="h-10 shrink-0 rounded-xl px-2.5 text-[15px] font-semibold text-indigo-700">
        ยกเลิก
      </button>
      <span role="status" className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold text-slate-700">
        {picked.length ? `เลือกแล้ว ${picked.length} ข้อความ` : 'แตะข้อความที่จะลบ'}
      </span>
      <button
        type="button"
        disabled={!picked.length}
        onClick={() => confirmDelete(picked, dropLocal)}
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-sm font-semibold text-white disabled:bg-slate-100 disabled:text-slate-400"
      >
        <Trash2 size={16} />
        ลบ
      </button>
    </header>
  )
}

/** Beside the chat heading: the way into select mode for keyboard and screen-reader users too. */
export function SelectButton() {
  return (
    <button type="button" aria-label="เลือกข้อความเพื่อลบ" onClick={() => startSelect()} className="h-8 shrink-0 rounded-full border border-slate-200 px-3 text-[13px] font-semibold text-slate-700">
      เลือก
    </button>
  )
}
