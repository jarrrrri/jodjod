// JJ-118: several slips picked at once. Pure helpers: how many are read, and what each one turned out to be.
import type { CreditCard, Transaction } from '../../types/database'
import type { Slip } from './readSlip'
import { slipNeedsForm } from './slipCaption'

/** Slips read per batch (PO decided). */
export const MAX_BATCH = 10

/** The first `MAX_BATCH` files, and whether some were left out. */
export function capBatch<T>(files: T[]): { files: T[]; over: boolean } {
  return { files: files.slice(0, MAX_BATCH), over: files.length > MAX_BATCH }
}

/** `ready`: can be saved from the list. `duplicate`: already saved or earlier in the batch. `needsForm`: finish in the form. `failed`: unreadable. */
export type SlipStatus = 'ready' | 'duplicate' | 'needsForm' | 'failed'

export interface BatchItem {
  status: SlipStatus
  slip?: Slip
}

/** Status of one read result (`null`: the image could not be read). `seen` holds the refs of earlier slips in the batch. */
export function classifySlip(
  slip: Slip | null,
  cards: Pick<CreditCard, 'id' | 'last_four_digits'>[],
  transactions: Pick<Transaction, 'metadata'>[],
  seen: ReadonlySet<string>,
): SlipStatus {
  if (!slip) return 'failed'
  if (slip.ref && (seen.has(slip.ref) || transactions.some((t) => t.metadata.slip?.ref === slip.ref))) return 'duplicate'
  return slipNeedsForm(slip, cards, transactions) ? 'needsForm' : 'ready'
}

/** Statuses for results read in order; a ref counts as seen once an earlier slip had it. */
export function classifyBatch(
  slips: (Slip | null)[],
  cards: Pick<CreditCard, 'id' | 'last_four_digits'>[],
  transactions: Pick<Transaction, 'metadata'>[],
): BatchItem[] {
  const seen = new Set<string>()
  return slips.map((slip) => {
    const status = classifySlip(slip, cards, transactions, seen)
    if (slip?.ref) seen.add(slip.ref)
    return { status, slip: slip ?? undefined }
  })
}
