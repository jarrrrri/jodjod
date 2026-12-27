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
    await form.getByLabel('วันสรุปยอด').fill(String(card.statementDay))
    await form.getByLabel('วันครบกำหนด').fill(String(card.dueDay))
    await form.getByRole('button', { name: 'บันทึกบัตร' }).click()
    await expect(form).toBeHidden()
    // JJ-152: the bank-update sheet opens next; type "used" there or skip it.
    const sheet = this.bankSheet()
    await expect(sheet).toContainText('บันทึกบัตรแล้ว · กรอกยอดตอนนี้จากแอปธนาคาร')
    if (card.balance !== undefined) {
      await sheet.getByLabel('ใช้ไป (Credit used)').fill(String(card.balance))
      await sheet.getByRole('button', { name: 'บันทึกยอด', exact: true }).click()
    } else {
      await sheet.getByRole('button', { name: 'ข้ามไปก่อน กรอกทีหลังได้' }).click()
    }
    await expect(sheet).toBeHidden()
  }

  /** JJ-152: "อัปเดตยอดจากแอปธนาคาร". */
  bankSheet() {
    return this.page.getByRole('dialog', { name: 'อัปเดตยอดจากแอปธนาคาร' })
  }

  private limitBox = () => this.page.getByRole('region', { name: 'วงเงิน', exact: true })

  /** Select a card in the carousel by its name (the "ดูรายละเอียดบัตร X" button). */
  async select(name: string) {
    await this.page.getByRole('button', { name: `ดูรายละเอียดบัตร ${name}` }).click()
  }

  async expectCardCount(n: number) {
    await expect(this.page.getByText(`บัตรเครดิต ${n} ใบ`, { exact: true })).toBeVisible()
  }

  /** The limit box of the selected card (JJ-152), e.g. `expectLimit('วงเงิน', 50000, 44000)` or `('วงเงินร่วม', 80000, 68000)`. */
  async expectLimit(word: 'วงเงิน' | 'วงเงินร่วม', limit: string, free: string) {
    const box = this.limitBox()
    await expect(box).toContainText(word === 'วงเงินร่วม' ? /วงเงินร่วม \(\d+ ใบ\)/ : word)
    await expect(box).toContainText(limit)
    await expect(box).toContainText(new RegExp(`วงเงินคงเหลือ\\s*${free.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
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

  // Bank-update sheet (JJ-152) -----------------------------------------------------

  /** "แก้ไขยอด" on the limit box: type the bill total (and the minimum if given) and save. */
  async editBill(total: number, minimum?: number) {
    await this.openBankSheet()
    const sheet = this.bankSheet()
    await sheet.getByLabel('ยอดบิลเต็มจำนวน').fill(String(total))
    if (minimum !== undefined) await sheet.getByLabel('ขั้นต่ำ (ไม่บังคับ)').fill(String(minimum))
    await sheet.getByRole('button', { name: 'บันทึกยอด', exact: true }).click()
    await expect(sheet).toBeHidden()
  }

  async openBankSheet() {
    await this.limitBox().getByRole('button', { name: 'แก้ไขยอด' }).click()
    await expect(this.bankSheet()).toBeVisible()
  }

  async expectToast(text: string) {
    await expect(this.page.getByRole('status').filter({ hasText: text })).toBeVisible()
  }

  /** Reload the page (the seeded data stays), then back to this tab. */
  async reload() {
    await this.page.reload()
    await this.open()
  }

  /** The limit box of the selected card as text, to compare before and after. */
  async limitLine() {
    const box = this.limitBox()
    await expect(box).toBeVisible()
    return (await box.innerText()).replace(/\s+/g, ' ').trim()
  }

  // Edit the card (CardForm) ------------------------------------------------------

  async openEditCard() {
    await this.page.getByRole('button', { name: 'แก้ไขบัตร', exact: true }).click()
    await expect(this.cardForm()).toBeVisible()
  }

  /** The switch "ยอดใช้ไปนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด" in the bank-update sheet (JJ-152). */
  holdsFutureSwitch() {
    return this.bankSheet().getByRole('switch', { name: 'ยอดใช้ไปนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด' })
  }

  usedField() {
    return this.bankSheet().getByLabel('ใช้ไป (Credit used)')
  }

  async saveBankSheet() {
    await this.bankSheet().getByRole('button', { name: 'บันทึกยอด', exact: true }).click()
    await expect(this.bankSheet()).toBeHidden()
  }

  async saveCardForm() {
    await this.cardForm().getByRole('button', { name: 'บันทึกการแก้ไข' }).click()
    await expect(this.cardForm()).toBeHidden()
  }

  // Billing cycle (JJ-51): top box, carousel, bill and this-cycle sections -------------

  private topBox = () => this.page.getByRole('region', { name: 'บิลที่ยังต้องจ่าย', exact: true })
  private bill = () => this.page.getByRole('region', { name: 'บิลล่าสุด', exact: true })
  private thisCycle = () => this.page.getByRole('region', { name: 'ยอดรูดรอบนี้', exact: true })
  private carouselCard = (name: string) => this.page.getByRole('button', { name: `ดูรายละเอียดบัตร ${name}` })

  /** Top box: the total of every unpaid bill (cards + loans) and the line "ครบถัดไป 23 ธ.ค." / "ครบกำหนด 23 ธ.ค.". */
  async expectToPay(total: string, dueLine?: string) {
    await expect(this.topBox()).toContainText('บิลที่ยังต้องจ่าย (บัตร + สินเชื่อ)')
    await expect(this.topBox()).toContainText(total)
    if (dueLine) await expect(this.topBox()).toContainText(dueLine)
  }

  async expectNothingToPay() {
    await expect(this.topBox()).toHaveText('ไม่มีบิลที่ยังต้องจ่าย')
  }

  /** The bill label on a carousel card, e.g. "จ่าย ~฿10,000", "จ่ายครบแล้ว", "ยังไม่มีบิล". */
  async expectCarousel(name: string, text: string) {
    await expect(this.carouselCard(name)).toContainText(text)
  }

  async expectCarouselNot(name: string, text: string) {
    await expect(this.carouselCard(name)).not.toContainText(text)
  }

  /** Text inside the 🧾 "บิลล่าสุด" section (several fragments allowed). */
  async expectBill(...texts: (string | RegExp)[]) {
    for (const t of texts) await expect(this.bill()).toContainText(t)
  }

  async expectNoBillText(text: string | RegExp) {
    await expect(this.bill()).not.toContainText(text)
  }

  /** Text inside the 🛒 "ยอดรูดรอบนี้" section. */
  async expectThisCycle(...texts: (string | RegExp)[]) {
    for (const t of texts) await expect(this.thisCycle()).toContainText(t)
  }

  /** Nothing on the card detail or carousel uses a red style (money rule 5: past due is grey). */
  async expectNoRedBill() {
    await expect(this.topBox().locator('[class*="rose-"], [class*="red-"]')).toHaveCount(0)
    await expect(this.bill().locator('[class*="rose-"], [class*="red-"]')).toHaveCount(0)
  }

  /** "ยอดนี้คำนวณจาก": open it and read the rows. */
  async openBillSource() {
    await this.page.getByRole('button', { name: 'ยอดนี้คำนวณจาก' }).click()
    await expect(this.billSource()).toBeVisible()
  }

  billSource() {
    return this.page.getByRole('region', { name: 'ที่มาของยอดบิล' })
  }

  /** The "ชำระบิล" button exists or not. */
  payButton() {
    return this.page.getByRole('button', { name: 'ชำระบิล', exact: true })
  }

  /** The pay sheet radio by its title, e.g. "ตามยอด (เต็มจำนวน)", "ขั้นต่ำ", "ระบุเอง". */
  payOption(label: string) {
    return this.page.getByRole('dialog', { name: 'ชำระบิลบัตร' }).getByRole('radio', { name: new RegExp(`^${label}`) })
  }

  /** "ระบุเอง" in the open pay sheet: type the amount and confirm. */
  async payCustom(amount: number) {
    await this.payOption('ระบุเอง').click()
    await this.page.getByRole('dialog', { name: 'ชำระบิลบัตร' }).getByLabel('ยอดที่จะชำระ (บาท)').fill(String(amount))
    await this.confirmPay(`฿${amount.toLocaleString('en-US')}`)
  }

  /** Open the limit line's details (CD-15). */
  async openLimitDetails() {
    await this.limitBox().getByRole('button', { name: 'ดูว่าใช้ไปกับอะไร' }).click()
    await expect(this.limitParts()).toBeVisible()
  }

  limitParts() {
    return this.page.getByRole('list', { name: 'ใช้ไปแบ่งเป็น' })
  }

  /** "ลบบัตร" > "ยืนยัน ลบบัตร" for the selected card. */
  async deleteSelected() {
    await this.page.getByRole('button', { name: 'ลบบัตร', exact: true }).click()
    await this.page.getByRole('button', { name: 'ยืนยัน ลบบัตร' }).click()
  }

  /** The no-bill link opens the bill form with both fields empty (CD-10). */
  async openBillFormFromNoBill() {
    await this.page.getByRole('button', { name: /^มีบิลที่ยังไม่ได้จ่ายอยู่/ }).click()
    return this.page.getByRole('dialog', { name: 'อัปเดตยอดจากแอปธนาคาร' })
  }

  // Delete a card (JJ-82, JJ-97 pop-up, JJ-100 multi-delete) -------------------------------

  /** The delete pop-up: "ลบบัตร X?". */
  deletePopup(name: string) {
    return this.page.getByRole('alertdialog', { name: `ลบบัตร ${name}?` })
  }

  /** Tap "ลบบัตร" on the selected card; the pop-up opens. */
  async openDelete(name: string) {
    await this.page.getByRole('button', { name: 'ลบบัตร', exact: true }).click()
    await expect(this.deletePopup(name)).toBeVisible()
  }

  /** A line of the pop-up: `stays` = green ✓ ("ยังอยู่"), otherwise red ✕ ("จะถูกลบ"). */
  async expectPopupLine(name: string, stays: boolean, text: string | RegExp) {
    const lines = this.deletePopup(name).getByRole('listitem')
    await expect(lines.filter({ hasText: text })).toContainText(stays ? 'ยังอยู่:' : 'จะถูกลบ:')
  }

  async expectPopupLineCount(name: string, n: number) {
    await expect(this.deletePopup(name).getByRole('listitem')).toHaveCount(n)
  }

  popupButton(name: string, label: string | RegExp) {
    return this.deletePopup(name).getByRole('button', { name: label })
  }

  async confirmDeletePopup(name: string) {
    await this.popupButton(name, 'ยืนยัน ลบบัตร').click()
    await expect(this.deletePopup(name)).toBeHidden()
  }

  async expectNoCard(name: string) {
    await expect(this.carouselCard(name)).toHaveCount(0)
  }

  /** Pop-up > "ดูรายการที่ผูกกับบัตรนี้ (n)": the full-screen list. */
  async openLinked(name: string, count: number) {
    await this.popupButton(name, `ดูรายการที่ผูกกับบัตรนี้ (${count})`).click()
    await expect(this.linkedPage(name)).toBeVisible()
  }

  linkedPage(name: string) {
    return this.page.getByRole('dialog', { name: `รายการที่ผูกกับบัตร ${name}` })
  }

  /** The list header "{n} รายการ · รวม {sum}". */
  async expectLinkedHeader(name: string, count: number, sum: string) {
    await expect(this.linkedPage(name)).toContainText(`${count} รายการ · รวม ${sum}`)
  }

  linkedRow(name: string, title: string) {
    return this.linkedPage(name).getByRole('button', { name: new RegExp(`^${title}`) })
  }

  /** Row titles of the list, top to bottom. */
  async linkedTitles(name: string) {
    return this.linkedPage(name).locator('li button span.break-words').allInnerTexts()
  }

  linkedButton(name: string, label: string) {
    return this.linkedPage(name).getByRole('button', { name: label, exact: true })
  }

  /** In select mode every row is a checkbox. */
  linkedChecks(name: string) {
    return this.linkedPage(name).getByRole('checkbox')
  }

  async tickRow(name: string, title: string) {
    await this.linkedPage(name).getByRole('checkbox', { name: new RegExp(`^${title}`) }).click()
  }

  async expectTicked(name: string, n: number) {
    await expect(this.linkedPage(name).getByRole('checkbox', { checked: true })).toHaveCount(n)
  }

  async expectLinkedText(name: string, text: string | RegExp) {
    await expect(this.linkedPage(name)).toContainText(text)
  }

  /** The confirm "ลบ n รายการ?" over the list. */
  confirmDialog(n: number) {
    return this.page.getByRole('alertdialog', { name: `ลบ ${n} รายการ?` })
  }
}
