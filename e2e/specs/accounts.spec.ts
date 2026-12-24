import { test } from '../support/fixtures'
import { baht } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "accounts" (AC-1 ... AC-3), part of R3. Investment portfolios and the buy / sell sheet (TransferSheet).

const portfolio = (over = {}) => seed.wallet({ name: 'พอร์ตทดสอบ', kind: 'invest', type: 'กองทุนรวม', base_amount: 10000, ...over })

test.describe('accounts', () => {
  test('AC-1 add an investment portfolio with a starting value @accounts @smoke', async ({ app, accounts }) => {
    await app.open()
    await accounts.open()

    await accounts.add({ name: 'พอร์ตทดสอบ', value: 10000 })

    await accounts.expectValue('พอร์ตทดสอบ', baht(10000))
  })

  // Broken at the time of JJ-45b (see board): the new value is typed after the old one (฿1,000,012,500 instead of ฿12,500). Not a spec problem: reported to ba.
  test.fixme('AC-2 update the value of a portfolio @accounts', async ({ app, accounts }) => {
    await app.open(seed.store({ accounts: [portfolio()] }))
    await accounts.open()

    await accounts.setValue('พอร์ตทดสอบ', 12500)

    await accounts.expectValue('พอร์ตทดสอบ', baht(12500))
  })

  test('AC-3 buy more adds to the portfolio and takes it from the default wallet @accounts @smoke', async ({ app, accounts, nav, chat }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 5000 }), portfolio()] }))
    await accounts.open()

    await accounts.buyMore('พอร์ตทดสอบ', 2000)

    await accounts.expectValue('พอร์ตทดสอบ', baht(12000))
    await nav.toChat()
    await chat.expectBalance('บัญชีหลัก', baht(3000))
  })
})
