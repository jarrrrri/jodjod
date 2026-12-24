import { expect, type Page } from '@playwright/test'
import { Nav } from './nav'

/** "บัญชีของฉัน" tab, sub-tab "บัตร & สินเชื่อ": credit cards (src/features/cards-and-debt) and, in the same tab, loans. */
export class Cards {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  async open() {
    await new Nav(this.page).toAccounts()
    await this.page.getByRole('tab', { name: 'บัตร & สินเชื่อ' }).click()
  }

  private cardForm = () => this.page.getByRole('dialog', { name: /^(เพิ่มบัตรเครดิต|แก้ไขบัตร)$/ })

  /** "เพิ่มบัตร & สินเชื่อ" > "บัตรเครดิต", fill the form and save. */
  async add(card: { bank?: string; name: string; last4: string; limit: number; balance?: number; statementDay: number; dueDay: number }) {
    await this.page.getByRole('button', { name: 'เพิ่มบัตร & สินเชื่อ' }).click()
    await this.page.getByRole('button', { name: /^บัตรเครดิต/ }).click()
    const form = this.cardForm()
    await form.getByRole('button', { name: card.bank ?? 'KBank', exact: true }).click()
    await form.getByLabel('ชื่อบัตร / รุ่นบัตร').fill(card.name)
    await form.getByLabel('เลข 4 หลักท้าย').fill(card.last4)
    await form.getByLabel('วงเงิน (บาท)').fill(String(card.limit))
    if (card.balance !== undefined) await form.getByLabel('ยอดที่ใช้ไป').fill(String(card.balance))
    await form.getByLabel('วันสรุปยอด').fill(String(card.statementDay))
    await form.getByLabel('วันครบกำหนด').fill(String(card.dueDay))
    await form.getByRole('button', { name: 'บันทึกบัตร' }).click()
    await expect(form).toBeHidden()
  }

  /** Select a card in the carousel by its name (the "ดูรายละเอียดบัตร X" button). */
  async select(name: string) {
    await this.page.getByRole('button', { name: `ดูรายละเอียดบัตร ${name}` }).click()
  }

  async expectCardCount(n: number) {
    await expect(this.page.getByText(`บัตรเครดิต ${n} ใบ`, { exact: true })).toBeVisible()
  }

  /** The limit line of the selected card, e.g. `expectLimit('วงเงิน', 50000, 44000)` or `('วงเงินร่วม', 80000, 68000)`. */
  async expectLimit(word: 'วงเงิน' | 'วงเงินร่วม', limit: string, free: string) {
    const text = `${word} ${limit} · วงเงินว่าง ${free}`
    await expect(this.page.getByRole('button', { name: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*ดูรายละเอียด$`) })).toBeVisible()
  }

  // Pay the bill (PaySheet) ---------------------------------------------------

  async openPay() {
    await this.page.getByRole('button', { name: 'ชำระบิล', exact: true }).click()
    await expect(this.paySheet()).toBeVisible()
  }

  private paySheet = () => this.page.getByRole('dialog', { name: 'ชำระบิลบัตร' })

  /** Full amount ("ตามยอด") is the default; confirm with the button that names the amount. */
  async confirmPay(amount: string) {
    await this.paySheet().getByRole('button', { name: `ยืนยันชำระ ${amount}` }).click()
    await expect(this.paySheet()).toBeHidden()
  }

  /** The 🧾 line of the selected card, e.g. "จ่ายครบแล้ว". */
  async expectBillText(text: string | RegExp) {
    await expect(this.page.getByRole('region', { name: 'บิลล่าสุด' })).toContainText(text)
  }
}
