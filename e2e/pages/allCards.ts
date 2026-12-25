import { expect, type Page } from '@playwright/test'

/** "สรุปบัตรทุกใบ" (JJ-54): opened from the monthly summary button. Sections (ก)..(จ) are regions named by their title. */
export class AllCards {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  /** The section by its title: "บิลที่ยังต้องจ่าย" (ก), "ยอดใช้แยกตามการตัดเงิน" (ข), "ต้องจ่ายวันไหน" (ค), "ตัดยอดรอบถัดไป" (ง), "แต่ละใบใช้ไปเท่าไหร่เดือนนี้/เดือนนั้น" (จ). */
  section(title: string) {
    return this.page.getByRole('region', { name: title, exact: true })
  }

  async expectOpen() {
    await expect(this.page.getByRole('heading', { name: 'สรุปบัตรทุกใบ' })).toBeVisible()
  }

  async back() {
    await this.page.getByRole('button', { name: 'กลับไปสรุปรายเดือน' }).click()
    await expect(this.page.getByRole('heading', { name: 'สรุปรายเดือน' })).toBeVisible()
  }

  async expectText(title: string, ...texts: (string | RegExp)[]) {
    for (const t of texts) await expect(this.section(title)).toContainText(t)
  }

  async expectNoText(title: string, text: string | RegExp) {
    await expect(this.section(title)).not.toContainText(text)
  }

  async expectSectionHidden(title: string) {
    await expect(this.section(title)).toHaveCount(0)
  }

  /** The faded rows of (ค): the cards paid in full. */
  paidRows() {
    return this.section('ต้องจ่ายวันไหน').locator('[data-paid]')
  }

  /** The names of the cards in (ค) in the order shown. */
  async dueOrder() {
    return this.section('ต้องจ่ายวันไหน').locator('span.truncate').allInnerTexts()
  }

  async nextStatementOrder() {
    return this.section('ตัดยอดรอบถัดไป').locator('span.truncate').allInnerTexts()
  }

  /** The "ใช้ไป" total of (ข) and "รวมทุกใบ" of (จ), as text. */
  async total(title: string, label: 'ใช้ไป' | 'รวมทุกใบ') {
    const row = this.section(title).locator('div.border-t', { hasText: new RegExp(`^${label}`) })
    return (await row.innerText()).replace(label, '').trim()
  }
}
