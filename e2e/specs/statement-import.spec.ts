import { test } from '../support/fixtures'
import { seed } from '../support/seed'
import { cardxPdf, CARDX_LAST4, STATEMENT_PASSWORD } from '../fixtures/cardxStatement'

// Flows: docs/REGRESSION.md, feature "statement-import" (R9): SI-1, SI-2. Files are made up in e2e/fixtures (fake CardX layout).

const card = () => seed.card({ bank_name: 'CardX', card_name: 'บัตรทดสอบ', last_four_digits: CARDX_LAST4, statement_day: 23, due_day: 13 })

test.describe('statement-import', () => {
  test('SI-1 import a fake CardX statement: rows matched to the card and saved @statement-import @smoke', async ({ app, nav, statements }) => {
    await app.open(seed.store({ credit_cards: [card()] }))

    await statements.start(cardxPdf())
    await statements.expectReview('บัตรทดสอบ •••• 1111', 3)
    await statements.save(3)

    await statements.goToSummary()
    await nav.expectCurrent('สรุปรายเดือน')
  })

  test('SI-2 a locked PDF opens with the password typed in the field @statement-import', async ({ app, statements }) => {
    await app.open(seed.store({ credit_cards: [card()] }))

    await statements.start(cardxPdf(STATEMENT_PASSWORD), STATEMENT_PASSWORD)

    await statements.expectReview('บัตรทดสอบ •••• 1111', 3)
  })
})
