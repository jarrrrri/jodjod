import { test } from '../support/fixtures'

// Flows: docs/REGRESSION.md, feature "ai" (R11): AI-1, AI-2.

test.describe('ai', () => {
  test('AI-1 the privacy page opens from the account menu @ai @smoke', async ({ app, ai }) => {
    await app.open()

    await ai.openPrivacy()

    await ai.expectPrivacySections(['ข้อมูลที่แอปเก็บ', 'ไฟล์ Statement บัตรเครดิต', 'การใช้ AI (เฉพาะเมื่อคุณยินยอม)', 'การถอนความยินยอม'])
  })

  // Demo mode never asks for AI consent: App.tsx `askConsent = !isDemo && ...`, ChatTab hides "เปิดใช้ AI", Account hides the
  // consent row. So the consent sheet, "ai-parse" and the decline path cannot be reached without a real session.
  test.fixme('AI-2 consent sheet first time, accept, text entry filled from a mocked ai-parse; decline keeps manual entry @ai', async () => {
    // Needs a ticket: a test-only way to run signed in (or a demo flag) with ai_consent = null, then
    // page.route('**/functions/v1/ai-parse', fake JSON) while the route guard stays on.
  })
})
