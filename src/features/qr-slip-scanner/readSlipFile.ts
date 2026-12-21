import { openSheet, showToast, useUi } from '../../store/ui'
import { readSlip } from './readSlip'

/** Reads a slip image and opens the form to check what was read. Progress shows in the chat. */
export async function readSlipFile(file: File) {
  useUi.setState({ slipProgress: 0 })
  try {
    const slip = await readSlip(file, (slipProgress) => useUi.setState({ slipProgress }))
    // Don't interrupt someone who has moved on.
    const ui = useUi.getState()
    if (ui.tab === 'chat' && ui.sheets.length === 0) openSheet({ kind: 'tx', slip, date: slip.date ?? new Date() })
  } catch (err) {
    console.error('slip failed', err)
    showToast('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น')
  } finally {
    useUi.setState({ slipProgress: null })
  }
}
