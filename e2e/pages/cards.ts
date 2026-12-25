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

  // Edit the latest bill (BillForm, JJ-141) ---------------------------------------

  /** "แก้ยอดบิล" on 🧾: type the total (and the minimum if given) and save. */
  async editBill(total: number, minimum?: number) {
    await this.page.getByRole('button', { name: 'แก้ยอดบิล', exact: true }).click()
    const sheet = this.page.getByRole('dialog', { name: 'แก้ยอดบิลล่าสุด' })
    await sheet.getByLabel('ยอดบิลเต็มจำนวน').fill(String(total))
    if (minimum !== undefined) await sheet.getByLabel('ขั้นต่ำ (ไม่บังคับ)').fill(String(minimum))
    await sheet.getByRole('button', { name: 'บันทึกยอดบิล' }).click()
    await expect(sheet).toBeHidden()
  }

  async expectToast(text: string) {
    await expect(this.page.getByRole('status').filter({ hasText: text })).toBeVisible()
  }

  /** Reload the page (the seeded data stays), then back to this tab. */
  async reload() {
    await this.page.reload()
    await this.open()
  }

  /** The "วงเงิน ... · วงเงินว่าง ..." line of the selected card as text, to compare before and after. */
  async limitLine() {
    const line = this.page.getByRole('button', { name: /^(วงเงิน|วงเงินร่วม) .*วงเงินว่าง .*ดูรายละเอียด$/ })
    await expect(line).toBeVisible()
    return (await line.innerText()).replace(/\s+/g, ' ').trim()
  }

  // Edit the card (CardForm) ------------------------------------------------------

  async openEditCard() {
    await this.page.getByRole('button', { name: 'แก้ไขบัตร', exact: true }).click()
    await expect(this.cardForm()).toBeVisible()
  }

  /** The switch "ยอดนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด" in the edit form. */
  holdsFutureSwitch() {
    return this.cardForm().getByRole('switch', { name: 'ยอดนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด' })
  }

  usedField() {
    return this.cardForm().getByLabel('ยอดที่ใช้ไป')
  }

  async saveCardForm() {
    await this.cardForm().getByRole('button', { name: 'บันทึกการแก้ไข' }).click()
    await expect(this.cardForm()).toBeHidden()
  }
}
