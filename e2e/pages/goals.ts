import { expect, type Page } from '@playwright/test'
import { Nav } from './nav'

/** The "เป้าหมาย" tab › "หนี้ & แผน": the debt goal (G1 start, G2 choice, G3 progress). Savings goals (SG-*) are not covered yet. */
export class Goals {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  private card = () => this.page.getByRole('region', { name: 'เป้าปลดหนี้', exact: true })
  private choice = () => this.page.getByRole('region', { name: 'ตั้งเป้าปลดหนี้' })
  private total = () => this.page.getByRole('region', { name: 'หนี้ทั้งหมด' })
  private order = () => this.page.getByRole('region', { name: 'ลำดับการปิดหนี้ที่แนะนำ' })

  async open() {
    await new Nav(this.page).toGoals()
  }

  /** G1 with its debt summary and payoff plan (DG-2). */
  async expectStart(count: number, total: string) {
    await expect(this.page.getByRole('heading', { name: 'เป้าหมาย', level: 1 })).toBeVisible()
    await expect(this.page.getByText('สุขภาพการเงิน')).toBeHidden()
    await expect(this.card()).toContainText(`หนี้ ${count} ก้อน · รวม ${total}`)
    await expect(this.card().getByRole('button', { name: 'ตั้งเป้าปลดหนี้' })).toBeVisible()
    await expect(this.total()).toContainText(`หนี้คงเหลือทั้งหมด${total}`)
    await expect(this.order().getByRole('button', { name: /Avalanche/ })).toBeVisible()
    await expect(this.order().getByRole('button', { name: /Snowball/ })).toBeVisible()
  }

  async startGoal() {
    await this.card().getByRole('button', { name: 'ตั้งเป้าปลดหนี้' }).click()
    await expect(this.page.getByRole('heading', { name: 'อยากปลดหนี้ให้หมดภายในเมื่อไร?' })).toBeVisible()
  }

  /** G2 (DG-3): "ตามที่จ่ายอยู่ตอนนี้" is disabled; 12 / 24 / 36 months show the end month and the monthly amount. */
  async expectChoices(rows: { label: string; end: string; monthly: string }[]) {
    const current = this.choice().getByRole('radio', { name: /ตามที่จ่ายอยู่ตอนนี้/ })
    await expect(current).toBeDisabled()
    await expect(current).toContainText('ยังไม่มีข้อมูลการจ่าย 3 เดือนล่าสุด')
    for (const r of rows) {
      const row = this.choice().getByRole('radio', { name: new RegExp(r.label) })
      await expect(row).toContainText(`หมด ${r.end}`)
      await expect(row).toContainText(`ต้องจ่ายเดือนละ ${r.monthly}`)
    }
    await expect(this.choice().getByRole('radio', { name: /กำหนดเอง/ })).toBeVisible()
    await expect(this.choice().getByText('ยังไม่รวมดอกเบี้ยที่จะเกิด')).toBeVisible()
  }

  async pick(label: string) {
    await this.choice().getByRole('radio', { name: new RegExp(label) }).click()
  }

  async confirm() {
    await this.choice().getByRole('button', { name: 'เริ่มเป้าปลดหนี้' }).click()
  }

  async back() {
    await this.choice().getByRole('button', { name: 'กลับ' }).click()
  }

  /** G3 header after saving (DG-5). */
  async expectGoalSet(month: string) {
    await expect(this.card()).toContainText(`เป้าปลดหนี้ · ปลดหมดภายใน ${month}`)
    await expect(this.card().getByRole('button', { name: 'แก้เป้า' })).toBeVisible()
    await expect(this.page.getByRole('button', { name: 'ตั้งเป้าปลดหนี้' })).toBeHidden()
  }

  /** G3 at the start (GP-1): nothing paid, nothing red. */
  async expectFreshProgress(opts: { month: string; monthly: string; total: string; first: string; second: string }) {
    await expect(this.card()).toContainText(`ปลดหมดภายใน ${opts.month}`)
    await expect(this.card().getByRole('img', { name: 'ปลดแล้ว 0%' })).toBeVisible()
    await expect(this.card()).toContainText('จ่ายไปแล้ว ฿0')
    await expect(this.card()).toContainText('ปิดได้แล้ว 0 จาก 2 ก้อน')
    await expect(this.card()).toContainText(`ต้องจ่ายเดือนละ ${opts.monthly}`)
    await expect(this.card()).toContainText('ยังไม่รวมดอกเบี้ยที่จะเกิด')
    await expect(this.card()).toContainText('เดือนนี้จ่ายแล้ว ฿0')
    await expect(this.card()).toContainText(`ยังขาดอีก ${opts.monthly} เดือนนี้`)
    const miles = this.page.getByRole('region', { name: 'หมุดหมาย' })
    for (const m of ['ปลดหนี้ 10%', 'ปลดหนี้ 25%', 'ปลดหนี้ 50%', 'ปลดหนี้หมด', `ปิด ${opts.first}`, `ปิด ${opts.second}`]) {
      await expect(miles).toContainText(m)
    }
    await expect(miles.locator('[data-milestone="near"]')).toContainText('ปลดหนี้ 10%')
    await expect(this.total()).toContainText(opts.total)
    await expect(this.order()).toContainText('ลำดับการปิดหนี้ที่แนะนำ · ยอดน้อยก่อน')
    await expect(this.order().getByRole('button', { name: /Avalanche/ })).toBeHidden()
    await expect(this.page.getByRole('button', { name: 'เลิกเป้านี้' })).toBeVisible()
  }

  /** Payoff rows in order, each "<name>" then "คงเหลือ ฿X" (GP-1). */
  async expectOrder(rows: { name: string; left: string }[]) {
    const items = this.order().locator('[data-closed]')
    await expect(items).toHaveCount(rows.length)
    for (const [i, r] of rows.entries()) {
      await expect(items.nth(i)).toContainText(r.name)
      await expect(items.nth(i)).toContainText(`คงเหลือ ${r.left}`)
    }
  }

  /** GP-9: "เลิกเป้านี้" › "เลิกเป้า". */
  async endGoal() {
    await this.page.getByRole('button', { name: 'เลิกเป้านี้' }).click()
    await this.page.getByRole('alertdialog', { name: 'เลิกเป้านี้?' }).getByRole('button', { name: 'เลิกเป้า', exact: true }).click()
  }

  /** G1 is back, with the plan (GP-9). */
  async expectNoGoal() {
    await expect(this.card().getByRole('button', { name: 'ตั้งเป้าปลดหนี้' })).toBeVisible()
    await expect(this.order().getByRole('button', { name: /Avalanche/ })).toBeVisible()
  }
}
