import { test } from '../support/fixtures'

// Flows: docs/REGRESSION.md, feature "qr-slip-scanner" (R10): SL-1.

test.describe('qr-slip-scanner', () => {
  // readSlip.ts reads the amount with tesseract.js, which downloads its worker and "tha"/"eng" language data from a CDN at
  // run time. The route guard blocks that (no real network), so no fake slip image can be read in the suite.
  test.fixme('SL-1 attach a fake slip image, the result sheet shows the amount and saves it as an expense @qr-slip-scanner', async () => {
    // Needs a ticket: serve tesseract worker/core/lang files from localhost (e.g. dev dependency copy, `langPath`), or a seam to stub readSlip.
  })
})
