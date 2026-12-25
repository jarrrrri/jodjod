import { test } from '../support/fixtures'
import { baht } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "wallets" (WA-1 ... WA-7), part of R3.

const cash = (over = {}) => seed.wallet({ name: 'เงินสดทดสอบ', kind: 'cash', base_amount: 200, ...over })

test.describe('wallets', () => {
  test('WA-1 add a wallet with an opening balance @wallets @smoke', async ({ app, wallets }) => {
    await app.open()

    await wallets.open()
    await wallets.add({ name: 'ออมสินทดสอบ', balance: 500 })

    await wallets.expectWallet('ออมสินทดสอบ', baht(500))
  })

  test('WA-2 pay from the new wallet in the chat, only it goes down @wallets @smoke', async ({ app, nav, chat, wallets }) => {
    await app.open()
    await wallets.open()
    await wallets.add({ name: 'วอลเล็ตทดสอบ', kind: 'e-Wallet', balance: 500 })

    await nav.toChat()
    await chat.payFrom('วอลเล็ตทดสอบ')
    await chat.send('กาแฟ 65')

    await chat.expectBalance('วอลเล็ตทดสอบ', baht(435))
    await wallets.open()
    await wallets.expectWallet('วอลเล็ตทดสอบ', baht(435))
  })

  test('WA-3 edit a wallet from its details @wallets', async ({ app, wallets }) => {
    await app.open(seed.store({ accounts: [cash()] }))
    await wallets.open()

    await wallets.openDetail('เงินสดทดสอบ')
    await wallets.rename('เงินสดทดสอบ', 'เงินสดใหม่')

    await wallets.expectDetailTitle('เงินสดใหม่')
  })

  test('WA-4 transfer between wallets moves money, total stays the same @wallets @smoke', async ({ app, wallets }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 }), cash()] }))
    await wallets.open()

    await wallets.transfer('บัญชีหลัก', 'เงินสดทดสอบ', 300)

    await wallets.expectWallet('บัญชีหลัก', baht(700))
    await wallets.expectWallet('เงินสดทดสอบ', baht(500))
  })

  test('WA-5 hide a wallet from the chat pay-from chips @wallets', async ({ app, nav, chat, wallets }) => {
    await app.open(seed.store({ accounts: [cash()] }))
    await nav.toChat()
    await chat.expectPayFromChip('เงินสดทดสอบ', true)

    await wallets.open()
    await wallets.openDetail('เงินสดทดสอบ')
    await wallets.showInChat('เงินสดทดสอบ', false)

    await nav.toChat()
    await chat.expectPayFromChip('เงินสดทดสอบ', false)
  })

  test('WA-6 delete a wallet: it leaves the list, the others stay @wallets', async ({ app, wallets }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 }), cash()] }))
    await wallets.open()

    await wallets.openDetail('เงินสดทดสอบ')
    await wallets.deleteFromDetail('เงินสดทดสอบ')

    await wallets.expectNoWallet('เงินสดทดสอบ')
    await wallets.expectWallet('บัญชีหลัก', baht(1000))
  })

  test('WA-7 the last wallet cannot be deleted (JJ-37) @wallets @smoke', async ({ app, wallets }) => {
    // Only one wallet in use: true whatever the rules about the default wallet are.
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 100 })] }))
    await wallets.open()

    await wallets.openDetail('บัญชีหลัก')

    await wallets.expectDeleteBlocked('บัญชีหลัก')
  })

  test('WA-8 make another wallet the main one (JJ-39) @wallets @smoke', async ({ app, nav, chat, wallets }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ name: 'กระเป๋าตั้งต้น', base_amount: 1000 }), cash({ name: 'อีวอลเล็ตทดสอบ', kind: 'ewallet', base_amount: 500, sort_order: 1 })] }))
    await wallets.open()

    await wallets.openDetail('อีวอลเล็ตทดสอบ')
    await wallets.makePrimary('อีวอลเล็ตทดสอบ')
    await chat.expectToast('ตั้ง “อีวอลเล็ตทดสอบ” เป็นบัญชีหลักแทน “กระเป๋าตั้งต้น” แล้ว')

    await nav.toAccounts()
    await wallets.open()
    await wallets.expectPrimary('อีวอลเล็ตทดสอบ')
    await wallets.expectWallet('อีวอลเล็ตทดสอบ', baht(500))
    await wallets.expectWallet('กระเป๋าตั้งต้น', baht(1000))
    await nav.toChat()
    await chat.expectPayFromChip('อีวอลเล็ตทดสอบ · หลัก', true)
  })

  test('WA-9 the main wallet cannot untick its own box (JJ-39) @wallets', async ({ app, wallets }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 100 })] }))
    await wallets.open()

    await wallets.openDetail('บัญชีหลัก')

    await wallets.expectPrimaryLocked('บัญชีหลัก')
  })

  test('WA-10 add a wallet as the main one (JJ-39) @wallets', async ({ app, chat, wallets }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ name: 'กระเป๋าตั้งต้น' })] }))
    await wallets.open()

    await wallets.addAsPrimary('ใหม่หลักทดสอบ')

    await chat.expectToast('เพิ่ม “ใหม่หลักทดสอบ” และตั้งเป็นบัญชีหลักแล้ว')
    await wallets.expectPrimary('ใหม่หลักทดสอบ')
  })

  // WA-6b / WA-6c (JJ-48) cannot be reproduced in demo mode, the only mode e2e runs in: there is no Supabase,
  // so no server-side default wallet and no archive request to delay. The steps are kept here as fixme so
  // `/regression` lists them as known gaps; enable once e2e has a Supabase (or a mocked REST layer).
  test.fixme('WA-6b two tabs delete the same default wallet, the server default wins (JJ-48) @wallets', async () => {
    // Needs: two browser contexts of the SAME user with a shared server. Demo state lives in per-context localStorage.
    // Steps: seed main (default) + B + C in both tabs. Tab 1: delete main (B becomes default), then make C the default.
    // Tab 2 (not reloaded, still shows main as default): delete main.
    // Expect in tab 2: no error toast; the "บัญชีหลัก" badge ends on C (not B); main gone; balances equal tab 1; no reload.
    // Do not assert the toast's named default wallet: JJ-107 is not merged.
  })

  test.fixme('WA-6c deleting on a slow network, then switching user, shows no toast to the other user (JJ-48) @wallets', async () => {
    // Needs: a real archive request to delay (page.route + delayed fulfil) and a second user. Demo mode has neither:
    // delete is local and instant, and "log in as another user" only clears localStorage.
    // Steps: delete a wallet with the archive request held; log out; log in as another user; release the request.
    // Expect: the other user sees no "ลบ “…” แล้ว" toast; their chat wallet is untouched.
  })
})
