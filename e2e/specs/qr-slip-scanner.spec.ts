import { test } from '../support/fixtures'
import { baht, out } from '../support/money'

// Flows: docs/REGRESSION.md, feature "qr-slip-scanner" (R10): SL-1.

test.describe('qr-slip-scanner', () => {
  // The OCR step is stubbed (JJ-104): readSlip.ts downloads tesseract data from a CDN, which the route guard blocks. The
  // stub text comes from VITE_E2E_SLIP_TEXT in playwright.config.ts (made-up amount, date and receiver), parsed by the real
  // parseSlipText. Picking the image, reading, the result sheet and saving all run for real; only tesseract itself does not.
  test('SL-1 attach a fake slip image, the result sheet shows the amount and saves it as an expense @qr-slip-scanner', async ({ app, slips }) => {
    await app.open()

    await slips.attach()
    await slips.expectAmount(baht(1234.56))
    await slips.save()

    await slips.expectSaved(out(1234.56))
  })
})
