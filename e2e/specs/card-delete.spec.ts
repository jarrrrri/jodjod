import { expect } from '@playwright/test'
import { test } from '../support/fixtures'
import { baht, out } from '../support/money'
import { at, seed } from '../support/seed'
import { TRANSFER_CATEGORY } from '../../src/types/database'

// Flows: docs/REGRESSION.md, section "ลบบัตร/บัญชีแล้วรายการยังอยู่": SD-1 ... SD-17 (JJ-82 soft delete, JJ-97 pop-up and linked list, JJ-100 multi-delete).
// SD-18 ... SD-20 (card page view mode, JJ-143/145) are not here. SD-11 and SD-16 are fixme: demo mode has no remote.
// Today is 15 Dec 2569 (the fixed clock). Cards are always deleted through the UI; everything else is seeded.

const CARD = 'บัตรลบทดสอบ'
const GONE = `${CARD} (ลบแล้ว)`
const RICE = 'ข้าวมื้อเช้า'
const COFFEE = 'กาแฟทดสอบ'
const OLD = 'ของเดือนก่อนทดสอบ'
const REFUND = 'คืนเงินทดสอบ'

const card = () => seed.card({ id: 'card-del', card_name: CARD, credit_limit: 50000, initial_balance: 0 })

/** Two December charges (฿120 + ฿80) on the card. */
const twoCharges = (c = card()) => [seed.charge(c.id, 120, at(12, 15), { item_title: RICE }), seed.charge(c.id, 80, at(12, 14), { item_title: COFFEE })]

/** The card, 2 December charges, one from November and a December refund: 4 rows, net ฿450. */
const fourRows = () => {
  const c = card()
  return {
    c,
    store: seed.store({
      accounts: [seed.mainWallet({ base_amount: 20000 })],
      credit_cards: [c],
      transactions: [
        ...twoCharges(c),
        seed.charge(c.id, 300, at(11, 20), { item_title: OLD }),
        seed.tx({ type: 'INCOME', category: 'อื่นๆ', item_title: REFUND, amount: 50, payment_method: 'CREDIT_CARD', card_id: c.id, tx_date: at(12, 10).toISOString() }),
      ],
    }),
  }
}

/** Only the three charges (฿120, ฿80, ฿300): the rows the multi-delete tests remove. */
const threeCharges = () => {
  const c = card()
  return seed.store({ accounts: [seed.mainWallet({ base_amount: 20000 })], credit_cards: [c], transactions: [...twoCharges(c), seed.charge(c.id, 300, at(11, 20), { item_title: OLD })] })
}

test.describe('card-delete', () => {
  test('SD-1 the delete pop-up says what stays and what goes @cards-and-debt @smoke', async ({ app, cards }) => {
    const c = card()
    await app.open(
      seed.store({
        accounts: [seed.mainWallet({ base_amount: 20000 })],
        credit_cards: [c],
        transactions: twoCharges(c),
        installments: [seed.installment(c.id)],
        subscriptions: [seed.subscription({ card_id: c.id, service_name: 'บริการบัตรทดสอบ' })],
      }),
    )
    await cards.open()

    await cards.openDelete(CARD)

    await cards.expectPopupLine(CARD, true, 'รายการที่บันทึกด้วยบัตรนี้ 2 รายการยังอยู่ในประวัติและสรุปรายเดือน')
    await cards.expectPopupLine(CARD, false, 'รายการผ่อน 1 รายการ และ รายจ่ายประจำ 1 รายการของบัตรนี้จะถูกลบด้วย')
    await cards.expectPopupLine(CARD, false, /^จะถูกลบ: ยอดค้าง ฿/)
    await expect(cards.popupButton(CARD, 'ยืนยัน ลบบัตร')).toBeVisible()
    await expect(cards.popupButton(CARD, 'ดูรายการที่ผูกกับบัตรนี้ (2)')).toBeVisible()
    await expect(cards.popupButton(CARD, 'ยกเลิก ไม่ลบ')).toBeVisible()
  })

  test('SD-2 confirming removes the card, its plans and the chat pay chip @cards-and-debt @smoke', async ({ app, cards, chat, nav, subscriptions }) => {
    const c = card()
    await app.open(
      seed.store({
        accounts: [seed.mainWallet({ base_amount: 20000 })],
        credit_cards: [c],
        transactions: twoCharges(c),
        installments: [seed.installment(c.id)],
        subscriptions: [seed.subscription({ card_id: c.id, service_name: 'บริการบัตรทดสอบ', monthly_amount: 150 })],
      }),
    )
    await nav.toChat()
    await chat.expectPayFromChip(CARD, true)
    await cards.open()

    await cards.openDelete(CARD)
    await cards.confirmDeletePopup(CARD)

    await cards.expectNoCard(CARD)
    await cards.expectNothingToPay()
    await nav.toChat()
    await chat.expectPayFromChip(CARD, false)
    await subscriptions.open()
    await subscriptions.expectNoItem('บริการบัตรทดสอบ')
  })

  test('SD-3 rows stay in chat, day sheet and all transactions as "(ลบแล้ว)"; totals unchanged @cards-and-debt @smoke', async ({ app, cards, chat, nav, summary, page }) => {
    const c = card()
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 20000 })], credit_cards: [c], transactions: twoCharges(c) }))
    await summary.open()
    await summary.expectTotal('ใช้ไป', baht(200))
    await summary.expectCategory('อาหาร', baht(200))
    await summary.expectDayExpense(15, baht(120))
    await cards.open()

    await cards.openDelete(CARD)
    await cards.confirmDeletePopup(CARD)

    await nav.toChat()
    await chat.expectLogged(RICE, out(120))
    await chat.expectLogged(COFFEE, out(80))
    await chat.expectFeedText(GONE)
    await summary.open()
    await summary.expectTotal('ใช้ไป', baht(200))
    await summary.expectCategory('อาหาร', baht(200))
    await summary.expectDayExpense(15, baht(120))
    await summary.openDay(15)
    await summary.expectDayRow(15, GONE)
    await page.keyboard.press('Escape')
    await summary.openAllTransactions()
    await summary.expectAllTransactionsRow(RICE, GONE)
    await summary.expectAllTransactionsRow(COFFEE, GONE)
  })

  test('SD-4 editing a row of a deleted card keeps the card, picking a wallet drops it @cards-and-debt', async ({ app, cards, chat, nav }) => {
    const c = card()
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 20000 })], credit_cards: [c], transactions: twoCharges(c) }))
    await cards.open()
    await cards.openDelete(CARD)
    await cards.confirmDeletePopup(CARD)
    await nav.toChat()

    await chat.open(RICE, out(120))
    await expect(chat.editPayChip(GONE)).toHaveAttribute('aria-pressed', 'true')
    await chat.saveEdit()

    await chat.open(RICE, out(120))
    await expect(chat.editPayChip(GONE)).toHaveAttribute('aria-pressed', 'true')
    await chat.editPayChip('บัญชีหลัก').click()
    await expect(chat.editPayChip(GONE)).toHaveCount(0)
    await chat.saveEdit()
    await chat.open(RICE, out(120))
    await expect(chat.editPayChip(GONE)).toHaveCount(0)
  })

  test('SD-5 a deleted card is not offered for a new expense @cards-and-debt', async ({ app, cards, chat, nav, summary }) => {
    const c = card()
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 20000 })], credit_cards: [c], transactions: twoCharges(c) }))
    await cards.open()
    await cards.openDelete(CARD)
    await cards.confirmDeletePopup(CARD)

    await nav.toChat()
    await chat.expectPayFromChip(CARD, false)
    await summary.open()
    await summary.openDay(15)
    await summary.expectAddFormLacksCard(15, CARD)
  })

  test('SD-6 a card with no rows has no ✓ line and no view button @cards-and-debt', async ({ app, cards }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet()], credit_cards: [card()] }))
    await cards.open()

    await cards.openDelete(CARD)

    await cards.expectPopupLineCount(CARD, 0)
    await expect(cards.popupButton(CARD, /^ดูรายการที่ผูกกับบัตรนี้/)).toHaveCount(0)
    await expect(cards.popupButton(CARD, 'ยืนยัน ลบบัตร')).toBeVisible()
  })

  test('SD-7 the linked list shows every month, refunds too, newest first, and deletes nothing @cards-and-debt', async ({ app, cards }) => {
    const { store } = fourRows()
    await app.open(store)
    await cards.open()
    await cards.openDelete(CARD)

    await cards.openLinked(CARD, 4)

    await cards.expectLinkedHeader(CARD, 4, baht(450))
    expect(await cards.linkedTitles(CARD)).toEqual([RICE, COFFEE, REFUND, OLD])
    await cards.linkedButton(CARD, 'กลับ').click()
    await expect(cards.linkedPage(CARD)).toBeHidden()
    await expect(cards.popupButton(CARD, 'ดูรายการที่ผูกกับบัตรนี้ (4)')).toBeVisible()
  })

  test('SD-8 deleting a row from the list updates count and sum; the last one shows the empty text @cards-and-debt', async ({ app, cards, chat }) => {
    const { store } = fourRows()
    await app.open(store)
    await cards.open()
    await cards.openDelete(CARD)
    await cards.openLinked(CARD, 4)

    await cards.linkedRow(CARD, COFFEE).click()
    await chat.deleteOpenItem()

    await cards.expectLinkedHeader(CARD, 3, baht(370))
    await expect(cards.linkedRow(CARD, COFFEE)).toHaveCount(0)
    for (const title of [RICE, REFUND, OLD]) {
      await cards.linkedRow(CARD, title).click()
      await chat.deleteOpenItem()
    }
    await cards.expectLinkedText(CARD, 'ไม่มีรายการที่ผูกกับบัตรนี้แล้ว')
    await expect(cards.linkedButton(CARD, 'ลบหลายรายการ')).toHaveCount(0)
  })

  test('SD-9 back, "ลบบัตรนี้", "ไม่ลบบัตร", backdrop, Escape and cancel all leave the card as it was @cards-and-debt', async ({ app, cards, page }) => {
    const { store } = fourRows()
    await app.open(store)
    await cards.open()
    await cards.openDelete(CARD)
    await cards.openLinked(CARD, 4)

    // Delete one row, then the back arrow returns to the pop-up with the new count.
    await cards.linkedRow(CARD, OLD).click()
    await page.getByRole('dialog', { name: 'แก้ไขรายการ' }).getByRole('button', { name: 'ลบ', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'ลบเลย' }).click()
    await cards.linkedButton(CARD, 'กลับ').click()
    await expect(cards.popupButton(CARD, 'ดูรายการที่ผูกกับบัตรนี้ (3)')).toBeVisible()

    // "ลบบัตรนี้" returns to the pop-up too.
    await cards.openLinked(CARD, 3)
    await cards.linkedButton(CARD, 'ลบบัตรนี้').click()
    await expect(cards.deletePopup(CARD)).toBeVisible()
    await expect(cards.linkedPage(CARD)).toBeHidden()

    // "ไม่ลบบัตร" returns to the card page, no pop-up.
    await cards.openLinked(CARD, 3)
    await cards.linkedButton(CARD, 'ไม่ลบบัตร').click()
    await expect(cards.deletePopup(CARD)).toBeHidden()
    await expect(cards.linkedPage(CARD)).toBeHidden()

    // Backdrop, Escape and "ยกเลิก ไม่ลบ" close the pop-up.
    await cards.openDelete(CARD)
    await page.getByRole('button', { name: 'ยกเลิก', exact: true }).click({ position: { x: 4, y: 4 } })
    await expect(cards.deletePopup(CARD)).toBeHidden()
    await cards.openDelete(CARD)
    await page.keyboard.press('Escape')
    await expect(cards.deletePopup(CARD)).toBeHidden()
    await cards.openDelete(CARD)
    await cards.popupButton(CARD, 'ยกเลิก ไม่ลบ').click()
    await expect(cards.deletePopup(CARD)).toBeHidden()

    // Nothing was deleted: the card is still there with its 3 rows.
    await expect(page.getByRole('button', { name: `ดูรายละเอียดบัตร ${CARD}` })).toBeVisible()
    await cards.openDelete(CARD)
    await expect(cards.popupButton(CARD, 'ดูรายการที่ผูกกับบัตรนี้ (3)')).toBeVisible()
  })

  test('SD-10 deleting a savings and an investment account keeps their rows as "(ลบแล้ว)" @cards-and-debt', async ({ app, accounts, chat, nav, wallets }) => {
    const invest = seed.wallet({ id: 'acc-invest', name: 'พอร์ตทดสอบ', kind: 'invest', type: 'กองทุนรวม', base_amount: 10000 })
    const save = seed.wallet({ id: 'acc-save', name: 'เงินออมทดสอบ', kind: 'save', type: 'ออมทรัพย์', base_amount: 5000 })
    const deposit = (account: typeof invest, amount: number, title: string) =>
      seed.tx({ type: 'TRANSFER', category: TRANSFER_CATEGORY, item_title: title, amount, account_id: account.id, metadata: { transfer: 'deposit' } })
    await app.open(
      seed.store({
        accounts: [seed.mainWallet({ base_amount: 20000 }), invest, save],
        transactions: [deposit(invest, 2000, 'ฝากเข้า พอร์ตทดสอบ'), deposit(save, 1000, 'ฝากเข้า เงินออมทดสอบ')],
      }),
    )
    await nav.toChat()
    await chat.expectBalance('บัญชีหลัก', baht(17000))

    await accounts.open()
    await accounts.openDelete('พอร์ตทดสอบ')
    await expect(accounts.deleteConfirm('พอร์ตทดสอบ')).toContainText('มี 1 รายการผูกกับบัญชีนี้ รายการจะยังอยู่')
    await accounts.confirmDelete('พอร์ตทดสอบ')
    await accounts.expectNoPortfolio('พอร์ตทดสอบ')

    await wallets.open()
    await wallets.openDetail('เงินออมทดสอบ')
    await wallets.openDeleteSheet('เงินออมทดสอบ')
    await wallets.expectDeleteSheetText('เงินออมทดสอบ', 'มี 1 รายการผูกกับบัญชีนี้ รายการจะยังอยู่')
    await wallets.confirmDeleteSheet('เงินออมทดสอบ')

    await nav.toChat()
    await chat.expectFeedText('พอร์ตทดสอบ (ลบแล้ว)')
    await chat.expectFeedText('เงินออมทดสอบ (ลบแล้ว)')
    await chat.expectBalance('บัญชีหลัก', baht(17000))
  })

  test.fixme('SD-11 deleting while offline puts the card and its plans back with a toast @cards-and-debt', async () => {
    // Fixme: demo store has no remote, save cannot fail (context.setOffline changes nothing: demo services only write localStorage).
    // Manual steps: with the real backend, open a card with an installment and a recurring item, go offline,
    // tap "ลบบัตร" > "ยืนยัน ลบบัตร". Expect a toast, the card back with its installments and recurring items, rows unchanged.
  })

  test('SD-12 "ลบหลายรายการ" turns on select mode with checkboxes and a disabled delete bar @cards-and-debt', async ({ app, cards }) => {
    const { store } = fourRows()
    await app.open(store)
    await cards.open()
    await cards.openDelete(CARD)
    await cards.openLinked(CARD, 4)

    await cards.linkedButton(CARD, 'ลบหลายรายการ').click()

    await expect(cards.linkedButton(CARD, 'ยกเลิก')).toBeVisible()
    await cards.expectLinkedText(CARD, 'เลือกแล้ว (0) รายการ')
    await cards.expectLinkedText(CARD, 'ติ๊กรายการที่ต้องการลบ เลือกได้หลายรายการ')
    await expect(cards.linkedChecks(CARD)).toHaveCount(4)
    await cards.expectTicked(CARD, 0)
    await expect(cards.linkedButton(CARD, 'เลือกทั้งหมด')).toBeEnabled()
    await expect(cards.linkedButton(CARD, 'ลบรายการ')).toBeDisabled()
  })

  test('SD-13 ticking rows updates the count, sum and delete label; select-all toggles @cards-and-debt', async ({ app, cards, page }) => {
    const { store } = fourRows()
    await app.open(store)
    await cards.open()
    await cards.openDelete(CARD)
    await cards.openLinked(CARD, 4)
    await cards.linkedButton(CARD, 'ลบหลายรายการ').click()

    await cards.tickRow(CARD, RICE)
    await cards.tickRow(CARD, COFFEE)

    await cards.expectTicked(CARD, 2)
    await cards.expectLinkedText(CARD, 'เลือกแล้ว (2) รายการ')
    await cards.expectLinkedText(CARD, `เลือกแล้ว 2 รายการ · รวม ${baht(200)}`)
    await expect(cards.linkedButton(CARD, 'ลบ 2 รายการ')).toBeEnabled()
    await expect(page.getByRole('dialog', { name: 'แก้ไขรายการ' })).toHaveCount(0)

    await cards.linkedButton(CARD, 'เลือกทั้งหมด').click()
    await cards.expectTicked(CARD, 4)
    await cards.expectLinkedText(CARD, `เลือกแล้ว 4 รายการ · รวม ${baht(450)}`)
    await expect(cards.linkedButton(CARD, 'ลบ 4 รายการ')).toBeEnabled()

    await cards.linkedButton(CARD, 'ไม่เลือกเลย').click()
    await cards.expectTicked(CARD, 0)
    await cards.expectLinkedText(CARD, 'ติ๊กรายการที่ต้องการลบ เลือกได้หลายรายการ')
    await expect(cards.linkedButton(CARD, 'เลือกทั้งหมด')).toBeVisible()
  })

  test('SD-14 the confirm shows the count and sum; cancelling deletes nothing @cards-and-debt', async ({ app, cards }) => {
    const { store } = fourRows()
    await app.open(store)
    await cards.open()
    await cards.openDelete(CARD)
    await cards.openLinked(CARD, 4)
    await cards.linkedButton(CARD, 'ลบหลายรายการ').click()
    await cards.tickRow(CARD, RICE)
    await cards.tickRow(CARD, COFFEE)

    await cards.linkedButton(CARD, 'ลบ 2 รายการ').click()

    await expect(cards.confirmDialog(2)).toContainText(`รวม ${baht(200)} · รายการจะหายจากประวัติและสรุปรายเดือน กู้คืนไม่ได้`)
    await cards.confirmDialog(2).getByRole('button', { name: 'ยกเลิก', exact: true }).click()
    await expect(cards.confirmDialog(2)).toBeHidden()
    await cards.expectLinkedHeader(CARD, 4, baht(450))
    await cards.expectTicked(CARD, 2)
  })

  test('SD-15 "ลบเลย" deletes exactly the ticked rows everywhere @cards-and-debt @smoke', async ({ app, cards, chat, nav, summary }) => {
    await app.open(threeCharges())
    await summary.open()
    await summary.expectTotal('ใช้ไป', baht(200))
    await cards.open()
    const limitBefore = await cards.limitLine()
    await cards.openDelete(CARD)
    await cards.openLinked(CARD, 3)
    await cards.linkedButton(CARD, 'ลบหลายรายการ').click()
    await cards.tickRow(CARD, RICE)
    await cards.tickRow(CARD, COFFEE)

    await cards.linkedButton(CARD, 'ลบ 2 รายการ').click()
    await cards.confirmDialog(2).getByRole('button', { name: 'ลบเลย' }).click()

    await cards.expectLinkedHeader(CARD, 1, baht(300))
    await expect(cards.linkedChecks(CARD)).toHaveCount(0)
    await expect(cards.linkedButton(CARD, 'ลบหลายรายการ')).toBeVisible()
    await expect(cards.linkedRow(CARD, RICE)).toHaveCount(0)
    await expect(cards.linkedRow(CARD, COFFEE)).toHaveCount(0)
    await expect(cards.linkedRow(CARD, OLD)).toBeVisible()
    await cards.linkedButton(CARD, 'กลับ').click()
    await expect(cards.popupButton(CARD, 'ดูรายการที่ผูกกับบัตรนี้ (1)')).toBeVisible()
    await cards.popupButton(CARD, 'ยกเลิก ไม่ลบ').click()
    expect(await cards.limitLine()).not.toBe(limitBefore)

    await nav.toChat()
    await chat.expectNotLogged(RICE)
    await chat.expectNotLogged(COFFEE)
    await summary.open()
    await summary.expectTotal('ใช้ไป', baht(0))
    await summary.expectDayExpense(15, baht(0))
    await summary.openAllTransactions()
    await expect(summary.allRowsFor(RICE)).toHaveCount(0)
  })

  test.fixme('SD-16 multi-delete while offline brings both rows back with a toast @cards-and-debt', async () => {
    // Fixme: demo store has no remote, save cannot fail.
    // Manual steps: with the real backend, open the linked list, "ลบหลายรายการ", tick 2 rows, "ลบ 2 รายการ" > "ลบเลย" while offline.
    // Expect toast "บันทึกไม่สำเร็จ...", both rows back in the list, and after a reload nothing was deleted.
  })

  test('SD-17 leaving select mode by back or "ยกเลิก" leaves it off and unticked @cards-and-debt', async ({ app, cards }) => {
    const { store } = fourRows()
    await app.open(store)
    await cards.open()
    await cards.openDelete(CARD)
    await cards.openLinked(CARD, 4)
    await cards.linkedButton(CARD, 'ลบหลายรายการ').click()
    await cards.tickRow(CARD, RICE)

    await cards.linkedButton(CARD, 'กลับ').click()
    await cards.openLinked(CARD, 4)

    await expect(cards.linkedChecks(CARD)).toHaveCount(0)
    await expect(cards.linkedButton(CARD, 'ลบหลายรายการ')).toBeVisible()

    await cards.linkedButton(CARD, 'ลบหลายรายการ').click()
    await cards.expectTicked(CARD, 0)
    await cards.tickRow(CARD, COFFEE)
    await cards.linkedButton(CARD, 'ยกเลิก').click()
    await expect(cards.linkedChecks(CARD)).toHaveCount(0)
    await cards.linkedButton(CARD, 'ลบหลายรายการ').click()
    await cards.expectTicked(CARD, 0)
  })
})
