import { expect, type Page } from '@playwright/test'

/** AI side of the app (src/features/ai). Demo mode hides the AI UI unless `enable()` runs before the app opens (aiAvailable in src/lib/aiAvailable.ts). */
export class Ai {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  /** Call before `app.open()`: turns the AI UI on in demo mode (needs the VITE_E2E_AI build flag from playwright.config.ts). */
  async enable() {
    await this.page.addInitScript(() => localStorage.setItem('e2e:ai', '1'))
  }

  /** Stubs the ai-parse function; `requests` collects what the app sent. Nothing real is called. */
  async mockParse(answer: { transcript: string; items: { title: string; amount: number; category: string }[] }, requests: unknown[] = []) {
    await this.page.route('**/functions/v1/ai-parse', (route) => {
      requests.push(route.request().postDataJSON())
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer) })
    })
  }

  /** The consent sheet shown on first open. */
  expectConsentSheet() {
    return expect(this.page.getByRole('button', { name: 'ยอมรับและเปิดใช้ AI' })).toBeVisible()
  }

  async accept() {
    await this.page.getByRole('checkbox', { name: /ฉันอายุ 18 ปีขึ้นไป/ }).click()
    await this.page.getByRole('button', { name: 'ยอมรับและเปิดใช้ AI' }).click()
    await expect(this.page.getByRole('button', { name: 'ยอมรับและเปิดใช้ AI' })).toBeHidden()
  }

  async decline() {
    await this.page.getByRole('button', { name: 'ไม่ยอมรับ · ใช้โหมดพิมพ์อย่างเดียว' }).click()
    await expect(this.page.getByRole('button', { name: 'ยอมรับและเปิดใช้ AI' })).toBeHidden()
  }

  /** Typing mode banner with "เปิดใช้ AI": shown once consent was declined. */
  expectTypingMode() {
    return expect(this.page.getByText('โหมดพิมพ์')).toBeVisible()
  }

  /** Avatar > "นโยบายความเป็นส่วนตัว": the page lists what is sent to AI and when. */
  async openPrivacy() {
    await this.page.getByRole('button', { name: /^บัญชีผู้ใช้/ }).click()
    await this.page.getByRole('button', { name: /นโยบายความเป็นส่วนตัว/ }).click()
    await expect(this.page.getByRole('heading', { name: 'การใช้ AI (เฉพาะเมื่อคุณยินยอม)' })).toBeVisible()
  }

  async expectPrivacySections(titles: string[]) {
    for (const title of titles) await expect(this.page.getByRole('heading', { name: title })).toBeVisible()
  }
}
