import { expect, test } from '../support/fixtures'
import { out } from '../support/money'

// Flows: docs/REGRESSION.md, feature "ai" (R11): AI-1 ... AI-3.

test.describe('ai', () => {
  test('AI-1 the privacy page opens from the account menu @ai @smoke', async ({ app, ai }) => {
    await app.open()

    await ai.openPrivacy()

    await ai.expectPrivacySections(['ข้อมูลที่แอปเก็บ', 'ไฟล์ Statement บัตรเครดิต', 'การใช้ AI (เฉพาะเมื่อคุณยินยอม)', 'การถอนความยินยอม'])
  })

  // Demo mode hides the AI UI; the e2e build sets VITE_E2E_AI and `ai.enable()` opts in (aiAvailable in src/lib/aiAvailable.ts).
  // ai-parse has no Supabase client in demo mode, so aiService fetches /functions/v1/ai-parse, stubbed with page.route.
  test('AI-2 consent sheet first time, accept, text entry filled from a mocked ai-parse @ai', async ({ app, ai, chat }) => {
    const requests: unknown[] = []
    await ai.enable()
    await ai.mockParse({ transcript: '', items: [{ title: 'ข้าว', amount: 40, category: 'อาหาร' }] }, requests)
    await app.open()

    await ai.expectConsentSheet()
    await ai.accept()
    await chat.send('ข้าวสี่สิบ')

    await expect(chat.item('ข้าว', out(40))).toBeVisible()
    expect(requests).toEqual([{ text: 'ข้าวสี่สิบ' }])
  })

  test('AI-3 decline the consent sheet: typing mode, manual entry still works, no ai-parse call @ai', async ({ app, ai, chat }) => {
    const requests: unknown[] = []
    await ai.enable()
    await ai.mockParse({ transcript: '', items: [] }, requests)
    await app.open()

    await ai.expectConsentSheet()
    await ai.decline()
    await ai.expectTypingMode()
    await chat.send('ข้าว 40')

    await expect(chat.item('ข้าว', out(40))).toBeVisible()
    expect(requests).toEqual([])
  })
})
