import { expect, type Page } from '@playwright/test'

/** AI side of the app (src/features/ai). Demo mode hides the AI consent UI, so only the privacy page can be driven here. */
export class Ai {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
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
