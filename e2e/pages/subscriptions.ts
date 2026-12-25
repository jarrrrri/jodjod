import { expect, type Page } from '@playwright/test'
import { Nav } from './nav'

/** Recurring items ("รายการประจำ", src/features/subscriptions), opened from the "บัญชีของฉัน" tab. */
export class Subscriptions {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  async open() {
    await new Nav(this.page).toAccounts()
    await this.page.getByRole('tab', { name: 'กระเป๋าเงิน' }).click()
    await this.page.getByRole('button', { name: /^รายการประจำ/ }).click()
    await expect(this.page.getByRole('heading', { name: 'รายการประจำ' })).toBeVisible()
  }

  /** An expense paid from the default wallet (the "จ่ายด้วย" default), saved with "บันทึกอัตโนมัติ" on. */
  async addExpense(item: { name: string; amount: number; day: number }) {
    await this.page.getByRole('button', { name: 'เพิ่ม', exact: true }).click()
    const form = this.page.getByRole('dialog', { name: 'เพิ่มรายการประจำ' })
    await form.getByLabel('ชื่อรายการ').fill(item.name)
    await form.getByLabel('ยอดต่อเดือน (บาท)').fill(String(item.amount))
    await form.getByLabel('ตัดเงินทุกวันที่').fill(String(item.day))
    await form.getByRole('button', { name: 'เพิ่มรายการประจำ' }).click()
    await expect(form).toBeHidden()
  }

  async expectItem(name: string, amount: string) {
    await expect(this.page.getByRole('button', { name: new RegExp(name) }).filter({ hasText: amount })).toBeVisible()
  }

  async expectNoItem(name: string) {
    await expect(this.page.getByRole('button', { name: new RegExp(name) })).toHaveCount(0)
  }
}
