import { useData } from '../../store/data'
import { replaceSheet, useUi } from '../../store/ui'
import { readSlip, type Slip } from './readSlip'
import { slipNeedsForm } from './slipCaption'

/**
 * `clean`: show it in the attach sheet to save. `form`: the full form opened instead. `error`: the picture could not
 * be opened. `cancelled`: the sheet was closed while reading, so the result is dropped.
 */
export type SlipRead = { kind: 'clean'; slip: Slip } | { kind: 'form' } | { kind: 'error' } | { kind: 'cancelled' }

/** Reads a slip picked in the attach sheet, which stays open. Progress shows in the sheet and the chat. */
export async function readSlipFile(file: File): Promise<SlipRead> {
  const sheet = useUi.getState().sheets.at(-1)
  // Closing the sheet, or anything opened over it, means the user moved on.
  const stillOpen = () => sheet !== undefined && useUi.getState().sheets.at(-1) === sheet
  useUi.setState({ slipProgress: 0 })
  try {
    const slip = await readSlip(file, (slipProgress) => useUi.setState({ slipProgress }))
    if (!stillOpen()) return { kind: 'cancelled' }
    const { cards, transactions } = useData.getState()
    if (!slipNeedsForm(slip, cards, transactions)) return { kind: 'clean', slip }
    replaceSheet({ kind: 'tx', slip, date: slip.date ?? new Date() })
    return { kind: 'form' }
  } catch (err) {
    console.error('slip failed', err)
    return stillOpen() ? { kind: 'error' } : { kind: 'cancelled' }
  } finally {
    useUi.setState({ slipProgress: null })
  }
}
