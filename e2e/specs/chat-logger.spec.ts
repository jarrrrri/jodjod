import { test } from '../support/fixtures'
import { baht, inc, out } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "chat-logger" (CL-1 ... CL-8), R1 and R2.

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
