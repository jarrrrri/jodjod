import { expect, test } from '../support/fixtures'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "auth" (AU-1 ... AU-5), R5. Demo mode: no real login, nothing leaves the device.

test.describe('auth', () => {
  test('AU-1 logged out: welcome, login and sign-up screens render @auth @smoke', async ({ app, auth }) => {
    await app.openLoggedOut()
    await auth.expectWelcome()

    await auth.toLogin()
    await auth.expectLoginForm()
  })

  test('AU-2 sign-up form validates the password length @auth', async ({ app, auth }) => {
    await app.openLoggedOut()

    await auth.toSignUp()
    await auth.expectSignUpForm()
    await auth.expectSignUpPasswordTooShort()
  })

  test('AU-3 demo login opens the app @auth @smoke', async ({ app, auth }) => {
    await app.openLoggedOut()
    await auth.toLogin()

    await auth.signInWithEmail('someone@example.com', 'password-for-tests')
  })

  test('AU-4 set and change the display name @auth', async ({ app, auth }) => {
    await app.open(seed.store({ profiles: [seed.profile()] }))
    await auth.openAccountSheet()

    await auth.setDisplayName('ส้มทดสอบ')
    await auth.expectDisplayName('ส้มทดสอบ')

    await auth.setDisplayName('มะนาวทดสอบ')
    await auth.expectDisplayName('มะนาวทดสอบ')
  })

  test('AU-5 delete account needs the confirm tick; then data is gone, no network @auth @smoke', async ({ app, auth, page }) => {
    await app.open(seed.store({ transactions: [seed.tx()] }))
    await auth.openAccountSheet()
    await auth.openDeleteAccount()

    await auth.expectDeleteNeedsTick()
    await auth.tickConfirm()
    await auth.confirmDelete()

    // Demo mode clears localStorage only; the guard fixture fails the test on any outbound request.
    expect(await page.evaluate(() => localStorage.getItem('jodjai:demo'))).toBeNull()
  })
})
