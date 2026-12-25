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

  /** The third box: its label tells the case ("เก็บเงิน" / "จ่ายบัตร + เก็บ" / "จ่ายหนี้ + เก็บ"). */
  async expectBox3(label: 'เก็บเงิน' | 'จ่ายบัตร + เก็บ' | 'จ่ายหนี้ + เก็บ', amount: string) {
    await this.expectTotal(label, amount)
  }

  /** "รอเข้า ฿X" under เงินเข้า; pass null to expect no such line. */
  async expectToCome(amount: string | null) {
    const note = this.page.getByText(/^รอเข้า /)
    if (amount === null) await expect(note).toHaveCount(0)
    else await expect(note).toHaveText(`รอเข้า ${amount}`)
  }

  async expectMonth(label: string) {
    await expect(this.page.getByRole('button', { name: `เลือกเดือน ตอนนี้ ${label}` })).toBeVisible()
  }

  private splitBar = () => this.page.getByRole('img', { name: /^ใช้ไปแยกตามการตัดเงิน/ })

  /** The split bar's text, e.g. "จ่ายสด/โอน ฿5,000 · รูดบัตร ฿700 · ยังไม่ตัดรอบบิล ~฿4,700". */
  async expectSplit(text: string) {
    await expect(this.splitBar()).toHaveAttribute('aria-label', `ใช้ไปแยกตามการตัดเงิน ${text}`)
  }

  async splitText() {
    return ((await this.splitBar().getAttribute('aria-label')) ?? '').replace('ใช้ไปแยกตามการตัดเงิน ', '')
  }

  async expectNoSplit() {
    await expect(this.splitBar()).toHaveCount(0)
  }

  /** The "สรุปบัตรทุกใบ" button (it has a subtitle line). */
  allCardsButton() {
    return this.page.getByRole('button', { name: /^สรุปบัตรทุกใบ/ })
  }

  async expectAllCardsSubtitle(text: string) {
    await expect(this.allCardsButton()).toContainText(text)
  }

  async openAllCards() {
    await this.allCardsButton().click()
    await expect(this.page.getByRole('heading', { name: 'สรุปบัตรทุกใบ' })).toBeVisible()
  }

  /** Pick a month from the month list: 0 = this month, 1 = last month. */
  async pickMonth(back: number) {
    await this.page.getByRole('button', { name: /^เลือกเดือน ตอนนี้/ }).click()
    await this.page.getByRole('listbox', { name: 'เลือกเดือน' }).getByRole('option').nth(back).click()
  }

  private calendarGrid = () => this.page.getByRole('heading', { name: 'ใช้จ่ายรายวัน' }).locator('xpath=ancestor::section[1]').locator('.grid-cols-7')

  /**
   * How much of the day calendar (weekday row and day cells) is on screen without scrolling,
   * 0 to 1: its part above the bottom tab bar (JJ-53 wants at least half on 390x844).
   */
  async calendarVisibleShare() {
    const grid = await this.calendarGrid().boundingBox()
    const bar = await this.page.getByRole('navigation', { name: 'เมนูหลัก' }).boundingBox()
    const viewport = this.page.viewportSize()
    if (!grid || !bar || !viewport) throw new Error('calendar, tab bar or viewport not measurable')
    const bottom = Math.min(viewport.height, bar.y, grid.y + grid.height)
    return Math.max(0, bottom - Math.max(grid.y, 0)) / grid.height
  }

  // Day cell, day sheet and "รายการทั้งหมด" (JJ-82 deleted-card rows) --------------------

  private dayCell = (day: number, amount?: string) =>
    this.page.getByRole('button', { name: new RegExp(`ที่ ${day} ธ\\.ค\\. 2569 ใช้จ่าย${amount ? ` ${amount}` : ''}`) })

  /** The calendar cell of a December day says it spent `amount`, e.g. "ใช้จ่าย ฿120". */
  async expectDayExpense(day: number, amount: string) {
    await expect(this.dayCell(day, amount).first()).toBeVisible()
  }

  async openDay(day: number) {
    await this.dayCell(day).click()
    await expect(this.daySheet(day)).toBeVisible()
  }

  daySheet(day: number) {
    return this.page.getByRole('dialog', { name: new RegExp(`ที่ ${day} ธ\\.ค\\. 2569$`) })
  }

  async expectDayRow(day: number, text: string | RegExp) {
    await expect(this.daySheet(day)).toContainText(text)
  }

  /** "เพิ่ม" in the day sheet: the add form opens; its "จ่ายด้วย" row must not offer `name`. */
  async expectAddFormLacksCard(day: number, name: string) {
    await this.daySheet(day).getByRole('button', { name: 'เพิ่ม', exact: true }).click()
    const pay = this.page.getByRole('dialog', { name: 'เพิ่มรายการ' }).getByRole('group', { name: 'จ่ายด้วย' })
    await expect(pay).toBeVisible()
    await expect(pay.getByRole('button', { name: new RegExp(name) })).toHaveCount(0)
  }

  async openAllTransactions() {
    await this.page.getByRole('button', { name: /^รายการทั้งหมด/ }).click()
    await expect(this.page.getByRole('heading', { name: 'รายการทั้งหมด' })).toBeVisible()
  }

  /** A row of "รายการทั้งหมด": its label reads "<title>, ..., <how paid>". */
  async expectAllTransactionsRow(title: string, howPaid: string) {
    await expect(this.page.getByRole('button', { name: new RegExp(`^${title}, .*${howPaid.replace(/[().]/g, '\\$&')}`) })).toBeVisible()
  }

  /** Rows of "รายการทั้งหมด" whose label starts with `title` (none expected after a delete). */
  allRowsFor(title: string) {
    return this.page.getByRole('button', { name: new RegExp(`^${title}, `) })
  }
}
