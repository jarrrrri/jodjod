import { useEffect, useRef, type RefObject } from 'react'
import { neighborId, type DayGroup } from '../../lib/allTransactions'
import { useUi } from '../../store/ui'

/**
 * Focus goes back to the tapped row when its sheet closes, or to its neighbour if the row is gone
 * (deleted or moved away), or to `fallback` when no neighbour is left. Returns the `onOpen` for `DayList`.
 */
export function useFocusReturn(days: DayGroup[], fallback?: RefObject<HTMLElement | null>) {
  const tapped = useRef<{ id: string; next: string | null } | null>(null)
  const sheetsOpen = useUi((s) => s.sheets.length)
  useEffect(() => {
    const t = tapped.current
    if (sheetsOpen > 0 || !t) return
    tapped.current = null
    const q = (id: string) => document.querySelector<HTMLElement>(`[data-tx-id="${CSS.escape(id)}"]`)
    ;(q(t.id) ?? (t.next ? q(t.next) : null) ?? fallback?.current)?.focus()
  }, [sheetsOpen, fallback])
  return (id: string) => {
    tapped.current = { id, next: neighborId(days, id) }
  }
}
