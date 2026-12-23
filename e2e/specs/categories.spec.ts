import { test } from '../support/fixtures'
import { baht, out } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "categories" (CA-1 ... CA-4), R4.

test.describe('categories', () => {
  test('CA-1 add a category with a keyword @categories @smoke', async ({ app, categories }) => {
    await app.open()
    await categories.open()

    await categories.add({ label: 'สัตว์เลี้ยงทดสอบ', keywords: ['ทรายแมว'] })

    await categories.expectCategory('สัตว์เลี้ยงทดสอบ', 'ทรายแมว')
  })

  test('CA-2 edit a category: rename it and change its keyword @categories', async ({ app, categories }) => {
    await app.open(seed.store({ categories: [seed.category({ label: 'หมวดเก่า', keywords: ['เก่า'] })] }))
    await categories.open()

    await categories.edit('หมวดเก่า', { label: 'หมวดใหม่', keywords: ['ใหม่'] })

    await categories.expectCategory('หมวดใหม่', 'ใหม่')
    await categories.expectNoCategory('หมวดเก่า')
  })

  test('CA-3 a chat item with the keyword goes into the category @categories @smoke', async ({ app, chat }) => {
    await app.open(
      seed.store({
        accounts: [seed.mainWallet({ base_amount: 1000 })],
        categories: [seed.category({ label: 'สัตว์เลี้ยงทดสอบ', keywords: ['ทรายแมว'] })],
      }),
    )

    await chat.send('ทรายแมว 250')

    await chat.expectLogged('ทรายแมว', out(250))
    await chat.expectCategory('ทรายแมว', 'สัตว์เลี้ยงทดสอบ')
    await chat.expectBalance('บัญชีหลัก', baht(750))
  })

  test('CA-4 built-in categories cannot be edited @categories', async ({ app, categories }) => {
    await app.open()
    await categories.open()

    await categories.expectBuiltInLocked()
  })
})
