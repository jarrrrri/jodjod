import { expect, type Locator, type Page } from '@playwright/test'
import { Nav } from './nav'

/** "บัญชีของฉัน" tab, sub-tab "กระเป๋าเงิน": the wallet list, wallet details, the add/edit form, transfers and delete. */
export class Wallets {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  async open() {
    await new Nav(this.page).toAccounts()
    await this.page.getByRole('tab', { name: 'กระเป๋าเงิน' }).click()
  }

  /** A wallet's row in the list (the button that expands it). */
  row(name: string): Locator {
    return this.page.locator('button[aria-expanded]').filter({ hasText: name })
  }

  private form = () => this.page.getByRole('dialog', { name: /^(เพิ่มบัญชี \/ วอลเล็ต|แก้ไขบัญชี)$/ })

  // List ------------------------------------------------------------------

  async add(wallet: { name: string; balance?: number; kind?: 'บัญชีธนาคาร' | 'e-Wallet' | 'เงินสด' | 'บัญชีเงินเก็บ' }) {
    await this.page.getByRole('button', { name: 'เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด' }).click()
    const form = this.form()
    if (wallet.kind) await form.getByRole('group', { name: 'ประเภท' }).getByRole('button', { name: new RegExp(`^${wallet.kind}`) }).click()
    await form.getByLabel('ชื่อกระเป๋า').fill(wallet.name)
    if (wallet.balance !== undefined) await form.getByLabel('ยอดเงินตอนนี้ (บาท)').fill(String(wallet.balance))
    await form.getByRole('button', { name: 'เพิ่มกระเป๋า' }).click()
    await expect(form).toBeHidden()
  }

  /** The row shows the wallet with its balance, e.g. `expectWallet('ออมสิน', baht(500))` (rows print the balance signed). */
  async expectWallet(name: string, balance: string) {
    await expect(this.row(name)).toContainText(balance)
  }

  async expectNoWallet(name: string) {
    await expect(this.row(name)).toHaveCount(0)
  }

  // Transfer between wallets -------------------------------------------------

  /** Expand the row, tap "โอน", pick the target wallet, type the amount and save. */
  async transfer(from: string, to: string, amount: number) {
    await this.row(from).click()
    await this.page.getByRole('button', { name: 'โอน', exact: true }).click()
    const sheet = this.page.getByRole('dialog', { name: new RegExp('โอน') })
    await sheet.getByRole('radio', { name: new RegExp(to) }).click()
    await sheet.getByLabel('จำนวนเงิน (บาท)').fill(String(amount))
    await sheet.getByRole('button', { name: /^โอน.*฿/ }).click()
    await expect(sheet).toBeHidden()
  }

  // Details -----------------------------------------------------------------

  async openDetail(name: string) {
    await this.row(name).click()
    await this.page.getByRole('button', { name: 'ดูรายละเอียดทั้งหมด' }).click()
    await expect(this.page.getByRole('heading', { level: 1, name })).toBeVisible()
  }

  async rename(oldName: string, newName: string) {
    await this.page.getByRole('button', { name: `แก้ไขบัญชี ${oldName}` }).click()
    const form = this.form()
    await form.getByLabel('ชื่อกระเป๋า').fill(newName)
    await form.getByRole('button', { name: 'บันทึกการแก้ไข' }).click()
    await expect(form).toBeHidden()
  }

  /** In the edit form: show or hide the wallet among the "จ่ายจาก" chips of the chat. */
  async showInChat(name: string, on: boolean) {
    await this.page.getByRole('button', { name: `แก้ไขบัญชี ${name}` }).click()
    const form = this.form()
    const toggle = form.getByRole('switch', { name: /แสดงในปุ่ม/ })
    if ((await toggle.getAttribute('aria-checked')) !== String(on)) await toggle.click()
    await form.getByRole('button', { name: 'บันทึกการแก้ไข' }).click()
    await expect(form).toBeHidden()
  }

  // Default wallet (JJ-39) -------------------------------------------------

  private primaryBox = () => this.form().getByRole('checkbox', { name: /ตั้งเป็นบัญชีหลัก/ })

  /** In the edit form of `name`: tick "ตั้งเป็นบัญชีหลัก" and save. */
  async makePrimary(name: string) {
    await this.page.getByRole('button', { name: `แก้ไขบัญชี ${name}` }).click()
    await this.primaryBox().check()
    await this.form().getByRole('button', { name: 'บันทึกการแก้ไข' }).click()
    await expect(this.form()).toBeHidden()
  }

  /** Opens the edit form of the wallet and checks the checkbox is ticked, disabled and has the hint; then closes the form. */
  async expectPrimaryLocked(name: string) {
    await this.page.getByRole('button', { name: `แก้ไขบัญชี ${name}` }).click()
    await expect(this.primaryBox()).toBeChecked()
    await expect(this.primaryBox()).toBeDisabled()
    await expect(this.form().getByText(/เป็นบัญชีหลักอยู่/)).toBeVisible()
    await this.page.keyboard.press('Escape')
    await expect(this.form()).toBeHidden()
  }

  /** Add form with the primary box ticked. */
  async addAsPrimary(name: string) {
    await this.page.getByRole('button', { name: 'เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด' }).click()
    const form = this.form()
    await form.getByLabel('ชื่อกระเป๋า').fill(name)
    await this.primaryBox().check()
    await form.getByRole('button', { name: 'เพิ่มกระเป๋า' }).click()
    await expect(form).toBeHidden()
  }

  /** Only `name` carries the "บัญชีหลัก" badge in the list, and it is the first row. */
  async expectPrimary(name: string) {
    await expect(this.page.locator('button[aria-expanded]').first()).toContainText(name)
    await expect(this.page.locator('button[aria-expanded]').filter({ has: this.page.getByText('บัญชีหลัก', { exact: true }) })).toHaveCount(1)
    await expect(this.row(name).getByText('บัญชีหลัก', { exact: true })).toBeVisible()
  }

  async expectDetailTitle(name: string) {
    await expect(this.page.getByRole('heading', { level: 1, name })).toBeVisible()
  }

  /** Delete from the details page: tap "ลบ" and confirm in the sheet. The wallet is archived, not erased. */
  async deleteFromDetail(name: string) {
    await this.page.getByRole('button', { name: `ลบบัญชี ${name}` }).click()
    await this.page.getByRole('dialog', { name: `ลบ “${name}” ?` }).getByRole('button', { name: 'ลบบัญชี' }).click()
  }

  /** JJ-37: the only wallet left cannot be deleted: the button is disabled and says why. */
  async expectDeleteBlocked(name: string) {
    await expect(this.page.getByRole('button', { name: `ลบบัญชี ${name}` })).toBeDisabled()
    await expect(this.page.getByText('ต้องมีอย่างน้อยหนึ่งบัญชี')).toBeVisible()
  }

  async expectDeleteAllowed(name: string) {
    await expect(this.page.getByRole('button', { name: `ลบบัญชี ${name}` })).toBeEnabled()
  }

  /** The delete sheet of the open details page (before confirming): its text, e.g. the "มี 1 รายการผูกกับบัญชีนี้" line. */
  async openDeleteSheet(name: string) {
    await this.page.getByRole('button', { name: `ลบบัญชี ${name}` }).click()
    await expect(this.page.getByRole('dialog', { name: `ลบ “${name}” ?` })).toBeVisible()
  }

  async expectDeleteSheetText(name: string, text: string) {
    await expect(this.page.getByRole('dialog', { name: `ลบ “${name}” ?` })).toContainText(text)
  }

  async confirmDeleteSheet(name: string) {
    await this.page.getByRole('dialog', { name: `ลบ “${name}” ?` }).getByRole('button', { name: 'ลบบัญชี' }).click()
  }
}
