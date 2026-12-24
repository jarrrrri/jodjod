import { expect, type Page } from '@playwright/test'
import { Nav } from './nav'

/** A valid 1x1 PNG. The text read from it is stubbed by VITE_E2E_SLIP_TEXT (playwright.config.ts), so the pixels don't matter. */
export const FAKE_SLIP_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

/** Slip scan (src/features/qr-slip-scanner): chat "+" > "สลิปจากธนาคาร". */
export class Slips {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  /** Open the attach sheet from the chat and pick the fake image. */
  async attach() {
    await new Nav(this.page).toChat()
    await this.page.getByRole('button', { name: 'แนบสลิป ใบเสร็จ หรือ statement' }).click()
    await this.page.getByLabel('แนบสลิปจากธนาคาร เลือกรูปจากแกลเลอรี').setInputFiles({ name: 'slip.png', mimeType: 'image/png', buffer: FAKE_SLIP_PNG })
  }

  /** The result sheet: the amount that was read. */
  async expectAmount(amount: string) {
    await expect(this.page.getByText('อ่านสลิปสำเร็จ')).toBeVisible()
    await expect(this.page.getByText(amount).first()).toBeVisible()
  }

  async save() {
    await this.page.getByRole('button', { name: 'บันทึกสลิปเข้าแชท' }).click()
  }

  /** After saving: the chat shows an expense bubble item of this amount (`out(n)` from support/money.ts). */
  async expectSaved(outAmount: string) {
    await expect(this.page.getByRole('button', { name: new RegExp(`^แก้ไขหรือลบ .* ${outAmount}$`) })).toBeVisible()
  }
}
