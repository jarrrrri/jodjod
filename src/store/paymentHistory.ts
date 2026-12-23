import { create } from 'zustand'

/** JJ-49: card ids whose payment history is expanded. Kept for the session only, never persisted. */
export const usePayHistoryOpen = create<{ open: Set<string> }>(() => ({ open: new Set() }))

export function togglePayHistory(cardId: string) {
  usePayHistoryOpen.setState(({ open }) => {
    const next = new Set(open)
    if (!next.delete(cardId)) next.add(cardId)
    return { open: next }
  })
}
