import { test } from '../support/fixtures'
import { baht, inc, out } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "chat-logger" (CL-1 ... CL-12), R1 and R2; CL-9 ... CL-12 are JJ-52 (clock: 15 Dec 2026, support/seed.ts NOW).

test.describe('chat-logger', () => {
  test('CL-1 app opens on the chat tab with no console errors @chat-logger @smoke', async ({ app, nav, chat }) => {
    await app.open()
    await nav.expectAllTabs()
    await chat.expectBalance('บัญชีหลัก', baht(0))
  })

  test('CL-2 log an expense, wallet balance goes down @chat-logger @smoke', async ({ app, chat }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 })] }))

    await chat.send('ข้าว 40')

    await chat.expectLogged('ข้าว', out(40))
    await chat.expectPaidFrom('บัญชีหลัก', baht(960))
    await chat.expectBalance('บัญชีหลัก', baht(960))
  })

  test('CL-3 log an income, wallet balance goes up @chat-logger @smoke', async ({ app, chat }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 })] }))

    await chat.send('เงินเดือน 30000')

    await chat.expectLogged('เงินเดือน', inc(30000))
    await chat.expectPaidInto('บัญชีหลัก', baht(31000))
    await chat.expectBalance('บัญชีหลัก', baht(31000))
  })

  test('CL-4 pay from another wallet, only that wallet changes @chat-logger', async ({ app, chat }) => {
    await app.open(
      seed.store({
        accounts: [seed.mainWallet({ base_amount: 1000 }), seed.wallet({ name: 'วอลเล็ตทดสอบ', kind: 'ewallet', base_amount: 300 })],
      }),
    )

    await chat.payFrom('วอลเล็ตทดสอบ')
    await chat.send('กาแฟ 65')

    await chat.expectPaidFrom('วอลเล็ตทดสอบ', baht(235))
    await chat.expectBalance('วอลเล็ตทดสอบ', baht(235))
    await chat.expectTotal(baht(1235)) // 1000 + 235: the main wallet was not touched
  })

  test('CL-5 several items in one message become one bubble with a total @chat-logger', async ({ app, chat }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 })] }))

    await chat.send('ข้าว 40, กาแฟ 65')

    await chat.expectLogged('ข้าว', out(40))
    await chat.expectLogged('กาแฟ', out(65))
    await chat.expectBalance('บัญชีหลัก', baht(895))
  })

  test('CL-6 delete a logged item, the balance comes back @chat-logger', async ({ app, chat }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 })] }))
    await chat.send('ข้าว 40')
    await chat.expectBalance('บัญชีหลัก', baht(960))

    await chat.open('ข้าว', out(40))
    await chat.deleteOpenItem()

    await chat.expectNotLogged('ข้าว')
    await chat.expectBalance('บัญชีหลัก', baht(1000))
  })

  test('CL-7 switch an expense to income and back @chat-logger', async ({ app, chat }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 })] }))
    await chat.send('ซื้อของ 200')
    await chat.expectBalance('บัญชีหลัก', baht(800))

    await chat.switchTo('+ รับ')
    await chat.expectBalance('บัญชีหลัก', baht(1200))

    await chat.switchTo('− จ่าย')
    await chat.expectBalance('บัญชีหลัก', baht(800))
  })

  test('CL-8 seeded history shows in the chat @chat-logger', async ({ app, chat }) => {
    await app.open(seed.store({ transactions: [seed.tx({ item_title: 'ส้มตำ', amount: 55 })] }))

    await chat.expectLogged('ส้มตำ', out(55))
    await chat.expectBalance('บัญชีหลัก', baht(-55))
  })
})

// Bill of 1 Dec typed as the card's balance (exact, no ~), due 17 Dec: 2 days away.
const card = () => seed.card({ id: 'card-a', card_name: 'บัตรเอ', statement_day: 1, due_day: 17, initial_balance: 5000 })
const store = () => seed.store({ accounts: [seed.mainWallet({ base_amount: 20000 })], credit_cards: [card()] })
const ASK = 'บิล บัตรเอ ฿5,000 ครบ 17 ธ.ค. (อีก 2 วัน) จ่ายแล้วหรือยัง?'

test.describe('chat-logger: เหลือใช้ได้', () => {
  test('CL-9 header shows เหลือใช้ได้ and its sheet explains it @chat-logger @smoke', async ({ app, chat }) => {
    await app.open(
      seed.store({
        accounts: [seed.mainWallet({ base_amount: 20000 })],
        credit_cards: [card()],
        subscriptions: [seed.subscription({ service_name: 'ค่าเช่า', monthly_amount: 3000, billing_day: 24 })],
      }),
    )
    await chat.expectLeftToSpend('~฿12,000')
    await chat.expectLeftToSpendSheet({ wallets: baht(20000), cards: `−${baht(5000)}`, recurring: `−${baht(3000)}`, left: '~฿12,000' })
  })

  test('CL-10 "paid the bill?" row asks about a bill due within 3 days @chat-logger', async ({ app, chat }) => {
    await app.open(store())
    await chat.expectBillAsk(ASK)
  })

  test('CL-11 pay in full from the row, then undo @chat-logger @smoke', async ({ app, chat }) => {
    await app.open(store())
    await chat.payBillInFull()
    await chat.expectToast(`บันทึกจ่ายเต็มบิล ${baht(5000)} จากบัญชีหลักแล้ว`)
    await chat.expectBillAsk(null)
    await chat.expectLeftToSpend('~฿15,000')
    await chat.expectBalance('บัญชีหลัก', baht(15000))
    await chat.expectNote('บิล ธ.ค. จ่ายครบแล้ว · ยอดรูดรอบนี้ ~฿0 ยังไม่ต้องจ่าย')

    await chat.undoToast()
    await chat.expectBillAsk(ASK)
    await chat.expectLeftToSpend('~฿15,000')
    await chat.expectBalance('บัญชีหลัก', baht(20000))
  })

  test('CL-12 "จ่ายไม่เต็ม / ดูบิล" opens the card in บัญชีของฉัน @chat-logger', async ({ app, nav, chat }) => {
    await app.open(store())
    await chat.openBillFromAsk()
    await nav.expectCurrent('บัญชีของฉัน')
  })
})
