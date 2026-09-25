import type { Kind } from './types'

/** Where a category made on the categories screen should be applied once created. */
export type AssignTarget = { type: 'slip'; messageId: string } | { type: 'tx'; txId: string }

export type Screen =
  | { name: 'chat' }
  | { name: 'summary' }
  | { name: 'categories'; kind?: Kind; assignTo?: AssignTarget }
  | { name: 'edit-tx'; txId: string }
  | { name: 'review-slip'; messageId: string }

export interface Nav {
  go: (screen: Screen) => void
  back: () => void
}
