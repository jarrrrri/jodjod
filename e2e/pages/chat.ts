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

  /** The big number: balance of the wallet picked in "จ่ายจาก". */
  async expectBalance(wallet: string, amount: string) {
    // Label and number sit in one block; the label names the wallet so a wrong wallet fails here.
    const block = this.page.getByText(`คงเหลือใน ${wallet}`, { exact: true }).locator('..')
    await expect(block).toContainText(amount)
  }

  async expectTotal(amount: string) {
    await expect(this.page.getByText('ทุกกระเป๋ารวม', { exact: true }).locator('..')).toContainText(amount)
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
}
