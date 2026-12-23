import { expect, type Page } from '@playwright/test'

/** Login / sign-up screens (logged out) and the account sheet (display name, delete account). */
export class Auth {
  private readonly page: Page
  constructor(page: Page) {
    this.page = page
  }

  // Logged-out screens --------------------------------------------------------

  async expectWelcome() {
    await expect(this.page.getByRole('heading', { name: 'แค่พิมพ์ ก็จดรายจ่ายได้' })).toBeVisible()
    await expect(this.page.getByRole('button', { name: 'สมัครด้วยอีเมล' })).toBeVisible()
    // Demo mode says so, so nobody mistakes it for real sync.
    await expect(this.page.getByText('โหมดทดลอง')).toBeVisible()
  }

  async toLogin() {
    await this.page.getByRole('button', { name: /มีบัญชีอยู่แล้ว/ }).click()
    await expect(this.page.getByRole('heading', { name: 'เข้าสู่ระบบ' })).toBeVisible()
  }

  async toSignUp() {
    await this.page.getByRole('button', { name: 'สมัครด้วยอีเมล' }).click()
    await expect(this.page.getByRole('heading', { name: 'สร้างบัญชีใหม่' })).toBeVisible()
  }

  async expectLoginForm() {
    await expect(this.page.getByLabel('อีเมล')).toBeVisible()
    await expect(this.page.getByLabel('รหัสผ่าน')).toBeVisible()
  }

  async expectSignUpForm() {
    await expect(this.page.getByLabel('ชื่อที่ใช้แสดง')).toBeVisible()
    await expect(this.page.getByLabel('อีเมล')).toBeVisible()
    await expect(this.page.getByLabel('ตั้งรหัสผ่าน')).toBeVisible()
  }

  /** Demo mode lets any email through: sign in and land in the app. */
  async signInWithEmail(email: string, password: string) {
    await this.page.getByLabel('อีเมล').fill(email)
    await this.page.getByLabel('รหัสผ่าน').fill(password)
    await this.page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click()
    await expect(this.page.getByRole('navigation', { name: 'เมนูหลัก' })).toBeVisible()
  }

  async expectSignUpPasswordTooShort() {
    await this.page.getByLabel('ชื่อที่ใช้แสดง').fill('ทดสอบ')
    await this.page.getByLabel('อีเมล').fill('someone@example.com')
    await this.page.getByLabel('ตั้งรหัสผ่าน').fill('short')
    await this.page.getByRole('button', { name: 'สมัครด้วยอีเมล' }).click()
    await expect(this.page.getByText('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร')).toBeVisible()
  }

  // Account sheet -------------------------------------------------------------

  /** The avatar button at the top of the chat. */
  async openAccountSheet() {
    await this.page.getByRole('button', { name: /^บัญชีผู้ใช้/ }).click()
    await expect(this.page.getByRole('button', { name: 'ออกจากระบบ' })).toBeVisible()
  }

  async setDisplayName(name: string) {
    await this.page.getByRole('button', { name: /^(ตั้งชื่อ|แก้ไข)$/ }).click()
    await this.page.getByLabel('ชื่อที่แสดง (ชื่อเล่นก็ได้)').fill(name)
    await this.page.getByRole('button', { name: 'บันทึกชื่อ' }).click()
  }

  async expectDisplayName(name: string) {
    await expect(this.page.getByText(name, { exact: true }).first()).toBeVisible()
  }

  async expectEmptyNameRejected() {
    await this.page.getByLabel('ชื่อที่แสดง (ชื่อเล่นก็ได้)').fill('   ')
    await this.page.getByRole('button', { name: 'บันทึกชื่อ' }).click()
    await expect(this.page.getByRole('alert')).toBeVisible()
  }

  // Delete account ------------------------------------------------------------

  async openDeleteAccount() {
    await this.page.getByRole('button', { name: 'ยกเลิกบัญชีและลบข้อมูลทั้งหมด' }).click()
    await expect(this.deleteDialog()).toBeVisible()
  }

  private deleteDialog = () => this.page.getByRole('alertdialog')
  private deleteButton = () => this.deleteDialog().getByRole('button', { name: 'ลบบัญชีถาวร' })

  /** Without the tick the red button is inert (aria-disabled): tapping it changes nothing. */
  async expectDeleteNeedsTick() {
    await expect(this.deleteButton()).toHaveAttribute('aria-disabled', 'true')
    // force: Playwright refuses to click aria-disabled buttons, but a real finger can tap it.
    await this.deleteButton().click({ force: true })
    await expect(this.deleteDialog()).toBeVisible()
  }

  async tickConfirm() {
    await this.deleteDialog().getByRole('checkbox').check()
    await expect(this.deleteButton()).toHaveAttribute('aria-disabled', 'false')
  }

  async confirmDelete() {
    await this.deleteButton().click()
    await expect(this.page.getByRole('heading', { name: 'ลบบัญชีเรียบร้อยแล้ว' })).toBeVisible()
  }

  async cancelDelete() {
    await this.deleteDialog().getByRole('button', { name: 'ไม่ลบ กลับไป' }).click()
    await expect(this.deleteDialog()).toBeHidden()
  }
}
