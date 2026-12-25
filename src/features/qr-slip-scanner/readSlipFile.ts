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

/**
 * JJ-118: reads several slips one after another (never in parallel: tesseract is heavy on old phones). `onRead` gets each
 * result as soon as it is ready (`null`: unreadable or timed out, the next one is still read). Stops quietly if the sheet closes.
 * Returns false when it was cancelled.
 */
export async function readSlipFiles(files: File[], onRead: (slip: Slip | null, index: number) => void): Promise<boolean> {
  const sheet = useUi.getState().sheets.at(-1)
  const stillOpen = () => sheet !== undefined && useUi.getState().sheets.at(-1) === sheet
  try {
    for (const [i, file] of files.entries()) {
      useUi.setState({ slipProgress: 0, slipBatch: { index: i + 1, total: files.length } })
      let slip: Slip | null = null
      try {
        slip = await readSlip(file, (slipProgress) => useUi.setState({ slipProgress }))
      } catch (err) {
        console.error('slip failed', err)
      }
      if (!stillOpen()) return false
      onRead(slip, i)
    }
    return true
  } finally {
    useUi.setState({ slipProgress: null, slipBatch: null })
  }
}
