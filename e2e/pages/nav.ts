import { expect, type Page } from '@playwright/test'

/** The bottom tab bar (TABS in src/App.tsx). */
export class Nav {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  private bar = () => this.page.getByRole('navigation', { name: 'เมนูหลัก' })
  private tab = (label: string) => this.bar().getByRole('button', { name: label })

  async toChat() {
    await this.select('แชทจดบันทึก')
  }
  async toSummary() {
    await this.select('สรุปรายเดือน')
  }
  async toAccounts() {
    await this.select('บัญชีของฉัน')
  }
  async toGoals() {
    await this.select('เป้าหมาย')
  }

  private async select(label: string) {
    await this.tab(label).click()
    await expect(this.tab(label)).toHaveAttribute('aria-current', 'page')
  }

  /** The tab shown now, e.g. after a button in another tab moved there. */
  async expectCurrent(label: 'แชทจดบันทึก' | 'สรุปรายเดือน' | 'บัญชีของฉัน') {
    await expect(this.tab(label)).toHaveAttribute('aria-current', 'page')
  }

  /** Every tab shows; used by the smoke test. */
  async expectAllTabs() {
    for (const label of ['แชทจดบันทึก', 'สรุปรายเดือน', 'บัญชีของฉัน', 'เป้าหมาย']) await expect(this.tab(label)).toBeVisible()
  }
}
