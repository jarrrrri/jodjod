import { expect, type Page } from '@playwright/test'
import { Nav } from './nav'

type PdfFile = { name: string; mimeType: string; buffer: Buffer }

/** Card statement import (src/features/statement-import/StatementPage): chat "+" > "นำเข้า Statement บัตรเครดิต". */
export class Statements {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  /** Open the import page from the chat, pick the file and start reading. `password` goes in the field before reading. */
  async start(file: PdfFile, password?: string) {
    await new Nav(this.page).toChat()
    await this.page.getByRole('button', { name: 'แนบสลิป ใบเสร็จ หรือ statement' }).click()
    await this.page.getByRole('button', { name: /นำเข้า Statement บัตรเครดิต/ }).click()
    await this.page.getByLabel('เลือกไฟล์ PDF').setInputFiles(file)
    if (password !== undefined) await this.page.getByLabel(/รหัสเปิดไฟล์ PDF/).fill(password)
    await this.page.getByRole('button', { name: 'เริ่มอ่าน Statement' }).click()
  }

  /** The review step: which card and bill it matched, and how many rows are ready to save. */
  async expectReview(card: string, ready: number) {
    await expect(this.page.getByText(card)).toBeVisible()
    await expect(this.page.getByText('พบบัตรในแอป')).toBeVisible()
    await expect(this.page.getByRole('tab', { name: `พร้อมบันทึก ${ready}` })).toBeVisible()
  }

  async save(count: number) {
    await this.page.getByRole('button', { name: `บันทึก ${count} รายการ` }).click()
    await expect(this.page.getByRole('heading', { name: `บันทึกแล้ว ${count} รายการ` })).toBeVisible()
  }

  /** After saving: "ดูในสรุปรายเดือน" leaves the import page for the summary tab. */
  async goToSummary() {
    await this.page.getByRole('button', { name: 'ดูในสรุปรายเดือน' }).click()
  }
}
