import { expect, type Locator, type Page } from '@playwright/test'
import { Nav } from './nav'

/** "บัญชีของฉัน" tab, sub-tab "ลงทุน": investment portfolios, their form and the buy / sell sheet (TransferSheet). */
export class Accounts {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  async open() {
    await new Nav(this.page).toAccounts()
    await this.page.getByRole('tab', { name: 'ลงทุน' }).click()
  }

  /** The "แก้ไข <name>" button of a portfolio row; its text holds the name and the value. */
  portfolio(name: string): Locator {
    return this.page.getByRole('button', { name: `แก้ไข ${name}` })
  }

  async add(portfolio: { name: string; value: number }) {
    await this.page.getByRole('button', { name: 'เพิ่มพอร์ตลงทุน' }).click()
    const form = this.page.getByRole('dialog', { name: 'เพิ่มพอร์ตลงทุน' })
    await form.getByLabel('ชื่อ', { exact: true }).fill(portfolio.name)
    await form.getByLabel('มูลค่าพอร์ต (บาท)').fill(String(portfolio.value))
    await form.getByRole('button', { name: 'เพิ่มพอร์ต' }).click()
    await expect(form).toBeHidden()
  }

  /** Edit the value from the row's "แก้มูลค่า" button. */
  async setValue(name: string, value: number) {
    await this.portfolio(name).click()
    const form = this.page.getByRole('dialog', { name: 'แก้ไขพอร์ต / มูลค่า' })
    await form.getByLabel('มูลค่าพอร์ต (บาท)').fill(String(value))
    await form.getByRole('button', { name: 'บันทึก', exact: true }).click()
    await expect(form).toBeHidden()
  }

  /** "ซื้อเพิ่ม" under the portfolio: records a deposit of `amount` from the default wallet. */
  async buyMore(name: string, amount: number) {
    await this.portfolio(name).locator('xpath=..').getByRole('button', { name: 'ซื้อเพิ่ม' }).click()
    const sheet = this.page.getByRole('dialog', { name: 'ซื้อเพิ่ม' })
    await sheet.getByLabel('จำนวนเงิน (บาท)').fill(String(amount))
    await sheet.getByRole('button', { name: 'บันทึกการซื้อ' }).click()
    await expect(sheet).toBeHidden()
  }

  async expectValue(name: string, value: string) {
    await expect(this.portfolio(name)).toContainText(value)
  }
}
