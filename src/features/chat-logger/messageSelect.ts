// JJ-05: deleting chat messages by swiping one (1g) or selecting several (1h).
import { create } from 'zustand'
import { deleteTransactions, useData } from '../../store/data'
import { openSheet, showToast } from '../../store/ui'
import type { Transaction } from '../../types/database'

/** One chat message: the rows typed in it. `items` is empty for a message with no amount (never saved). */
export interface Message {
  id: string
  items: Transaction[]
  /** What was typed, if shown. */
  text?: string | null
}

/** How a screen reader names a message: what was typed, else its items. */
export const messageLabel = (m: Message) => m.text ?? (m.items.map((t) => t.item_title).join(', ') || 'ข้อความ')

// Swipe ---------------------------------------------------------------------

/** How far a swipe may pull a message, where it rests open, and how far it must go to stay open. */
export const SWIPE_MAX = 96
export const SWIPE_OPEN = 72
export const SWIPE_KEEP = 40
/** Movement under this many px is still a tap or a long press. */
export const SLOP = 10
export const LONG_PRESS_MS = 520

/** What a finger moving by (dx, dy) means: a swipe, a scroll, or not yet known. */
export function gestureOf(dx: number, dy: number): 'swipe' | 'scroll' | null {
  if (Math.abs(dx) > SLOP && Math.abs(dx) > Math.abs(dy)) return 'swipe'
  if (Math.abs(dy) > SLOP) return 'scroll'
  return null
}

/** Where the message sits while dragged `dx` from where it started (open or closed). */
export const dragOffset = (open: boolean, dx: number) => Math.min(SWIPE_MAX, Math.max(0, (open ? SWIPE_OPEN : 0) + dx))

/** Where it rests once the finger lifts. */
export const restOffset = (offset: number) => (offset > SWIPE_KEEP ? SWIPE_OPEN : 0)

/**
 * What a tap on a message does: swallowed right after a swipe or long press, toggles it in select
 * mode, closes the message swiped open (unless the tap is on its delete button), else goes through
 * to the row (opens the edit sheet as before).
 */
export function tapAction(t: { swallow: boolean; selecting: boolean; anyOpen: boolean; onDeleteButton: boolean }): 'swallow' | 'toggle' | 'close' | 'pass' {
  if (t.swallow) return 'swallow'
  if (t.selecting) return 'toggle'
  if (t.anyOpen && !t.onDeleteButton) return 'close'
  return 'pass'
}

/** Moved too far for a long press. */
export const movedAway = (dx: number, dy: number) => Math.abs(dx) > SLOP || Math.abs(dy) > SLOP

// Select mode ---------------------------------------------------------------

interface SelectState {
  selecting: boolean
  selected: string[]
  /** The message swiped open, if any; only one at a time. */
  open: string | null
}

export const useMessageSelect = create<SelectState>(() => ({ selecting: false, selected: [], open: null }))

export const startSelect = (id?: string) => useMessageSelect.setState({ selecting: true, selected: id ? [id] : [], open: null })
export const stopSelect = () => useMessageSelect.setState({ selecting: false, selected: [], open: null })
export const toggleSelected = (id: string) =>
  useMessageSelect.setState(({ selected }) => ({ selected: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id] }))
export const setOpen = (open: string | null) => useMessageSelect.setState({ open })

/** The selected messages still on screen, in feed order. */
export const selectedOf = <M extends Message>(messages: M[], selected: string[]) => messages.filter((m) => selected.includes(m.id))

// Delete --------------------------------------------------------------------

export function deleteBody(messages: Message[]) {
  const rows = messages.reduce((n, m) => n + m.items.length, 0)
  if (!rows) return 'ข้อความนี้ยังไม่มีรายการที่บันทึกไว้ จะหายไปจากแชทเท่านั้น'
  return `${rows} รายการในข้อความจะถูกลบ ยอดสรุปรายเดือน ยอดบัตร ยอดกระเป๋าเงิน และเงินต้นคงเหลือของสินเชื่อจะคำนวณใหม่ ลบแล้วกู้คืนไม่ได้`
}

/**
 * Asks first, then deletes every row of the messages in one change, so all go or none (JJ-100).
 * `dropLocal`: takes messages with no amount, which were never saved, off the screen.
 */
export function confirmDelete(messages: Message[], dropLocal: (ids: string[]) => void) {
  if (!messages.length) return
  const n = messages.length
  openSheet({
    kind: 'confirm',
    title: `ลบ ${n} ข้อความ?`,
    body: deleteBody(messages),
    yes: 'ลบเลย',
    onYes: () => void deleteMessages(messages, dropLocal),
  })
}

/** True when deleted. A failed save puts the messages back and shows the store's error; the selection stays. */
export async function deleteMessages(messages: Message[], dropLocal: (ids: string[]) => void) {
  const ids = messages.flatMap((m) => m.items.map((t) => t.id))
  const saved = new Set(useData.getState().transactions.map((t) => t.id))
  // Rows already gone (deleted elsewhere) leave nothing to save.
  if (ids.some((id) => saved.has(id)) && !(await deleteTransactions(ids))) return false
  const local = messages.filter((m) => !m.items.length).map((m) => m.id)
  if (local.length) dropLocal(local)
  stopSelect()
  showToast(`ลบ ${messages.length} ข้อความแล้ว`)
  return true
}
