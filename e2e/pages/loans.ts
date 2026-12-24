import { expect, type Page } from '@playwright/test'
import { Cards } from './cards'
import { Nav } from './nav'

/** Loans: "บัญชีของฉัน" > "บัตร & สินเชื่อ" > "สินเชื่อ" (LoanSheets) and the payoff order on the "เป้าหมาย" tab. */
export class Loans {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  async open() {
    await new Cards(this.page).open()
    await this.page.getByRole('tab', { name: /^สินเชื่อ/ }).click()
  }

  private form = () => this.page.getByRole('dialog', { name: /^(เพิ่มสินเชื่อ|แก้ไขสินเชื่อ)$/ })

  async add(loan: { name: string; balance: number; monthly: number; dueDay: number }) {
    await this.page.getByRole('button', { name: 'เพิ่มบัตร & สินเชื่อ' }).click()
    await this.page.getByRole('button', { name: /^สินเชื่อ/ }).click()
    const form = this.form()
    await form.getByLabel('ชื่อเรียก').fill(loan.name)
    await form.getByLabel('เงินต้นคงเหลือ (บาท)').fill(String(loan.balance))
    await form.getByLabel('ค่างวด / เดือน').fill(String(loan.monthly))
    await form.getByLabel('ตัดงวดทุกวันที่').fill(String(loan.dueDay))
    await form.getByRole('button', { name: 'เพิ่มสินเชื่อ' }).click()
    await expect(form).toBeHidden()
  }

  async expectLoan(name: string, balance: string) {
    const row = this.page.getByRole('region', { name: 'สินเชื่อ' }).filter({ hasText: name })
    await expect(row).toContainText(balance)
  }

  /** "ลำดับการปิดหนี้ที่แนะนำ" on the เป้าหมาย tab: rows are numbered in order. */
  async expectPayoffOrder(names: string[]) {
    await new Nav(this.page).toGoals()
    const order = this.page.getByRole('region', { name: 'ลำดับการปิดหนี้ที่แนะนำ' })
    for (const [i, name] of names.entries()) await expect(order).toContainText(new RegExp(`${i + 1}\\s*${name}`))
  }
}
