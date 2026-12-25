import { expect, type Locator, type Page } from '@playwright/test'

/** The chat tab (src/features/chat-logger): header balances, the composer, message bubbles and the edit sheet. */
export class Chat {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  private composer = () => this.page.getByRole('textbox', { name: 'พิมพ์รายการค่าใช้จ่าย' })
  /** The sheet that opens when a bubble item is tapped. */
  private sheet = () => this.page.getByRole('dialog', { name: 'แก้ไขรายการ' })

  /** Type a message and send it, e.g. `send('ข้าว 40, กาแฟ 65')`. */
  async send(message: string) {
    await this.composer().fill(message)
    await this.page.getByRole('button', { name: 'ส่งรายการ' }).click()
    await expect(this.composer()).toHaveValue('')
  }

  /** Pick the wallet (or pinned card) in the "จ่ายจาก" row under the chat. */
  async payFrom(name: string) {
    await this.page.getByRole('button', { name }).click()
  }

  /** Whether the wallet is offered in the "จ่ายจาก" row. */
  async expectPayFromChip(name: string, shown: boolean) {
    await expect(this.page.getByRole('button', { name, exact: true })).toHaveCount(shown ? 1 : 0)
  }

  /** The bubble item of a logged entry, e.g. `item('ข้าว', out(40))` (amounts from support/money.ts). */
  item(title: string, amount: string): Locator {
    return this.page.getByRole('button', { name: `แก้ไขหรือลบ ${title} ${amount}` })
  }

  /** The "จ่ายจาก X / เข้า X · เหลือ ฿N" line under a bubble. */
  walletLine(direction: 'จ่ายจาก' | 'เข้า', wallet: string): Locator {
    return this.page.getByText(`${direction} ${wallet}`).locator('..')
  }

  // Header ------------------------------------------------------------------

  /** Balance of the wallet picked in "จ่ายจาก", at the right of the header. */
  async expectBalance(wallet: string, amount: string) {
    // Label and number sit in one block; the label names the wallet so a wrong wallet fails here.
    const block = this.page.getByText(`คงเหลือใน ${wallet}`, { exact: true }).locator('..')
    await expect(block).toContainText(amount)
  }

  /** All wallets together: the first line of the "เหลือใช้ได้" sheet (JJ-52). Opens the sheet and closes it again. */
  async expectTotal(amount: string) {
    await this.page.getByRole('button', { name: /^เหลือใช้ได้ .* ดูวิธีคิด$/ }).click()
    const sheet = this.page.getByRole('dialog')
    await expect(sheet.getByText('เงินในกระเป๋าทั้งหมด', { exact: true }).locator('..')).toContainText(amount)
    await sheet.getByRole('button', { name: 'ปิด', exact: true }).click()
    await expect(sheet).toBeHidden()
  }

  /** The big number in the header (JJ-52), e.g. "~฿25,800". */
  async expectLeftToSpend(amount: string) {
    await expect(this.page.getByRole('button', { name: /^เหลือใช้ได้ .* ดูวิธีคิด$/ })).toContainText(amount)
  }

  /** Opens the "เหลือใช้ได้" sheet and checks each of its lines (JJ-52), then closes it. `cards` / `recurring`: null when the line is hidden. */
  async expectLeftToSpendSheet(lines: { wallets: string; cards: string | null; recurring: string | null; left: string }) {
    await this.page.getByRole('button', { name: /^เหลือใช้ได้ .* ดูวิธีคิด$/ }).click()
    const sheet = this.page.getByRole('dialog', { name: `เหลือใช้ได้ ${lines.left}` })
    await expect(sheet.getByText('เงินในกระเป๋าทั้งหมด', { exact: true }).locator('..')).toContainText(lines.wallets)
    const cards = sheet.getByText('− บิลบัตรที่ยังไม่จ่าย', { exact: true })
    if (lines.cards) await expect(cards.locator('..')).toContainText(lines.cards)
    else await expect(cards).toHaveCount(0)
    const recurring = sheet.getByText('− สินเชื่อและจ่ายประจำที่ยังไม่จ่ายเดือนนี้', { exact: true })
    if (lines.recurring) await expect(recurring.locator('..')).toContainText(lines.recurring)
    else await expect(recurring).toHaveCount(0)
    await sheet.getByRole('button', { name: 'ปิด', exact: true }).click()
    await expect(sheet).toBeHidden()
  }

  // "Paid the bill?" row (JJ-52) --------------------------------------------

  private billAsk = () => this.page.getByText(/จ่ายแล้วหรือยัง\?$/)

  async expectBillAsk(text: string | null) {
    if (text === null) await expect(this.billAsk()).toHaveCount(0)
    else await expect(this.billAsk()).toHaveText(text)
  }

  async payBillInFull() {
    await this.page.getByRole('button', { name: 'จ่ายเต็มบิลแล้ว', exact: true }).click()
  }

  async openBillFromAsk() {
    await this.page.getByRole('button', { name: 'จ่ายไม่เต็ม / ดูบิล ›', exact: true }).click()
  }

  /** The toast at the top, and its "ยกเลิก" button. */
  async expectToast(text: string) {
    await expect(this.page.getByRole('status').filter({ hasText: text })).toBeVisible()
  }

  async undoToast() {
    await this.page.getByRole('status').getByRole('button', { name: 'ยกเลิก', exact: true }).click()
  }

  /** A note line under a bubble, e.g. "บิล ธ.ค. จ่ายครบแล้ว · …". */
  async expectNote(text: string, shown = true) {
    await expect(this.page.getByText(text, { exact: true })).toHaveCount(shown ? 1 : 0)
  }

  // Bubble ------------------------------------------------------------------

  async expectLogged(title: string, amount: string) {
    await expect(this.item(title, amount)).toBeVisible()
  }

  /** The category badge of a logged item, e.g. `expectCategory('ทรายแมว', 'สัตว์เลี้ยง')`. */
  async expectCategory(title: string, category: string) {
    await expect(this.page.getByRole('button', { name: new RegExp(`^แก้ไขหรือลบ ${title} `) })).toContainText(category)
  }

  async expectNotLogged(title: string) {
    await expect(this.page.getByRole('button', { name: new RegExp(`^แก้ไขหรือลบ ${title} `) })).toHaveCount(0)
  }

  async expectPaidFrom(wallet: string, balanceAfter: string) {
    await expect(this.walletLine('จ่ายจาก', wallet)).toContainText(`เหลือ ${balanceAfter}`)
  }

  async expectPaidInto(wallet: string, balanceAfter: string) {
    await expect(this.walletLine('เข้า', wallet)).toContainText(`เหลือ ${balanceAfter}`)
  }

  // Edit sheet --------------------------------------------------------------

  async open(title: string, amount: string) {
    await this.item(title, amount).click()
    await expect(this.sheet()).toBeVisible()
  }

  async deleteOpenItem() {
    await this.sheet().getByRole('button', { name: 'ลบ', exact: true }).click()
    await this.page.getByRole('alertdialog').getByRole('button', { name: 'ลบเลย' }).click()
    await expect(this.sheet()).toBeHidden()
  }

  /** The "− จ่าย / + รับ" switch under the last bubble. */
  async switchTo(direction: '− จ่าย' | '+ รับ') {
    await this.page.getByRole('group', { name: 'ประเภทรายการ' }).getByRole('button', { name: direction }).click()
  }

  /** A chip of the "จ่ายด้วย" row in the open edit sheet, e.g. "บัตรลบทดสอบ (ลบแล้ว)". */
  editPayChip(label: string): Locator {
    return this.sheet().getByRole('group', { name: 'จ่ายด้วย' }).getByRole('button', { name: label })
  }

  async saveEdit() {
    await this.sheet().getByRole('button', { name: 'บันทึกการแก้ไข' }).click()
    await expect(this.sheet()).toBeHidden()
  }

  /** Any text in the chat feed, e.g. the "(ลบแล้ว)" note of a deleted card or account. */
  async expectFeedText(text: string | RegExp) {
    await expect(this.page.getByText(text).first()).toBeVisible()
  }
}
