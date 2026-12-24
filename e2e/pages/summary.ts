import { expect, type Page } from '@playwright/test'
import { Nav } from './nav'

/** The "สรุปรายเดือน" tab (src/features/monthly-summary): header totals, category breakdown. */
export class Summary {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  async open() {
    await new Nav(this.page).toSummary()
    await expect(this.page.getByText('ธ.ค. 2569')).toBeVisible()
  }

  /** A header box by its label, e.g. `expectTotal('เงินเข้า', baht(30000))`. */
  async expectTotal(label: string, amount: string) {
    await expect(this.page.getByText(label, { exact: true }).first().locator('..')).toContainText(amount)
  }

  /** A row of "ใช้จ่ายตามหมวด": the category and its total. */
  async expectCategory(label: string, amount: string) {
    // The list under the chart: "อาหาร 1 รายการ · 16.7% ของรายจ่าย ฿40". `.last()` is the innermost box that holds all of it.
    const row = this.page.locator('div').filter({ hasText: new RegExp(`^${label}\\d+ รายการ.*ของรายจ่าย${amount}$`) }).last()
    await expect(row).toBeVisible()
  }

  /** The "สรุปบัตรทุกใบ" line, e.g. `expectCardBill(baht(3000))`. */
  async expectCardBill(amount: string) {
    await expect(this.page.getByText(`บิลที่ยังต้องจ่าย ${amount}`)).toBeVisible()
  }
}
