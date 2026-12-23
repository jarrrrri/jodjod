import { expect, type Locator, type Page } from '@playwright/test'
import { Auth } from './auth'

/** The "หมวดหมู่" page (opened from the account sheet) and its add/edit form. */
export class Categories {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  async open() {
    await new Auth(this.page).openAccountSheet()
    await this.page.getByRole('button', { name: 'หมวดหมู่' }).click()
    await expect(this.page.getByRole('heading', { name: 'หมวดหมู่' })).toBeVisible()
  }

  private form = () => this.page.getByRole('dialog', { name: /^(เพิ่มหมวดรายจ่าย|เพิ่มหมวดรายรับ|แก้ไขหมวด)$/ })

  /** The row of one of the user's own categories. */
  row(label: string): Locator {
    return this.page.getByRole('button', { name: `แก้ไขหมวด ${label}` })
  }

  /** Switch the list to income or expense categories. */
  async show(type: 'รายจ่าย' | 'รายรับ') {
    await this.page.getByRole('radiogroup', { name: 'ประเภทหมวด' }).getByRole('radio', { name: new RegExp(`^${type}`) }).click()
  }

  async add(category: { label: string; keywords?: string[] }) {
    await this.page.getByRole('button', { name: 'เพิ่มหมวด', exact: true }).first().click()
    await this.fill(category)
    await this.form().getByRole('button', { name: 'สร้างหมวด' }).click()
    await expect(this.form()).toBeHidden()
  }

  async edit(label: string, change: { label?: string; keywords?: string[] }) {
    await this.row(label).click()
    await this.fill(change)
    await this.form().getByRole('button', { name: 'บันทึกการแก้ไข' }).click()
    await expect(this.form()).toBeHidden()
  }

  private async fill(c: { label?: string; keywords?: string[] }) {
    const form = this.form()
    if (c.label !== undefined) await form.getByLabel('ชื่อหมวด').fill(c.label)
    for (const word of c.keywords ?? []) {
      await form.getByLabel('คำจับหมวด (ไม่บังคับ)').fill(word)
      await form.getByRole('button', { name: 'เพิ่มคำ' }).click()
    }
  }

  async expectCategory(label: string, detail?: string) {
    await expect(this.row(label)).toBeVisible()
    if (detail) await expect(this.row(label)).toContainText(detail)
  }

  async expectNoCategory(label: string) {
    await expect(this.row(label)).toHaveCount(0)
  }

  /** The app's own categories are listed with "แก้ไม่ได้" and have no edit button. */
  async expectBuiltInLocked() {
    await expect(this.page.getByText('หมวดเริ่มต้นของแอป')).toBeVisible()
    await expect(this.page.getByText('แก้ไม่ได้').first()).toBeVisible()
    await expect(this.page.getByRole('button', { name: /^แก้ไขหมวด อาหาร/ })).toHaveCount(0)
  }

  async close() {
    await this.page.getByRole('button', { name: 'ปิด', exact: true }).last().click()
  }
}
