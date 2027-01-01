# Regression suite (JJ-45)

Whole-app Playwright checks, run **only when the user types `/regression`**. No agent, hook or CI job starts it on its own. It is not part of `npm test` and not in `checks.yml`.

**Standing rule:** every new feature, or change to an existing flow, adds or updates its flow rows below (steps + expected result), and its spec in `e2e/specs/` if that is quick. If not, `ba` opens a follow-up ticket. `reviewer` checks this.

## How to run

```bash
npx playwright install chromium   # once
npm run e2e                       # all specs, Chromium, iPhone 13 viewport
npm run e2e -- --grep @smoke      # core flows only
npm run e2e -- --grep @chat-logger  # one feature
npm run e2e:coverage              # lists src/features folders with no spec yet
npx playwright show-report        # HTML report after a run
npm run e2e:record -- wallets     # run + keep the result in the history (what /regression does)
```

`/regression` (typed by the user only): `/regression` = all, `/regression wallets` or `/regression smoke` = `--grep @<name>`, `/regression #75` = that PR in a temporary worktree. It runs `npm test`, lint, build, then `npm run e2e:record`, and reports. Skill: `.claude/skills/regression/SKILL.md`.

## Results history

`e2e/record-run.mjs` stores every recorded run outside git, in the **main checkout** (shared by all worktrees): `.claude/regression-runs/`.

- `HISTORY.md`: one line per run (date time, branch, commit, passed/total, failed flow ids, duration, scope). Kept forever.
- `<date>_<time>_<branch>_<sha>/`: `summary.md` (flow, title, pass/fail, reason; failures marked NEW or STILL FAILING against the previous run of the same scope, and what got fixed), `results.json`, `meta.json`, `report/` (html report with traces of failures).
- Only the 20 newest runs keep `report/`; older runs keep their `summary.md` and `results.json`.
- It also prints the coverage gaps (`npm run e2e:coverage`).

The suite starts its own vite dev server on port 5199 with the Supabase env vars forced empty, so it always runs in demo mode (data in localStorage). Nothing real is ever called: any request to a host other than localhost fails the test (Google Fonts are answered with an empty stub).

## Layout

```
playwright.config.ts      config (mobile Chromium, webServer, reporters)
e2e/support/fixtures.ts   `test` with fixtures: app, nav, chat; auto guard (fixed clock, no network, no console errors)
e2e/support/seed.ts       typed builders for the demo store: seed.store, seed.wallet, seed.card, seed.tx, ...
e2e/support/money.ts      amount strings as the app prints them: baht(1200), out(40), inc(30000)
e2e/pages/<screen>.ts     page objects: every locator and UI step
e2e/specs/<feature>.spec.ts   one spec per folder in src/features; titles start with the flow id and carry @<feature> (+ @smoke)
e2e/specs/_template.spec.ts   copy this for a new feature (never runs)
e2e/coverage.mjs          npm run e2e:coverage
```

Every test starts in a fresh browser context at a frozen clock, **2026-12-15 10:00 (Asia/Bangkok)**, so billing cycles and monthly summaries are stable. A test fails if the app logs a console error or throws (add known noise to `KNOWN_CONSOLE_NOISE` in fixtures.ts, with a comment why).

## Add a feature

1. Copy `e2e/specs/_template.spec.ts` to `e2e/specs/<folder name in src/features>.spec.ts`.
2. Add a page object `e2e/pages/<screen>.ts` (all locators and steps; specs never use raw locators) and register it as a fixture in `e2e/support/fixtures.ts`.
3. Set up state with `seed.store({...})` in `app.open(...)`, never by clicking through another feature. Add a builder to `seed.ts` if a table has none.
4. Add the flow rows to the table below, using the same ids as the test titles.
5. Run `npm run e2e:coverage` and `npm run e2e`.

If a schema type changes, `seed.ts` stops compiling (`tsc -b`, `npm run build`): fix the builder defaults there, once.

Locators: `getByRole` / `getByText` with the Thai UI text first. Add `data-testid` only where the app has no stable text or role; list it in the PR.

## Coverage

| Feature (src/features) | Spec | Status |
|---|---|---|
| chat-logger | e2e/specs/chat-logger.spec.ts | covered (R1, R2) |
| accounts | e2e/specs/accounts.spec.ts | covered (R3, investment side; AC-5 to AC-8 export still no spec) |
| goals | e2e/specs/goals.spec.ts | partly (JJ-157: DG-1, DG-2, DG-3, DG-5, GP-1, GP-9; SG-* pending JJ-138, GP-2 to GP-8 and GP-10 to GP-12, DG-4, DG-6 to DG-15 still no spec; GD-* are database checks) |
| ai | e2e/specs/ai.spec.ts | yes (R11: privacy page, consent + mocked ai-parse; AI UI only with the e2e flag) |
| auth | e2e/specs/auth.spec.ts | covered (R5) |
| cards-and-debt | e2e/specs/cards-and-debt.spec.ts | covered (R6: CD-7 to CD-16 and CD-31 to CD-35; CD-1 to CD-6, CD-17 to CD-30 and CD-50 to CD-55 still no spec); e2e/specs/card-delete.spec.ts covers SD-1 to SD-17 (SD-11 and SD-16 are `test.fixme`, manual only; SD-18 to SD-20 still no spec) |
| categories | e2e/specs/categories.spec.ts | covered (R4) |
| loans | e2e/specs/loans.spec.ts | covered (R7) |
| monthly-summary | e2e/specs/monthly-summary.spec.ts | covered (R12: MS-1; JJ-53 MS-1 to MS-8; JJ-54 AS-1 to AS-10) |
| qr-slip-scanner | e2e/specs/qr-slip-scanner.spec.ts | automated (R10: OCR text stubbed, JJ-104) |
| statement-import | e2e/specs/statement-import.spec.ts | covered (R9: fake CardX PDF) |
| subscriptions | e2e/specs/subscriptions.spec.ts | covered (R8) |
| wallets | e2e/specs/wallets.spec.ts | covered (R3) |

`financial-health` is a README only and is not covered.

## Flows

Ticket flow ids (JJ-45a): R1 app opens, tabs render, no console errors = CL-1. R2 chat logger = CL-2 ... CL-8. R3 wallets + accounts = WA-*, AC-*. R4 categories = CA-*. R5 auth = AU-*. R6 cards = CD-31 to CD-33. R7 loans = LN-*. R8 subscriptions = SU-*. R9 statement import = SI-*. R10 slip = SL-*. R11 AI = AI-*. R12 monthly summary = MS-*.

### chat-logger (R1, R2)

All flows start from a seeded store; main wallet "บัญชีหลัก" unless noted.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CL-1 | Open the app (demo, no data) | Bottom tabs show; chat header shows "เหลือใช้ได้ ~฿0" and, at the right, "คงเหลือใน บัญชีหลัก ฿0"; no console errors | smoke |
| CL-2 | Main wallet ฿1,000. Send "ข้าว 40" | Bubble item "ข้าว −฿40"; line "จ่ายจาก บัญชีหลัก เหลือ ฿960"; the wallet amount at the right of the chat header reads "คงเหลือใน บัญชีหลัก ฿960" (the big "เหลือใช้ได้" number is separate, CL-9) | smoke |
| CL-3 | Main wallet ฿1,000. Send "เงินเดือน 30000" | Bubble item "เงินเดือน +฿30,000"; line "เข้า บัญชีหลัก เหลือ ฿31,000"; the header wallet amount reads "คงเหลือใน บัญชีหลัก ฿31,000" | smoke |
| CL-4 | Main ฿1,000 + e-wallet ฿300. Pick e-wallet in "จ่ายจาก", send "กาแฟ 65" | Line "จ่ายจาก <e-wallet> เหลือ ฿235"; header shows that wallet ฿235; "เหลือใช้ได้" sheet: "เงินในกระเป๋าทั้งหมด" ฿1,235 | |
| CL-5 | Send "ข้าว 40, กาแฟ 65" | Two items in one bubble; the header wallet amount "คงเหลือใน บัญชีหลัก" reads ฿895 | |
| CL-6 | Send "ข้าว 40", tap the item, "ลบ", confirm "ลบเลย" | Item gone; the header wallet amount is back to ฿1,000 | |
| CL-7 | Send "ซื้อของ 200", tap "+ รับ", then "− จ่าย" | The header wallet amount reads ฿800, then ฿1,200, then ฿800 | |
| CL-8 | Seed one expense "ส้มตำ" ฿55 | Item shown in the chat; the header wallet amount reads -฿55 | |
| CL-9 | Main ฿20,000; card "บัตรเอ" statement day 1, due day 17, balance ฿5,000; recurring rent ฿3,000 on the 24th (not on a card). Today 15 Dec. Tap "เหลือใช้ได้ ⓘ" (JJ-52) | Header "เหลือใช้ได้ ~฿12,000" (no date). Sheet "เหลือใช้ได้ ~฿12,000": เงินในกระเป๋าทั้งหมด ฿20,000 · − บิลบัตรที่ยังไม่จ่าย −฿5,000 · − สินเชื่อและจ่ายประจำที่ยังไม่จ่ายเดือนนี้ −฿3,000 · ~฿12,000; footnote "ไม่หักยอดรูดรอบนี้ …". Lines that are 0 are hidden | smoke |
| CL-10 | CL-9 without rent | Grey row above today's messages: "บิล บัตรเอ ฿5,000 ครบ 17 ธ.ค. (อีก 2 วัน) จ่ายแล้วหรือยัง?" (no `~`: typed balance). No row 4+ days before the due date, for a card with no bill, or once paid | |
| CL-11 | CL-10, tap [จ่ายเต็มบิลแล้ว], then [ยกเลิก] on the toast | Toast "บันทึกจ่ายเต็มบิล ฿5,000 จากบัญชีหลักแล้ว" + [ยกเลิก]; row gone; header stays ~฿15,000; "คงเหลือใน บัญชีหลัก" ฿15,000; payment bubble with green line "บิล ธ.ค. จ่ายครบแล้ว · ยอดรูดรอบนี้ ~฿0 ยังไม่ต้องจ่าย". After [ยกเลิก]: payment gone, row back, main ฿20,000, header ~฿15,000 | smoke |
| CL-12 | CL-10, tap [จ่ายไม่เต็ม / ดูบิล ›] | บัญชีของฉัน opens on tab บัตร with บัตรเอ selected | |
| CL-13 | Bill part-paid ฿2,000 (PaySheet "ระบุเอง") | Row asks about ฿3,000; [จ่ายเต็มบิลแล้ว] saves ฿3,000; green line only under that last payment | |
| CL-14 | Bill unpaid, today 4 days after the due date, then after the next statement date | Row "บิล … (ครบไปเมื่อ 17 ธ.ค.) จ่ายแล้วหรือยัง?" in grey, no red; after the next statement date the row is gone (amount carried into the new bill) | |
| CL-15 | Two cards due within 3 days | Row shows the nearest due date first; after paying it, the other one shows | |
| CL-16 | Pay the whole bill in PaySheet (cards tab), back to chat | No row; payment bubble shows the green "จ่ายครบแล้ว" line | |
| CL-17 | Seed "ส้มตำ" ฿55 today 12:30. Tap it, set วันที่ to yesterday, save (JJ-70) | Toast "ย้ายไปวันที่ {d mon yy} แล้ว"; monthly summary shows it on yesterday at 12:30, not today; wallet balance unchanged | |
| CL-18 | Open an expense, clear วันที่, save (JJ-70) | Form stays open with "กรุณากรอกชื่อรายการ จำนวนเงิน และวันที่" | |
| CL-19 | Open a wallet transfer, a loan payment and a card bill payment (JJ-70) | All three have วันที่ (bill payment since JJ-67) | |
| CL-20 | JJ-11, no spec yet. Seed "Grabwin" x5 and "Grabfood" x5 chat entries within 30 days, "Grabcard" x4. Focus the chat input, type "G" | Popover above the input (covers the "จ่ายจาก" row) titled "จดบ่อย" with Grabwin and Grabfood (not Grabcard), each with an X; typing "grabw" leaves only Grabwin; empty input or text equal to a name hides it | |
| CL-21 | CL-20, tap "Grabwin" | Input reads "Grabwin " (one trailing space), caret at the end, keyboard/focus stay; nothing sent; selected wallet unchanged; popover closed | |
| CL-22 | CL-20, tap the X on "Grabfood"; reload | Grabfood leaves the popover, the input is NOT filled and the popover stays open with Grabwin; after reload "Grabfood" is still not suggested. Tap outside the popover, or Escape: it closes | |

R2 asks "undo works". The app has no user-facing undo button, so R2 is covered by delete (CL-6) and the direction switch (CL-7). `src/store/data.undo.test.ts` covers the internal rollback of a failed save, which cannot be reached from the UI in demo mode.

### chat-logger · ลบข้อความ (JJ-05, no spec yet)

A message = one chat group (rows sharing a message_id). Deleting it deletes all its rows in one save. Unit tests: `src/features/chat-logger/messageSelect.test.ts`, `MessageRow.test.tsx`.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CM-1 | Main ฿1,000. Send "ข้าว 40, กาแฟ 65". Drag the message right ~60px and let go | Message stays moved 72px; outlined red trash button "ลบข้อความนี้" on its left. Drag <40px and let go: it closes. It never moves past 96px | smoke |
| CM-2 | CD-1 open, tap "ลบข้อความนี้", then "ยกเลิก"; again, then "ลบเลย" | Confirm "ลบ 1 ข้อความ?" says 2 รายการ and that summaries, card, wallet and loan balances are recalculated, cannot be undone. Cancel keeps it; "ลบเลย": message gone, toast "ลบ 1 ข้อความแล้ว", header back to ฿1,000 | smoke |
| CM-3 | Two messages: swipe one open, then swipe the other; then tap the open one | Only one open at a time; tapping the open one closes it and does not open the edit sheet. Scrolling the feed up/down over messages still scrolls | |
| CM-4 | Right after a swipe or a long press, lift the finger on an item | Edit sheet does not open. A normal tap on an item (nothing open, not selecting) still opens it | |
| CM-5 | Long press a message ~0.5s without moving | Select mode, that message checked; header "ยกเลิก · เลือกแล้ว 1 ข้อความ · ลบ"; composer hidden. Moving the finger during the press cancels it | smoke |
| CM-6 | Tap "เลือก" beside "แชทจดบันทึก" (also by keyboard: Tab + Enter) | Select mode with none checked: "แตะข้อความที่จะลบ", "ลบ" disabled. Tapping anywhere on a message toggles its round check (indigo when on); its −จ่าย/+รับ and item buttons do nothing; no swipe | smoke |
| CM-7 | Select 3 messages, "ลบ", "ยกเลิก"; then "ลบ", "ลบเลย" | Cancel keeps the 3 selected. Confirm: "ลบ 3 ข้อความ?", all gone in one save, toast, select mode ends | |
| CM-8 | Delete a loan payment message | Loan back to unpaid this month, principal left recalculated, wallet back | |
| CM-9 | Delete a card bill payment message (bill part-paid by another payment too) | Bill due again by that amount, other payments re-split (JJ-77), wallet back; bill ask row may return | |
| CM-10 | Delete a wallet-to-wallet transfer, a recurring item row and a statement import card | Both wallets back; recurring item itself stays (only this month's row goes); every row of the import goes | |
| CM-11 | Type "สวัสดี" (no amount), delete it by swipe | Gone from the chat, nothing saved; confirm says it only leaves the chat | |
| CM-12 | While "AI กำลังแยกรายการ…" shows, enter select mode | Waiting bubble and bill ask row have no check and cannot be swiped | |
| CM-13 | Go offline (or make the save fail), delete 2 messages | Messages come back, toast "บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่", still in select mode with both checked | |

### wallets (R3)

Tab "บัญชีของฉัน" > "กระเป๋าเงิน". Rows WA-8 to WA-10 cover the default wallet (JJ-39); the others do not assert how it behaves, and the last-wallet flow seeds a single wallet so it holds either way.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| WA-1 | Add a bank wallet "ออมสินทดสอบ" with ฿500 | Row shows ฿500 | smoke |
| WA-2 | Add e-Wallet ฿500, go to chat, pick it in "จ่ายจาก", send "กาแฟ 65" | Chat balance of that wallet ฿435; wallet list row ฿435 | smoke |
| WA-3 | Open a wallet's details, "แก้ไข", rename | Details title shows the new name | |
| WA-4 | Main ฿1,000 + cash ฿200. Row "บัญชีหลัก" > "โอน" to cash, ฿300 | Main ฿700, cash ฿500 | smoke |
| WA-5 | Cash wallet shows in chat chips; edit it, switch off "แสดงในปุ่ม จ่ายจาก" | Chip gone from the chat | |
| WA-5b | Main + e-Wallet. Pick e-Wallet in the chat, edit it, switch off "แสดงในปุ่ม จ่ายจาก", save, back to chat (also after reload). Then send "กาแฟ 65" (JJ-40) | No e-Wallet chip; header "คงเหลือใน บัญชีหลัก"; message paid from main. Switching on again: chip back, not selected | |
| WA-6 | Main ฿1,000 + cash. Details of cash > "ลบ" > "ลบบัญชี" | Cash leaves the list; main still ฿1,000 | |
| WA-6b | Two tabs (or devices), same user: main default + B + C. Tab 1 deletes main (B becomes default), then sets C as default. Tab 2 (not reloaded, still shows main default): details of main > "ลบ" > "ลบบัญชี" (JJ-48) | Tab 2: no error toast; once saved the badge "บัญชีหลัก" is on C (the server's default, not B), main gone, every balance as in tab 1, without reloading the page; the success toast names C (the server's default), not B (JJ-107) | e2e: `test.fixme` in wallets.spec.ts (needs Supabase, not demo mode) |
| WA-6c | Details of a wallet > "ลบ" > "ลบบัญชี" on a slow network, then log out and log in as another user before it saves (JJ-48) | The other user sees no "ลบ “…” แล้ว" toast; their chat wallet is untouched | e2e: `test.fixme` in wallets.spec.ts (needs Supabase, not demo mode) |
| WA-7 | Only one wallet. Open its details | "ลบ" is disabled and "ต้องมีอย่างน้อยหนึ่งบัญชี" shows (JJ-37) | smoke |
| WA-8 | Main ฿1,000 + e-Wallet B ฿500. Details of B > "แก้ไข" > tick "ตั้งเป็นบัญชีหลัก" (chat switch turns on) > save | Toast "ตั้ง “B” เป็นบัญชีหลักแทน “…” แล้ว"; badge "บัญชีหลัก" moves to B, B is first in the list and the chat chip row ("· หลัก"); both balances unchanged (JJ-39) | smoke |
| WA-9 | Edit the default wallet | "ตั้งเป็นบัญชีหลัก" is ticked and disabled, with the "เป็นบัญชีหลักอยู่" hint (JJ-39) | |
| WA-11 | Main + wallets A, B (spending) + one savings. Tap "จัดลำดับ" on "กระเป๋าใช้จ่าย" (hidden with 1 wallet) | Sheet "จัดลำดับบัญชี": rows under both groups, main has a lock and no handle; drag B above A (or ArrowUp on its ☰) saves at once; list, chat "จ่ายจาก" chips and pickers show B first, also after reload; preset "ชื่อ ก–ฮ / A–Z" reorders each group, main stays first (JJ-101); the tapped preset gets a purple border and tint, dragging a row to a new place clears it (same in "จัดลำดับบัตร") | |
| WA-10 | Add a wallet with "ตั้งเป็นบัญชีหลัก" ticked | Toast "เพิ่ม “…” และตั้งเป็นบัญชีหลักแล้ว"; it is first in its group with the badge, also in its details (JJ-39) | |
| WA-12 | After WA-4 (main moved ฿300 to cash). Open details of cash, then of main; tap each filter | Cash: "เงินเข้า" and "โอน" list "รับโอนจาก บัญชีหลัก" +฿300, "เงินออก" does not; box "เงินเข้าเดือนนี้" stays ฿0 with "รับโอนอีก ฿300 ไม่นับรวม". Main: "เงินออก" and "โอน" list "โอนไป …" −฿300; "เงินออกเดือนนี้" leaves it out with "โอนออกอีก ฿300 ไม่นับรวม". The same two notes show in each opened row of the wallet list. Monthly summary unchanged | |

### accounts (R3, investments)

Tab "บัญชีของฉัน" > "ลงทุน". Wallet transfers are WA-4; this is the buy / sell sheet (`TransferSheet`).

| Id | Steps | Expected | Tags |
|---|---|---|---|
| AC-1 | Add a portfolio "พอร์ตทดสอบ" with ฿10,000 | Row shows ฿10,000 | smoke |
| AC-2 | Portfolio ฿10,000. Open it, set the value to ฿12,500 (`fill`: select all, then type) | Row shows exactly ฿12,500, not ฿1,000,012,500 (JJ-106, JJ-146) | |
| AC-3 | Main ฿5,000, portfolio ฿10,000. "ซื้อเพิ่ม" ฿2,000 | Portfolio ฿12,000; chat balance of main ฿3,000 | smoke |
| AC-4 | Note the chat header "เหลือใช้ได้". Open a portfolio's "ซื้อเพิ่ม", type ฿2,000; then "ขาย/ถอน", type ฿1,000 | Sheet line "เหลือใช้ได้" (no "เงินสดคงเหลือเดือนนี้") starts at the chat figure and goes to −฿2,000 / +฿1,000 of it; empty field shows the same figure on both sides, no ฿NaN (JJ-130) | |

### categories (R4)

Opened from the avatar at the top of the chat > "หมวดหมู่".

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CA-1 | Add category "สัตว์เลี้ยงทดสอบ" with keyword "ทรายแมว" | Row shows the keyword | smoke |
| CA-2 | Seeded category: rename it and change its keyword | Row shows the new name and keyword; old name gone | |
| CA-3 | Seeded category with keyword "ทรายแมว". Send "ทรายแมว 250" | Item −฿250 carries the category badge; balance down by 250 | smoke |
| CA-4 | Open categories | App categories are listed as "แก้ไม่ได้", no edit button | |

### auth (R5, demo mode)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| AU-1 | Open logged out; tap "มีบัญชีอยู่แล้ว? เข้าสู่ระบบ" | Welcome screen with the demo-mode note; login form with email and password | smoke |
| AU-2 | Logged out > "สมัครด้วยอีเมล", password "short" | Sign-up form shows; error "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร" | |
| AU-3 | Login with any email and password | App opens on the bottom tabs | smoke |
| AU-4 | Account sheet > "ตั้งชื่อ", save a name, then "แก้ไข" and change it | The new name shows each time | |
| AU-5 | Account sheet > "ยกเลิกบัญชีและลบข้อมูลทั้งหมด" | Red button is inert until the tick is set; then "ลบบัญชีถาวร" shows "ลบบัญชีเรียบร้อยแล้ว" and demo data is cleared; no network (any outbound request fails the test) | smoke |

### cards-and-debt (JJ-49, JJ-36, JJ-51, no spec yet)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CD-1 | Card with 3 payments this month. Open the card detail | Payment history under 🧾 บิลล่าสุด; 2 newest rows show (newest on top); button "ดูประวัติการชำระทั้งหมด (อีก 1 รายการ)" with `aria-expanded=false` | |
| CD-2 | CD-1, tap the button | All 3 rows show; text "ซ่อนรายการเก่า"; `aria-expanded=true`; tap again returns to 2 rows | |
| CD-3 | Card with 1 or 2 payments | No history button | |
| CD-4 | Tap a payment row, collapsed or expanded | Edit/cancel sheet opens for that payment | |
| CD-5 | Account with one card. Open its detail, tap "ลบบัตร", then "ยืนยัน ลบบัตร" | Button shows next to "แก้ไขบัตร"; card is gone; "เพิ่มบัตรใบแรก..." prompt; "บัตรเครดิต 0 ใบ"; past rows keep the card name with "(ลบแล้ว)"; still gone after reload | |
| CD-6 | CD-5, then open chat, monthly summary, เป้าหมาย › "หนี้ & แผน" (JJ-84) and add a card again | No error or NaN; the debt plan shows loans only; the new card saves normally | |
| CD-29 | บัญชีของฉัน › บัตร & สินเชื่อ, with a card owing and a loan (JJ-84) | Switch has only "บัตรเครดิต" and "สินเชื่อ" (2 columns); under "บิลที่ยังต้องจ่าย" a row "หนี้ทั้งหมด ฿X · ดูแผนปลดหนี้ ›" with X = the debt total; tapping it opens เป้าหมาย on "หนี้ & แผน". With no card or loan debt: no row | smoke |
| CD-30 | บัญชีของฉัน › บัตร & สินเชื่อ, with a card that has credit on normal spending (e.g. ฿500) and installments left (e.g. ฿300), plus a loan (JJ-94) | The debt in "ทรัพย์สินสุทธิ" equals X in "หนี้ทั้งหมด ฿X": the card counts its installments left (฿300), credit is not netted against them; net worth = wallets + investments − X | smoke |

JJ-51 flows use the JJ-50 worked example (fake data; e2e seed `seed.billingExample()`, `app.open(store, { today: TODAY_20_DEC })` fixes today; CD-12's overpayment is seeded because the pay sheet caps a payment at the bill; CD-14 seeds the stored statement bill, the import itself is SI-*): today 20 Dec 2569; card A statement 3 / due 23, `initial_balance` 9,300 + chat charges 1 Dec ฿400, 3 Dec ฿300, 4 Dec ฿1,000, 20 Dec ฿800; card B statement 24 / due 10, charge 10 Nov ฿3,000, paid ฿3,000 on 8 Dec, charges 5 and 15 Dec ฿2,500; card C statement 10 / due 25, balance 0, charge 19 Dec ฿400; car loan ฿6,200 due 28 Dec, unpaid.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CD-7 | Worked example. Open บัญชีของฉัน > บัตร & สินเชื่อ | Top box "บิลที่ยังต้องจ่าย (บัตร + สินเชื่อ)" ฿16,200, "ครบถัดไป 23 ธ.ค."; carousel A "จ่าย ~฿10,000", B "จ่ายครบแล้ว" (tick), C "ยังไม่มีบิล" | smoke |
| CD-8 | CD-7, select card A | Header "วงเงิน ฿80,000 · วงเงินว่าง ฿68,200"; 🧾 "ต้องจ่ายรอบนี้ ~฿10,000", "ขั้นต่ำของบิลนี้ ฿800", "บิลวันที่ 3 ธ.ค. 69 · ครบกำหนดจ่าย 23 ธ.ค. 69 · อีก 3 วัน", "ดอกเบี้ยรอบหน้า ~฿133"; 🛒 "~฿1,800", "ตัดยอด 3 ม.ค. 70 · ครบกำหนด 23 ม.ค. 70"; no "วันสรุปยอด" box | |
| CD-9 | CD-8, tap "ยอดนี้คำนวณจาก" | Rows ยอดที่ใส่ไว้ตอนเพิ่มบัตร ฿9,300, ยอดรูด 4 พ.ย. – 3 ธ.ค. ฿700, total "ยอดบิลวันที่ 3 ธ.ค." ~฿10,000 | |
| CD-10 | noBill: select card C | 🧾 "ยังไม่มีบิล บิลแรกจะออกวันที่ 10 ม.ค. 70", link "มีบิลที่ยังไม่ได้จ่ายอยู่? แก้ไขยอดตามแอปธนาคาร ›" opens "อัปเดตยอดจากแอปธนาคาร" with bill and minimum empty (JJ-152); "ชำระบิล" shows (pay ahead, JJ-63); 🛒 ~฿400 | |
| CD-11 | partial: card A, "ชำระบิล", "ระบุเอง" ฿4,000, confirm | PaySheet "ตามยอด" showed ฿10,000 and "ขั้นต่ำ" ฿800 before; after: "จ่ายแล้ว ฿4,000 จาก ฿10,000", "ต้องจ่ายรอบนี้ ~฿6,000", carousel "จ่าย ~฿6,000", top box ฿12,200 | |
| CD-12 | paid: card B | 🧾 "จ่ายครบแล้ว ฿3,000"; no minimum; "ชำระบิล" shows (pay ahead, JJ-63); with nothing charged since the bill it is hidden; 🛒 ~฿2,500, "ตัดยอด 24 ธ.ค. 69 · ครบกำหนด 10 ม.ค. 70". Paying ฿12,000 on A instead shows "จ่ายล่วงหน้า ฿2,000 หักจากบิลรอบหน้า" | |
| CD-40 | Pay ahead (JJ-63). Card C (noBill): "ชำระบิล". Card B (paid): "ชำระบิล", "ระบุเอง" ฿3,000. Card A (unpaid): "ชำระบิล", "ระบุเอง" ฿11,800, then ฿11,800.01 | C: only "ยอดรูดรอบนี้ทั้งหมด" ฿400 (sub "จ่ายล่วงหน้า หักจากบิลรอบหน้า", default) and "ระบุเอง"; no minimum or interest note; subtitle "ตัดยอด 10 ม.ค. 70". Confirm ฿400: 🛒 ~฿0, 🧾 "จ่ายล่วงหน้า ฿400 หักจากบิลรอบหน้า", "ชำระบิล" gone, wallet −฿400, วงเงินว่าง +฿400; on 11 Jan the bill is ฿0. B ฿3,000: rose "ยอดที่ระบุเกินยอดที่จ่ายได้ (฿2,500)", confirm disabled. A: "ตามยอด" still ฿10,000 by default; ฿11,800 neutral grey note "จ่ายล่วงหน้า ฿1,800 จะหักจากบิลรอบหน้า", confirm enabled; ฿11,800.01 rose, disabled | |
| CD-13 | overdue: today 26 Dec, card A unpaid | Due line grey "ครบกำหนดไปแล้ว 3 วัน"; nothing red on the card detail or carousel; top box date reads "ครบกำหนด 23 ธ.ค." (not "ครบถัดไป"); on 23 Dec it reads "ครบถัดไป 23 ธ.ค." | |
| CD-14 | statement: import a statement for card A's 3 Dec statement date | Bill shows with satang and no `~` (e.g. ฿10,000.00), tag "จาก Statement", "ตรงกับใบแจ้งยอดที่นำเข้าเมื่อ {date}"; "ขั้นต่ำของบิลนี้" is the printed minimum. With "อัปเดตยอดรูดบัตรให้ตรงกับ Statement" off and a bill that differs from the printed total: `~`, no tag (JJ-141) | |
| CD-15 | shared limit: two cards in one limit group, open each | Both limit boxes show "วงเงินร่วม (2 ใบ) ฿X", chip "ใช้วงเงินร่วมกับ {other}", the same pool "ใช้ไป" and "วงเงินคงเหลือ"; "ดูว่าใช้ไปกับอะไร" lists "ใบนี้: บิลที่ยังไม่จ่าย / ยอดรูดหลังตัดรอบ / ผ่อน (ธนาคารกันวงเงิน)", "{other} ใช้ไป" and "รวมใช้ไป" (JJ-150, JJ-152) | |
| CD-16 | No card bills due and no loans | Top box "ไม่มีบิลที่ยังต้องจ่าย"; delete the card shown in detail: back to the first card, totals drop | |
| CD-17 | Card statement day 25, due day 10, typed balance ฿6,000, plan ฿3,500/month (4/10 paid before 25 Dec, added in the app before it). Today 28 Dec: "ชำระบิล" ฿4,000. On 5 Jan: "ตามยอด" (JJ-58, JJ-117) | 5 Jan PaySheet "ตามยอด" shows ฿5,500; after paying: "จ่ายครบแล้ว ฿9,500". Plan 5/10 from 25 Dec whatever was paid; plan sheet chip "งวดนี้เข้าบิลแล้ว", no "ผ่อนเดือนนี้แล้ว" button | |
| CD-18 | Statement day 5, plan ฿1,000/month, the 5 Nov bill paid on 20 Nov. On 5 Dec (statement day) pay the shown ฿1,000 (JJ-58) | Bill "จ่ายครบแล้ว" that day; plan +1 period; on 5 Jan the bill shows ฿1,000 again (not 0) | |
| CD-19 | Card with plan A (฿3,500/month, remaining ฿21,000) and plan B (฿1,000/month), both billed this cycle. Close plan A early (JJ-65), then pay the shown amount | After closing A the bill still shows ฿1,000 due (B's period); after paying it: "จ่ายครบแล้ว", B +1 period (once), A closed | |
| CD-20 | Statement day 5, typed ฿6,000, plan ฿3,500/month (4/10). On 5 Jan pay "ตามยอด" ฿9,500. Then edit that payment's วันที่ to 28 Dec (JJ-67) | Toast "ย้ายไปวันที่ 28 ธ.ค. …"; the 5 Jan bill is no longer paid in full; the plan has one period ticked, on the December bill | |
| CD-21 | CD-20 before the date edit: edit the amount to ฿3,000, then back to ฿9,500 (JJ-67) | ฿3,000: plan 4/10, period unticked. ฿9,500: plan 5/10, "จ่ายครบแล้ว" | |
| CD-22 | Statement day 3, plan ฿3,500 x 10 (1/10). Pay ฿1,000 dated 10 Nov. Import the 3 Dec statement that prints the plan's period 3/10 (plan shows 2/10). Edit the 10 Nov payment to ฿5,000; then move a 4 Dec ฿1,000 payment to 10 Nov at ฿5,000 (JJ-75) | Plan stays 2/10 after both edits. Editing a payment dated 3 Dec or later to ฿5,000 does tick: 3/10 | |
| CD-23 | CD-22 after the import: log a slip of ฿2,000 dated 20 Nov (JJ-75) | Plan stays 2/10; the slip pays normal spending | |
| CD-24 | Statement day 3, typed ฿6,000, plan ฿3,500 x 10 added before 3 Dec (0 paid), today 12 Dec. Pay ฿2,000 dated 4 Dec, then ฿2,000 dated 5 Dec. Edit the 4 Dec payment to ฿500, move it to 10 Nov, or delete it; reload (JJ-74, JJ-77, JJ-117) | The plan stays 1/10 through every edit and delete, also after reload; only the bill's due changes. Offline while editing or deleting: toast "บันทึกไม่สำเร็จ…", both payments as before | |
| CD-26 | Card A (statement day 3), today 20 Dec, every line of the 3 Dec statement already logged in chat. Import it with a printed total equal to the app's bill (or the balance switch on): review shows all rows as already recorded, tap "ยืนยันใบแจ้งยอดนี้" (JJ-57) | Done step "ยืนยันใบแจ้งยอดแล้ว"; no new rows in chat; card A bill without `~`, tag "จาก Statement", "ตรงกับใบแจ้งยอดที่นำเข้าเมื่อ {now}"; still after reload. Same in demo mode | |
| CD-27 | Card A: import a statement printed 5 Dec (or 1 Dec), then one printed 3 Nov (JJ-57) | 5 Dec / 1 Dec: bill exact "จาก Statement", no hint. Importing the 3 Nov file afterwards keeps the bill exact (newer date kept). The 3 Nov file alone: bill keeps `~`. A bill edited by hand (CD-34) also stays when an older file is imported (JJ-141) | |
| CD-28 | Card A: import a statement printed 10 Dec (JJ-57) | Done step shows "วันตัดรอบในใบแจ้งยอดคือวันที่ 10 ต่างจากที่ตั้งไว้ในบัตร (วันที่ 3)"; no button; statement day unchanged; bill keeps `~` | |
| CD-34 | Card A: "แก้ไขยอด" on the limit box, in "อัปเดตยอดจากแอปธนาคาร" type ยอดบิลเต็มจำนวน ฿7,234.56, ขั้นต่ำ ฿723, "บันทึกยอด" (JJ-141, JJ-152) | Toast "บันทึกยอดแล้ว"; bill ฿7,234.56 without `~`, tag "แก้ยอดเอง", minimum ฿723 in the bill and in "ชำระบิล" ("ตามใบแจ้งยอด หักที่จ่ายไปแล้ว"). "ใช้ไป" and "วงเงินคงเหลือ" stay as before (a bill edit never moves used). Payments from the statement date on come off; a new charge today goes to 🛒 only. Still after reload. Minimum above the total shows an error. 🧾 has no "แก้ยอดบิล" button any more | |
| CD-35 | TTB card with a plan, "แก้ไขยอด" (JJ-141, JJ-152) | Switch "ยอดใช้ไปนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด" ("ธนาคารส่วนใหญ่รวม · ttb ไม่รวม") is off (on for other banks); toggling it changes the untouched "ใช้ไป" figure. Saving without typing leaves the bill, the debt and "ใช้ไป" as they were | |
| CD-36 | Card page, card with no linked rows, no plans, no recurring (JJ-145) | Three rows "รายการที่ใช้บัตรนี้", "รายการผ่อนชำระ", "รายจ่ายประจำที่ผูกกับบัตรนี้", each "ยังไม่มีรายการ" with a "เพิ่ม" button and no ">". Tapping the row text does nothing | |
| CD-37 | Same card: "เพิ่ม" on each row in turn, fill the form and save (JJ-145) | 1st: new transaction form with this card in "จ่ายด้วย", dated today. 2nd: installment form. 3rd: recurring form. After each save you are on this card's page and the row shows its count/sum and ">". If you changed the payment method to another card or a wallet in the 1st form, the row stays "เพิ่ม" | |
| CD-38 | Card with plans and recurring charges: tap "รายการผ่อนชำระ", then back arrow, then "รายจ่ายประจำที่ผูกกับบัตรนี้" and the phone back gesture (JJ-145) | Own page each: "รายการผ่อนชำระ {card}" / "รายจ่ายประจำ {card}" with "{n} รายการ · {sum} / เดือน" (recurring: "เฉลี่ย"); nothing expands on the card page. Back returns to the same card. Items open their sheet/form; saving, deleting or moving a recurring item to another card keeps you on the page with list, count and sum updated | |
| CD-39 | On the installments page delete the last plan, then back; same for the recurring page (JJ-145) | Page stays open with "ไม่มีรายการผ่อนชำระในบัตรนี้" / "ยังไม่มีรายจ่ายประจำที่ผูกกับบัตรนี้" and the add button ("เพิ่มรายการผ่อน" / "เพิ่มรายจ่ายประจำ"); after back the row shows "เพิ่ม". Same for the linked-transactions page after deleting its last row | |
| CD-44 | Card A: in "อัปเดตยอดจากแอปธนาคาร" type "ใช้ไป" and save, then open it again and change only ยอดบิลเต็มจำนวน +฿1,500 (JJ-151, JJ-152) | Bill, minimum and ต้องจ่ายรอบนี้ follow the typed bill; "ใช้ไป" and วงเงินคงเหลือ stay exactly as typed. Still after reload | |
| CD-41 | Card A with a stored bill: "อัปเดตยอดจากแอปธนาคาร", type a new "ใช้ไป", save (JJ-151, JJ-152) | วงเงินคงเหลือ = limit − typed amount; line "อัปเดตจากแอปธนาคาร {today} · รวมรายการที่บันทึกหลังจากนั้นแล้ว"; bill, minimum, tag "แก้ยอดเอง" and card debt / เป้าปลดหนี้ unchanged. A spend logged on the card right after, same day, lowers วงเงินคงเหลือ by its amount | |
| CD-42 | Card saved before JJ-151 (never typed "ยอดที่ใช้ไป" since), open it after deploy (JJ-151) | วงเงินว่าง, bill, debt and plan figures identical to before the deploy | |
| CD-43 | Card A: in "อัปเดตยอดจากแอปธนาคาร" type "ใช้ไป" below the unpaid bill + installments left (JJ-151, JJ-152) | Warning "ยอดไม่ตรง ลองเช็กกับแอปธนาคาร" with "ยอดใช้ไป ฿X น้อยกว่าบิลที่ยังไม่จ่าย + ผ่อน (฿Y) …บันทึกต่อได้" shows as you type; "บันทึกยอด" still saves; วงเงินคงเหลือ = limit − typed amount | |
| CD-45 | "เพิ่มบัตร & สินเชื่อ" > "บัตรเครดิต": the form has no "ยอดที่ใช้ไป"; save a new card (JJ-152) | "อัปเดตยอดจากแอปธนาคาร" opens at once with "บันทึกบัตรแล้ว · กรอกยอดตอนนี้จากแอปธนาคาร"; "ข้ามไปก่อน กรอกทีหลังได้" closes it and the card stays; typing "ใช้ไป" + "บันทึกยอด" sets the card's ใช้ไป | |
| CD-46 | Card A: "แก้ไขบัตร" (JJ-152) | No วงเงิน, no "ยอดที่ใช้ไป", no installment switch; row "วงเงินและยอดตอนนี้" > "อัปเดตยอดจากแอปธนาคาร" opens the sheet. Name, bank, limit group, dates and interest still save | |
| CD-47 | Card A limit box (JJ-152) | "วงเงิน ฿X" + "แก้ไขยอด", "ใช้ไป" and "วงเงินคงเหลือ" (or "เกินวงเงิน" in red), a bar of up to 4 colours, line "ยอดนี้แอปคำนวณจากรายการที่บันทึก ยังไม่เคยอัปเดตจากแอปธนาคาร" on a card never updated. "ดูว่าใช้ไปกับอะไร": บิลที่ยังไม่จ่าย + ยอดรูดหลังตัดรอบ + ผ่อน (ธนาคารกันวงเงิน) = "รวมใช้ไป" | |
| CD-48 | Pooled card (JJ-150, JJ-152): "แก้ไขยอด" | Field "วงเงินร่วม (2 ใบ)" with "ใช้ร่วมกับ {other} · แก้ตรงนี้ วงเงินของ {other} เปลี่ยนด้วย"; hint "กรอก \"ใช้ไป\" เฉพาะของใบนี้ ไม่ใช่ยอดรวมทั้งกลุ่ม"; box "วงเงินคงเหลือรวม ฿X · ทุกใบในกลุ่มเห็นเลขเดียวกัน" and "฿lim − (ใบนี้ ฿a + {other} ฿b)". A new limit shows on both cards; "ใช้ไป" typed changes only this card | |
| CD-49 | Main ฿20,000 + savings ฿9,000 with "แสดงในปุ่ม จ่ายจาก" off. Card A: "ชำระบิล", pick the savings wallet, "ระบุเอง" ฿1,000, confirm. Then a loan: "จ่ายค่างวด", pick the savings wallet, "ระบุเอง" ฿500, confirm (JJ-154) | Both sheets list every wallet, main picked at first; no investment. Savings ฿7,500, main still ฿20,000. The chat's "จ่ายจาก" row still has no savings chip | |
| CD-31 | Statement day 25, due day 10, typed ฿6,000, plan ฿3,500/month (4/10). On 28 Dec pay ฿20,000 (bill ฿9,500, overpaid ฿10,500). Check the card on 26 Jan, 26 Feb, 26 Mar and 26 Apr (JJ-66) | 28 Dec: plan 5/10, "จ่ายล่วงหน้า ฿10,500". 26 Jan: no amount to pay, plan 6/10, credit ฿7,000 left. 26 Feb: plan 7/10, ฿3,500 left. 26 Mar: plan 8/10, ฿0 left. 26 Apr: "ต้องจ่ายรอบนี้ ~฿3,500"; paying it gives plan 9/10. Each plan period ticked once; the credit rows never show in payment history | |
| CD-25 | Statement day 3, typed ฿10,000, today 20 Dec. Add a plan by hand ฿1,000/month, 0/10 paid (JJ-56) | Card A still "ต้องจ่ายรอบนี้ ~฿10,000"; "ยอดนี้คำนวณจาก" has no installment row; top box and "เหลือใช้ได้" unchanged; "ชำระบิล" ตามยอด ฿10,000 leaves the plan 0/10. With 3/10 paid instead: bill ~฿11,000. On 4 Jan the plan's ฿1,000 is on the new bill | |

### monthly-summary (JJ-53; e2e: MS-1 to MS-8 in e2e/specs/monthly-summary.spec.ts, JJ-60)

Tab "สรุปรายเดือน". MS-1 uses the JJ-50 worked example (today 20 Dec 2569: cards A, B, C, cash ฿5,000, car loan ฿6,200 unpaid). The "สรุปบัตรทุกใบ" button opens the JJ-54 page (AS-* below).

| Id | Steps | Expected | Tags |
|---|---|---|---|
| MS-1 | Worked example, open the summary (case 3) | Boxes เงินเข้า · ใช้ไป ฿10,400 · "จ่ายหนี้ + เก็บ" ฿3,000 (B's payment); split bar "จ่ายสด/โอน ฿5,000 · รูดบัตร ฿700 · ยังไม่ตัดรอบบิล ~฿4,700" | smoke |
| MS-2 | No card, no loan; spend ฿500 cash, deposit ฿2,000 to savings | Box 3 "เก็บเงิน" ฿2,000; no split bar, no "สรุปบัตรทุกใบ" | |
| MS-3 | One card, no loan | Box 3 "จ่ายบัตร + เก็บ"; split bar shows | |
| MS-4 | Loan only (no card); pay the loan ฿6,200 this month | Box 3 "จ่ายหนี้ + เก็บ" ฿6,200; ใช้ไป and the categories do not include the loan payment; no split bar | |
| MS-5 | Recurring salary ฿30,000 due later this month, ฿2,000 income received | เงินเข้า ฿2,000 with "รอเข้า ฿30,000"; with nothing to come the "รอเข้า" line is hidden | |
| MS-6 | MS-1, switch to last month | Split shows only "จ่ายสด/โอน" and "รูดบัตร" (no "ยังไม่ตัดรอบบิล"); no "รอเข้า" | |
| MS-7 | MS-1, look at the button; then pay card A in full | "สรุปบัตรทุกใบ" with "บิลที่ยังต้องจ่าย ฿10,000 · ครบถัดไป 23 ธ.ค."; after paying "ไม่มีบิลที่ยังต้องจ่าย" | |
| MS-8 | 390×844 screen, open the summary with cards | At least half of the calendar shows without scrolling | |
| MS-9 | A card with an installment plan whose period is billed this month (JJ-61) | Under the category pie a muted line "ไม่รวมงวดผ่อนในบิล ฿X"; pie "รวม" + X = ใช้ไป; with no installment billed the line is hidden | |

### monthly-summary · รายการตามหมวด (JJ-172; e2e: none yet, follow-up ticket)

Seed: this month one own category "ค่าเลี้ยงแมว" with 2 expense rows (฿250 on a card, ฿50 cash) plus a ฿100 "อื่นๆ" row, a loan payment and an income row. Open from a category row under the pie in "ใช้จ่ายตามหมวด".

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CT-1 | Summary > "ใช้จ่ายตามหมวด" card | Each category row is a button with ">" (at least 44px tall), screen reader reads "ดูรายการหมวดค่าเลี้ยงแมว 2 รายการ ฿300"; tapping the pie or legend does nothing | |
| CT-2 | Scroll down, tap "ค่าเลี้ยงแมว" | Page: back button, colour dot, title "ค่าเลี้ยงแมว", month picker; stats "ใช้ไป ฿300" (rose) · "จำนวน 2 รายการ" · "% ของรายจ่าย 75.0%", same as the summary row; day groups newest first with "จ่าย ฿X"; rows show time · how paid · flags, −฿ amount, ">", no category badge; no filter chips; bottom nav "สรุปรายเดือน" active | smoke |
| CT-3 | CT-2, read the rows | Only the 2 own-category rows: no "อื่นๆ" row, loan payment, card bill payment, transfer or income. Open "อื่นๆ" instead: only its ฿100 row, 25.0% | |
| CT-4 | CT-2, tap a row, change its amount, save | Sheet opens; list, stats and the summary (after back) show the new amount at once; focus returns to the row | |
| CT-5 | CT-2, open a row, change its category (or date to another month), or delete it | Row leaves the list, stats update, focus goes to the next row; when the last row goes, focus on the back button and K3 shows | |
| CT-6 | CT-2, change the month with the page's picker, then back | Summary shows the same month | |
| CT-7 | CT-2, tap back | Summary at the same scroll position, focus on the "ค่าเลี้ยงแมว" row | |
| CT-8 | CT-2, pick a month with no rows in the category | "ใช้ไป ฿0" · "0 รายการ" · "0.0%", "ยังไม่มีรายจ่ายหมวดค่าเลี้ยงแมวในเดือนนี้", "ลองเลือกเดือนอื่น"; no "NaN" | |
| CT-9 | CT-2, open a row > "จัดการหมวด" in its sheet > delete "ค่าเลี้ยงแมว", close the sheets | App returns to the summary, no error; its rows count under "อื่นๆ" | |
| CT-10 | 375px and 390px, long category name (40+ chars), item name of 60 chars, amount ฿123,456.78 | Title truncates with …, stats wrap inside their boxes, rows wrap the name, nothing overflows | |

### monthly-summary · สรุปบัตรทุกใบ (JJ-54; e2e: AS-1 to AS-10 in e2e/specs/monthly-summary.spec.ts, JJ-60)

Seed: the JJ-50 worked example moved to the e2e clock (cards A statement 3 / due 23 with typed bill, B statement 24 / due 10 paid in full, C new card statement 10 / due 25; cash rows). Open from the monthly summary button "สรุปบัตรทุกใบ".

| Id | Steps | Expected | Tags |
|---|---|---|---|
| AS-1 | Summary (current month) > "สรุปบัตรทุกใบ" | Page opens; (ก) "บิลที่ยังต้องจ่ายทั้งหมด", "{n} ใบ · ครบ {date}" (one date for one card), "ครบถัดไป {d mon} ฿Z" | |
| AS-2 | AS-1, read (ข) "ยอดใช้แยกตามการตัดเงิน" | จ่ายสด/โอน · รูดบัตรอยู่ในบิลแล้ว · งวดผ่อนในบิล · ยังไม่ตัดรอบบิล (~); "ใช้ไป" equals ใช้ไป on the summary | |
| AS-3 | AS-1, read (ค) "ต้องจ่ายวันไหน" | Cards with a bill sorted by due date, paid or not (e.g. on 20 Dec a paid card due 10 Dec lists before an unpaid one due 23 Dec); paid card faded with "จ่ายครบแล้ว"; unpaid shows amount and "อีก N วัน" / "วันนี้"; new card with no bill not listed | |
| AS-4 | AS-1, read (ง) "ตัดยอดรอบถัดไป" | Every card sorted by next statement date: "ตัดยอด {d mon} · ครบกำหนด {d mon}" and ~spending this cycle | |
| AS-5 | AS-1, read (จ) | Per card, most spent first; "ยังไม่มีบิล" on the new card; "รวมทุกใบ" = รูดบัตร + งวดผ่อน + ยังไม่ตัดรอบบิล of (ข); each "ต้องจ่าย" equals the card carousel / detail amount | |
| AS-6 | Pay every bill, open the page | (ก) "ไม่มีบิลที่ยังต้องจ่าย" | |
| AS-7 | Card with a bill past its due date | Row at the top of (ค), grey "ครบกำหนดไปแล้ว N วัน" | |
| AS-8 | Summary, pick a past month, open the page | (ค), (ง) and "ยังไม่ตัดรอบบิล" hidden; (จ) shows that month's spending | |
| AS-9 | Tap back on the page | Back on the monthly summary at the same month as before | |
| AS-10 | Card with charges this month, delete the card, open the page | (จ) shows one "บัตรที่ลบแล้ว" row with those charges before "รวมทุกใบ" (no statement/due/bill lines); "รวมทุกใบ" still = รูดบัตร + งวดผ่อน + ยังไม่ตัดรอบบิล of (ข) | |

### monthly-summary · รายการทั้งหมด (JJ-78, JJ-79, no spec yet)

Seed: rows on 3 days of the current month (income, cash expense, card expense with card name, card bill payment, loan payment, deposit to savings, withdraw, wallet move), one older month with a row, one empty month. Open from the summary: "รายการทั้งหมด" next to "ใช้จ่ายรายวัน". Unit tests: `src/lib/allTransactions.test.ts`, `src/features/monthly-summary/AllTransactions.test.tsx` (JJ-171).

| Id | Steps | Expected | Tags |
|---|---|---|---|
| AT-1 | Summary on month X > "รายการทั้งหมด" | Page "รายการทั้งหมด"; dropdown shows X; only rows of X | |
| AT-2 | Read the summary (title row, summary and chips form one white band with a thin bottom border; list below is gray, each day a white rounded card with a thin border and a gap between days, header (date, lighter total) on the gray above its card, last row of a card without a bottom line; 3 equal columns, small gray label over bold value; no card; at 320px ฿1,234,567.89 does not clip) | "รับ" green, "จ่าย" rose, "ทั้งหมด" "N รายการ"; "รับ" = เงินเข้า of the summary (no "รอเข้า"); "จ่าย" = pie total; count = every row of the month; bill payments, savings, wallet moves and loan payments not in "จ่าย" | |
| AT-3 | Rows on 3 days | Days newest first, rows inside a day newest time first; header "อาทิตย์ที่ 20 ธ.ค." with " · วันนี้" on today only; right side "จ่าย ฿X · รับ ฿Y", a 0 part left out; header stays at the top while scrolling | |
| AT-4 | Read each row | Title wraps; badge; "HH:MM · เข้าบัญชี" / card name / "โอน/เงินสด"; income +green, expense −฿X, deposit −, withdraw +, loan / bill payment / wallet plain; " · บันทึกอัตโนมัติ" / " · แก้ไขแล้ว" where set | |
| AT-5 | Pick another month on the page, tap back | Summary shows that month | |
| AT-6 | Pick an empty month | Summary รับ ฿0 · จ่าย ฿0 · ทั้งหมด 0 รายการ; "ยังไม่มีรายการในเดือนนี้" and "ลองเลือกเดือนอื่น หรือพิมพ์จดในแชท" | |
| AT-7 | Row with a future date | Listed in the top day | |
| AT-8 | Delete a card used by a row | Row shows the stored card name, or "บัตร" when empty | |
| AT-9 | Seed 1,000 rows in a month, open the page, scroll to the end | Opens without a freeze (first ~100 rows, more days load on scroll); totals use every row | |
| AT-10 | Tap a row | The edit sheet of that row opens with its title, amount, category, wallet or card and date | |
| AT-11 | AT-10, save a new amount | Row, its day total and the totals bar update at once; same month and scroll | |
| AT-12 | AT-10, change the date to another day / another month | Row moves to that day group / leaves the list and the count drops by 1 | |
| AT-13 | AT-10, delete the row (also the only row of a day, and the last of the month) | Row disappears; empty day header disappears; last row shows the empty state | |
| AT-14 | Close the sheet by save, cancel or delete | Focus is on the tapped row, or the next row after a delete | |
| AT-15 | Tap a bill payment, a transfer, a loan payment, a row with a deleted card | Same sheet and save/delete behaviour as from the calendar; no crash | |
| AT-16 | Page opens | Chips "ทั้งหมด" (indigo, selected) · "รายจ่าย" · "รายรับ" · "ชำระบัตร / โอนเก็บ" under the totals bar, centered horizontally (left gap = right gap; at 320px the row scrolls and both ends are reachable); tablist/tab/`aria-selected`; list is a tabpanel labelled by the selected chip | |
| AT-17 | Tap "รายจ่าย" | Only expense rows; days without them hidden; day headers show only "จ่าย ฿X"; totals bar unchanged | |
| AT-18 | Tap "รายรับ" | Only income rows; headers "รับ ฿Y" | |
| AT-19 | Tap "ชำระบัตร / โอนเก็บ" | Only bill payments, savings deposit/withdraw, wallet moves, loan payments; headers show no total | |
| AT-20 | Filter with no rows in the month | Empty state "ยังไม่มีรายการในเดือนนี้" | |
| AT-21 | Pick "รายจ่าย", change month; then back and reopen the page | Filter stays on month change; reopened page starts on "ทั้งหมด" | |
| AT-22 | Focus a chip, press ←/→ (Home/End) | Selection and focus move between chips (wraps) | |
| AT-23 | Page opens with rows (JJ-171) | Action row between chips and list: indigo "ลบรายการที่เลือก" on the right; stays put while the list scrolls; action row text, day label, day total and the day card share the 16px side edge; header (back, title, month, รับ/จ่าย/ทั้งหมด) unchanged in every step below | |
| AT-24 | Filter or month with no rows | No action row | |
| AT-25 | Tap "ลบรายการที่เลือก" | Select mode: left "ยกเลิก" (focused) and "เลือกทั้งหมด"; right button grey, disabled; each row shows a checkbox instead of ">"; no bottom bar, no visible count | |
| AT-26 | In select mode tap rows (also a bill payment, loan payment, wallet move, deposit, withdraw, subscription row, statement-imported row) | Tap ticks / unticks, opens no sheet; ticked row light rose; button "ลบ [n] รายการ" rose; screen reader: rows are checkboxes with checked state, "เลือกแล้ว n รายการ" announced | |
| AT-27 | Month with >100 rows: "เลือกทั้งหมด", then the same button again | Every row of the month under the filter ticked (count includes rows not scrolled to); button reads "ไม่เลือกเลย"; tap unticks all | |
| AT-28 | Tick rows, then change the filter (tap or ←/→) / change the month | Nothing stays ticked | |
| AT-29 | Tick rows, "ยกเลิก" | Normal mode, nothing deleted; re-entering shows no ticks; focus on "ลบรายการที่เลือก" | |
| AT-30 | Tick 2 rows, tap "ลบ 2 รายการ" | Dialog "ลบ 2 รายการ?"; line with only non-zero groups e.g. "จ่าย ฿284 · รับ ฿500" (third group "ชำระบัตร/โอนเก็บ"); "ยอดสรุป ยอดบัตร และยอดบัญชีจะคำนวณใหม่ ลบแล้วกู้คืนไม่ได้"; "ยกเลิก" / "ลบเลย"; "ยกเลิก" keeps the ticks | |
| AT-31 | AT-30 with a bill payment, a loan payment, both, neither ticked | "ยอดบิลหรือค่างวดที่เลือกจะกลับไปเป็นยอดที่ต้องชำระ" between totals and the last line for bill / loan / both; absent for neither | |
| AT-32 | AT-30, "ลบเลย" | Rows gone, normal mode, toast "ลบ 2 รายการแล้ว", totals bar and day totals update; card bill / loan amounts owed again; focus on "ลบรายการที่เลือก" (back button when no rows are left) | |
| AT-33 | Manual: AT-30 offline, "ลบเลย" | Rows come back still ticked, select mode stays on; toast "บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่" | manual |
| AT-34 | Card page "ลบหลายรายการ" select mode (JJ-100) | Tick box and behaviour unchanged | |

### statement-import · several new cards (JJ-93, no spec yet)

Use a fake 2-card UOB statement (cards •••• 1111 and •••• 2222, one shared limit printed, due date printed), never a real one. Unit tests: `src/lib/statement/newCard.test.ts`, `src/store/statementImport.test.ts`, `src/features/statement-import/PlansCard.test.tsx`.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| SM-1 | No cards in the app. Import the 2-card statement | Review shows "พบบัตรใหม่ 2 ใบ" with both cards (name, •••• last4, balance), both ticked; bottom button "เพิ่ม 2 บัตรและบันทึก {N} รายการ" | smoke |
| SM-2 | SM-1, tap the button | No card form opens; done step names both cards under "เพิ่มบัตร … แล้ว"; each card has only its own rows and installments; card 2 shares card 1's limit (one limit in totals, not two); each card's balance = its own statement balance | smoke |
| SM-3 | SM-1, untick •••• 2222, tap "เพิ่ม 1 บัตรและบันทึก …" | Only •••• 1111 added and its rows saved; •••• 2222 not added, none of its rows saved; importing the file again offers •••• 2222 as new | |
| SM-4 | App has a UOB card •••• 1111. Import the statement | No "พบบัตรใหม่" list (one new card only); tab •••• 2222 works as before ("เพิ่มบัตรและบันทึก"); •••• 1111's rows save as before | |
| SM-5 | App has another card. Import; on tab •••• 2222 pick "เป็นบัตรที่มีอยู่แล้วในแอป" | The list disappears (one new card left); flow as before | |
| SM-6 | Statement with no due date printed (fake). SM-1, tap the button | A card form opens per card (prefilled); "‹" on the 2nd card's form: card 1 stays added, nothing imported, review still usable, card 2 still new | |
| SM-7 | Any 1-card statement (TTB, Krungsri, CardX, UOB) with an unknown card | Same as before: no list, "เพิ่มบัตรและบันทึก N รายการ" opens the card form | |
| SM-8 | Import a fake CardX statement (card •••• 1111) with an unknown card, open the card form | Bank chip "CardX" is selected (not "SCB") and the CardX chip is in the bank list with its own colour (JJ-30); a CardX card does not offer a shared limit with an "SCB" card; cards already saved as SCB stay SCB until edited | |

### bank-statement-import (JJ-43, JJ-44, no spec yet)

Use a fake statement, never a real one. Needs migration 0013. Unit tests: `src/lib/bankStatement/match.test.ts`, `review.test.ts`, `src/store/data.bank.test.ts`, `src/features/statement-import/BankStatementPage.test.tsx`.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| BS-1 | Wallet with 2,500.00; import a fake statement (opening 2,500.00, in 1,000.00, out 750.50), all rows ticked | Wallet shows 2,749.50; every saved row is in this wallet, also when it is the default wallet | |
| BS-2 | BS-1 with an extra 450.50 out row, left unticked | Wallet shows 3,200.00 | |
| BS-3 | Import the same file again, then the other-language copy of it | Every row marked "นำเข้าแล้ว", nothing new saved, balance unchanged | |
| BS-4 | Statement with the same time/amount/balance on two rows (+100, -100, +100 in one minute) | First import saves all three; re-import saves none | |
| BS-5 | Row with the same amount within 3 days as an item typed in chat (also for the default wallet) | Row starts unticked "อาจบันทึกไว้แล้ว"; leaving it unticked keeps the balance | |
| BS-6 | Row naming a card in the app (e.g. "CARDX" or "SCB credit card") | Ticked "ชำระบัตร", saved as a bill payment on that card, not an expense; a plain "SCB" transfer is not | |
| BS-7 | Row to the account holder's own name | Unticked "อาจเป็นการโอนระหว่างบัญชีตัวเอง"; ticked with the other wallet chosen it is saved as a wallet transfer, not income/expense | |
| BS-8 | Wallet with no bank saved, import; then import another account's file into it | First import remembers bank + last 4; the second does not overwrite them | |
| BS-9 | File whose running balance does not add up (`balanceChecks` false) | Nothing saved, an error is shown | |
| BS-10 | Saving fails (offline) | No rows and no bank/last-4 change stay in the wallet, error toast | |
| BS-11 | Card with a 1,000 x 10 plan and normal spending; bank statement with a payment of the full bill, then a small one | The plan moves one period, not two; next bill still has the plan's 1,000 | |
| BS-12 | Import a card statement with its payment row ticked, switch the default wallet, then import the old default wallet's bank statement with the same payment | The bank row starts unticked "อาจบันทึกไว้แล้ว", card debt not lowered twice | |
| BS-13 | Chat "+" → "นำเข้า Statement บัญชีธนาคาร" → pick a wallet → file → password → read → save | Steps 1/4 to 4/4; ‹ on step 1 returns to the chat; e-wallets and cash are not listed; ends on the wallet's details with the new rows and a toast; the chat has one "นำเข้า Statement แล้ว" card naming the wallet | smoke |
| BS-14 | Wallet details (bank or savings) → "นำเข้า Statement บัญชี (PDF)" | Opens at the file step, 1/3; no such button on e-wallet and cash; back from the details after saving goes to the wallet list, not to the import | smoke |
| BS-15 | BS-13, "เป็นบัญชีใหม่ที่ยังไม่มีในแอป", type any balance, save, then import | Form offers only bank and savings; returns to the file step with the new wallet; after import it ends exactly at the bank's closing balance | |
| BS-16 | "เปลี่ยน" on the file step, both ways in, with a file and password already there | Account list opens (4 steps from then on); file and password are kept | |
| BS-17 | File of an account another wallet is tied to | "ไฟล์นี้เป็นของบัญชีอื่น" before the review, with a button to use the right wallet | |
| BS-18 | Review: untick a row, tick it again | "เทียบยอด" goes amber "ต่างจากธนาคาร ฿X", then green; saving is allowed while amber; nothing ticked disables the button | |
| BS-19 | Tick a row marked "อาจเป็นการโอนระหว่างบัญชีตัวเอง" | The editor opens on the wallets; saved as a transfer to the one picked | |
| BS-20 | Wrong password, locked file without one, another bank's file, a picture renamed .pdf | Each shows its own message on the file step; can try again | |

### money inputs (JJ-46, no spec yet)

Every amount field uses `MoneyField` / `MoneyInput` (`src/components/ui/MoneyField.tsx`): card limit and used amount, installment per period, PaySheet "ระบุเอง", transaction amount, loan balance and monthly payment, recurring amount, wallet in / out / transfer (with the quick amount buttons), wallet balance, savings / portfolio value, deposit / withdraw, statement-import `RowEditor`. Not money, unchanged: interest rates, last 4 digits, days, installment counts, months per cycle. Run MI-1 to MI-4 on any one of them, MI-5 to MI-12 on the screen named.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| MI-1 | Type `2`, `2`, `0`, `0`, then hide the keyboard / tap elsewhere | Field shows `2` → `22` → `220` → `2,200` while typing (keyboard stays open), then `2,200.00` | smoke |
| MI-2 | Type `1000.`, then `5`, then leave; type `1234567`; delete the last digit of `2,200` | `1,000.` (dot stays) → `1,000.5` → `1,000.50`; `1,234,567`; `220` | |
| MI-3 | Type a second `.` or a third decimal; paste `฿1,234.50`; leave an empty field | The key is ignored; paste gives `1,234.50`; empty stays empty with the placeholder, never `0.00` | |
| MI-4 | In `12,345` put the caret after the comma and press Backspace; type a digit in the middle | The `2` goes (`1,345`), caret stays after the `1`; a digit typed in the middle keeps the caret right after it | |
| MI-5 | Edit a card with limit ฿100,000; tap the limit, leave it, save without changes | Opens as `100,000.00`; on tap `100,000`; saved limit unchanged | |
| MI-6 | Edit a wallet, tap the balance and leave it without typing, save | No balance adjustment is written; balance unchanged | smoke |
| MI-7 | Edit a wallet below zero (−฿1,500); type a minus in an edit balance | Opens as `-1,500.00`; minus kept; typing `-1500` shows `-1,500` and saves −1,500 | |
| MI-8 | Wallet "เงินเข้า", tap a quick amount button | Field shows it formatted (e.g. `5,000.00`) | |
| MI-9 | PaySheet "ระบุเอง" at 375px width, type `9999999.99` | `9,999,999.99` fits the box, not cut off | |
| MI-10 | Type `1500` in a transaction amount and press Enter while the field still has focus | Saved ฿1,500, same as after leaving the field | |
| MI-11 | Edit a portfolio (฿10,000) and a savings account's "ยอดเงินตอนนี้": reach the field with Tab (desktop) so the whole text is selected, type `12500`, save (JJ-106, JJ-146: a caret click still inserts at the caret) | On focus the field shows `10,000` still all selected; typing replaces it (`12,500`); saved ฿12,500 | |
| MI-12 | Statement import: edit a row, look at the amount, save without changes; edit it again, type `12345`, leave the field, save | Prefill has commas and 2 decimals, amount unchanged after saving; shows `12,345` while typing, `12,345.00` after leaving; row saved as ฿12,345 | |

### recurring items · wallet (JJ-72, JJ-73, no spec yet)

A recurring item with no card uses the wallet picked in its form (money out and money in); the default wallet when none was picked or the picked one was deleted. Needs migration 0017.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| RW-1 | Open "เพิ่มรายการประจำ" (money out) without a card | "จ่ายด้วย" lists every wallet in use (savings too), then the cards; the default wallet is selected; the hint and the auto text say "หักจาก <wallet>" | smoke |
| RW-2 | Switch to money in | Chips titled "เข้ากระเป๋า", wallets only; text reads "บันทึกเป็นรายรับเข้า <wallet>"; a wallet picked before stays picked; coming from a card, the default wallet is picked | |
| RW-3 | Open the recurring list with a non-card out item, an in item and a card item | Non-card badges show their wallet's name and colour; the card item shows its card; a long-cycle item due soon says "จะตัดจาก<wallet>" / "จะเข้า<wallet>" | |
| RW-4 | Main wallet ฿1,000, e-Wallet ฿500: add "YouTube Premium" ฿179 on the e-Wallet, billing day today | Recorded as an expense on the e-Wallet: e-Wallet ฿321, main ฿1,000; "เหลือใช้ได้" same as with main picked; reopening the item shows the e-Wallet selected | smoke |
| RW-5 | Savings wallet with "แสดงในปุ่ม “จ่ายจาก” ตอนจดในแชท" off: add "เงินเดือน" ฿30,000 into it under "เข้ากระเป๋า", day today | Recorded as income into the savings wallet; main unchanged | smoke |
| RW-6 | Pick a card, then a wallet, then a card again, save; reopen | Only the card is selected; the item has a card and no wallet (never both) | |
| RW-7 | Switch the default wallet to another one, reopen the list, the items and wait for the next charge | No item moves: old items, items saved on the old default and items on another wallet keep their wallet | smoke |
| RW-8 | Delete a wallet used by 2 active recurring items (plus one paused and one card item) | Confirm sheet says "รายการประจำ 2 รายการที่ใช้กระเป๋านี้จะเปลี่ยนไปใช้ “<default>”"; deleting the default wallet names the wallet that becomes the default; no line for a wallet no item uses | smoke |
| RW-9 | After RW-8 confirm the delete | List and form show the default wallet (no "(ลบแล้ว)" chip); the next charge goes to the default wallet; rows recorded before keep the deleted wallet | |
| RW-10 | Item on a wallet with ฿50, charge ฿179 | Still recorded; the wallet goes below zero | |
| RW-11 | Change an item's wallet after a charge this month | The recorded row stays on the old wallet; the next charge uses the new one; a charge already typed by hand this month from any wallet is not recorded twice | |
| RW-12 | Type "ค่าเน็ต 599" in the chat paid from the e-Wallet (and "เงินเดือน 30000" into savings), tap "ตั้งเป็นรายการประจำ" | Form starts on that wallet; a row with no wallet starts on the default | |
| RW-13 | Wallet with a very long name, 375px width | Name truncates in the chips, badge and long-cycle line; nothing overflows | |
| RW-14 | Before migration 0017 is applied | List loads; card items add and edit; adding an item on a wallet shows "บันทึกไม่สำเร็จ" and rolls back | |

### ลบบัตร/บัญชีแล้วรายการยังอยู่ (JJ-82, spec: e2e/specs/card-delete.spec.ts)

Soft delete: a deleted card (`deleted_at`) or investment account (`archived_at`) is hidden but its transactions keep the link.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| SD-1 | Record 2 expenses on a card, note the month total, open the card and tap "ลบบัตร" | Pop-up (JJ-97) shows a green ✓ line "รายการที่บันทึกด้วยบัตรนี้ 2 รายการยังอยู่...", red ✕ lines for plans and debt (each only when there are any), buttons "ยืนยัน ลบบัตร", "ดูรายการที่ผูกกับบัตรนี้ (2)", "ยกเลิก ไม่ลบ" | smoke |
| SD-2 | Tap "ยืนยัน ลบบัตร" | Card gone from the cards tab, card debt, limit totals and the chat pay picker; its installments and recurring items are gone | smoke |
| SD-3 | Check the chat feed, the day sheet and "รายการทั้งหมด" | Both expenses still there, card shown as "<name> (ลบแล้ว)"; month total, category pie and calendar unchanged | smoke |
| SD-4 | Open one of them to edit | "จ่ายด้วย" shows the card marked "(ลบแล้ว)" and selected; save without change keeps it; pick a wallet and the deleted chip disappears | |
| SD-5 | Add a new expense | Deleted card is not offered | |
| SD-6 | Card with no transactions: tap "ลบบัตร" | No ✓ line and no view button (D2b) | |
| SD-7 | JJ-97: pop-up, tap "ดูรายการที่ผูกกับบัตรนี้" | Full-screen list of this card's rows from every month (refunds too), by day, newest first; header count and sum match; the pop-up is fully covered by the list; nothing deleted | |
| SD-8 | In the list tap a row, delete it (or move it to another card) | Row leaves the list; count and sum update; with none left: "ไม่มีรายการที่ผูกกับบัตรนี้แล้ว" | |
| SD-9 | List: back arrow and "ลบบัตรนี้" return to the pop-up with the new count; "ไม่ลบบัตร" returns to the card page, no pop-up. Backdrop, Escape and "ยกเลิก ไม่ลบ" close the pop-up | Nothing changed | |
| SD-10 | Savings account and an investment account, each with a deposit: delete each (savings from its details, investment from its form) | Confirm says "มี 1 รายการผูกกับบัญชีนี้ รายการจะยังอยู่"; account gone from the list and the invested total; deposit still in chat as "<name> (ลบแล้ว)"; cash left unchanged | |
| SD-11 | Delete while offline | Toast, card with its installments and recurring items comes back; rows unchanged | fixme: manual (demo store has no remote, save cannot fail) |
| SD-12 | JJ-100: list with 3+ rows, tap "ลบหลายรายการ" | Button becomes "ยกเลิก", left shows "เลือกแล้ว (0) รายการ"; rows show empty checkboxes instead of chevrons; note "ติ๊กรายการที่ต้องการลบ เลือกได้หลายรายการ"; bottom bar "เลือกทั้งหมด" and grey disabled "ลบรายการ". Empty list: no "ลบหลายรายการ" button | |
| SD-13 | Tick 2 rows (tapping opens no form), then "เลือกทั้งหมด", then "ไม่เลือกเลย" | Count, note "เลือกแล้ว {k} รายการ · รวม {sum}" and "ลบ {k} รายการ" follow each tap; label toggles เลือกทั้งหมด / ไม่เลือกเลย | |
| SD-14 | Tick 2, "ลบ 2 รายการ", then "ยกเลิก" in the confirm | Confirm "ลบ 2 รายการ?" with "รวม {sum} · รายการจะหายจากประวัติและสรุปรายเดือน กู้คืนไม่ได้"; after ยกเลิก nothing deleted, still 2 ticked | |
| SD-15 | "ลบ 2 รายการ" → "ลบเลย" | Select mode ends; exactly those 2 rows gone from the list, chat, day sheet and month total; header count, sum and the pop-up count drop by 2; card balance updated | smoke |
| SD-16 | Same as SD-15 while offline | Toast "บันทึกไม่สำเร็จ...", both rows come back, nothing deleted after reload | fixme: manual (demo store has no remote, save cannot fail) |
| SD-17 | In select mode tap back (or "ยกเลิก" on the row), then reopen the list | Select mode is off and nothing is ticked | |
| SD-18 | Open a card page that has linked rows | Row "รายการที่ใช้บัตรนี้" under this cycle with "{n} รายการ · รวม {sum}"; with no rows the row says "ยังไม่มีรายการ" and shows "เพิ่ม" instead of ">" (JJ-145) | smoke |
| SD-19 | Tap the row | Linked rows page in view mode: note "แตะรายการเพื่อแก้ไขหรือลบ", no "ไม่ลบบัตร / ลบบัตรนี้" bar; back returns to the card page | |
| SD-20 | In view mode edit a row, delete a row, and use "ลบหลายรายการ" | Works as in SD-13 to SD-15; after back, the count and sum on the card page row are updated; the delete pop-up flow (SD-7 to SD-17) is unchanged | |

### เป้าหมาย data (JJ-83, no UI yet, no spec yet)

Goal table, store actions and goal math only; the screens come with JJ-84 to JJ-86, which extend these rows. Until then the checks are on the database (Supabase SQL editor, two test users) and in the unit tests (`src/lib/goals.test.ts`, `src/store/data.goals.test.ts`).

| Id | Steps | Expected | Tags |
|---|---|---|---|
| GD-1 | Run `0016_goals.sql` twice | Both runs succeed; `goals` has RLS on and 4 policies (select, insert, update, delete) | |
| GD-2 | As user A, select, insert or update a goal of user B, or insert a savings goal with B's wallet as `account_id` | No rows / refused | |
| GD-3 | Insert a second `active` goal of the same kind for one user | Refused by `goals_one_active`; a `debt` and a `save` goal can both be active | |
| GD-4 | Delete a test user | Their goals are gone | |
| GD-5 | Log in after the deploy, before the migration ran | App loads as before (no goals table: no goals, no error) | |
| GD-6 | (JJ-88, unit tests until JJ-86) Set a savings goal today with a monthly amount, deposit nothing; check again the day before and on the same day next month (month-end start: the last day of next month) | On track from the start day until the day before the mark; behind by one monthly amount from the mark day; on track again once that amount is deposited. A withdrawal below the start balance before the mark shows behind | |

### เป้าปลดหนี้: ตั้งเป้า (JJ-84; spec: DG-1, DG-2, DG-3, DG-5)

Fake data: today 24 Dec 2569; card owing ฿30,000; personal loan with ฿70,000 left; no payments in the last 3 months unless the row says so.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| DG-1 | Open the app | Bottom bar has 4 items: แชทจดบันทึก, สรุปรายเดือน, บัญชีของฉัน, เป้าหมาย (JJ-91); each about 44 px or more tall; active item indigo | smoke |
| DG-2 | Tap เป้าหมาย | Title "เป้าหมาย"; no "สุขภาพการเงิน" and no switch; card "หนี้ 2 ก้อน · รวม ฿100,000", button "ตั้งเป้าปลดหนี้"; below it "หนี้คงเหลือทั้งหมด" ฿100,000 (same total), then "ลำดับการปิดหนี้ที่แนะนำ" with its Avalanche/Snowball toggle | smoke |
| DG-3 | DG-2, tap "ตั้งเป้าปลดหนี้" | "อยากปลดหนี้ให้หมดภายในเมื่อไร?"; "ตามที่จ่ายอยู่ตอนนี้" greyed with "ยังไม่มีข้อมูลการจ่าย 3 เดือนล่าสุด"; 12 / 24 / 36 months show "หมด พ.ย. 70 / พ.ย. 71 / พ.ย. 72" and "ต้องจ่ายเดือนละ ฿8,334 / ฿4,167 / ฿2,778", 12 months picked; last row "กำหนดเอง" with no input until picked (JJ-112); no "ที่จ่ายอยู่" comparison; note "… ยังไม่รวมดอกเบี้ยที่จะเกิด …" | |
| DG-4 | DG-3, tap "กลับ" | Back on DG-2, nothing saved | |
| DG-5 | DG-3, pick "ภายใน 12 เดือน", tap "เริ่มเป้าปลดหนี้" | Back on the page: G3 (see GP-1) with "เป้าปลดหนี้ · ปลดหมดภายใน พ.ย. 70" and "แก้เป้า"; no "ตั้งเป้าปลดหนี้"; one active debt goal in `goals` (target_month 2027-11-01, start_amount 100000, 2 start_items); still after reload | |
| DG-6 | DG-5, "แก้เป้า", pick 24 months, save | "ภายใน 12 เดือน" was pre-selected; after save G3 reads "ปลดหมดภายใน พ.ย. 71" and a lower "ต้องจ่ายเดือนละ"; `start_date`, `start_amount`, `start_items` unchanged | |
| DG-7 | Total ฿90,000, loan payments ฿10,000 in each of Sep, Oct, Nov. Open G2 | "ตามที่จ่ายอยู่ตอนนี้": 9 เดือน, ฿10,000, "เท่าที่จ่ายอยู่"; 12 months ฿7,500 "น้อยกว่าที่จ่ายอยู่ ฿2,500"; 36 months ฿2,500 "น้อยกว่าที่จ่ายอยู่ ฿7,500"; "กำหนดเอง" 6: ฿15,000 "มากกว่าที่จ่ายอยู่ ฿5,000" | |
| DG-8 | No card or loan debt, no goal. Open เป้าหมาย | No "ตั้งเป้าปลดหนี้"; the savings start (S1, JJ-86) shows instead: see SG-1 | |
| DG-9 | Offline, DG-3 confirm | Toast "บันทึกไม่สำเร็จ…"; stays on the choice screen; no goal | |
| DG-10 | (JJ-89) No loan; the card has a credit of ฿500 on normal spending and one installment plan with ฿300 left. Open เป้าหมาย, then set a 12-month goal | Card reads "หนี้ 1 ก้อน · รวม ฿300" (never "0 ก้อน" beside a total above 0); "หนี้คงเหลือทั้งหมด" ฿300; the saved goal has 1 start_item (the card, balance 300) and 0% paid | |
| DG-11 | (JJ-90) DG-10 data, plus a second card with credit ฿100 and ฿300 installments left. Open เป้าหมาย, look at "ลำดับการปิดหนี้ที่แนะนำ" in both Avalanche and Snowball | Both cards listed, each "คงเหลือ ฿300" (not ฿0 / ฿200); "หนี้ 2 ก้อน · รวม ฿600"; the list adds up to "หนี้คงเหลือทั้งหมด" ฿600 | |
| DG-12 | (JJ-112) DG-3, pick "กำหนดเอง", type 6, tap "เริ่มเป้าปลดหนี้" | Before typing: hint "ใส่ได้ 1–120 เดือน", save disabled. With 6: "หมด พ.ค. 70", "ต้องจ่ายเดือนละ ฿16,667". Saved: target_month 2027-05-01, monthly_amount 16667, 2 start_items; G3 "ปลดหมดภายใน พ.ค. 70" | |
| DG-13 | (JJ-112) DG-3, "กำหนดเอง", type in turn 1, 120, 0, 121, 1.5, then clear it | 1: "หมด ธ.ค. 69", ฿100,000; 120: "หมด พ.ย. 79", ฿834; 0, 121, 1.5 and empty: no amount or month, hint "ใส่ได้ 1–120 เดือน", save disabled | |
| DG-14 | (JJ-112) DG-12, "แก้เป้า" (also a goal saved earlier with 9 or 18 months) | "กำหนดเอง" picked with the months left (6) and the goal's own target month; change to 10 and save: "ปลดหมดภายใน ก.ย. 70"; `start_date`, `start_amount`, `start_items` unchanged | |
| DG-15 | (JJ-112) DG-12 at 375 px, on an iPhone | Nothing overflows sideways; tapping the months field opens the number keypad without zooming | |

### เป้าเก็บเงิน (JJ-86, no spec yet: waits for JJ-138, which moves the goal onto a savings wallet)

Fake data: today 24 Dec 2569; no card or loan debt; default wallet "บัญชีหลัก" ฿50,000; savings wallet "ออมทั่วไป" ฿12,000.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| SG-1 | Open เป้าหมาย | Praise line "ไม่มีหนี้คงค้างแล้ว เยี่ยมมาก!"; chips เที่ยว, เงินสำรองฉุกเฉิน, ของชิ้นใหญ่, ตั้งเอง; button "ตั้งเป้าเก็บเงิน" | smoke |
| SG-2 | SG-1, tap "เที่ยว" | S2: ชื่อเป้า "เที่ยว"; month "พฤศจิกายน 2570 · 12 เดือน" picked (first choice มกราคม 2570), closed field with a chevron; tapping it opens the app's own list (not the phone's select menu) under the field at its width, one line per month, the picked month indigo and in view; picking, tapping outside or Esc closes it (keyboard: arrows, Enter, Esc); wallet "สร้างกระเป๋าเงินเก็บใหม่ชื่อ “เที่ยว”" picked, "ออมทั่วไป ฿12,000" also listed; start disabled until an amount | |
| SG-3 | SG-2, amount 60000 | The field shows "60,000" while typing and "60,000.00" after leaving it (also prefilled so in "แก้เป้า"); "ต้องเก็บเดือนละ ฿5,000"; pick "ออมทั่วไป": ฿4,000; amount 12000 with "ออมทั่วไป": "กระเป๋านี้มียอดถึงเป้าแล้ว" and start disabled | |
| SG-4 | SG-2, amount 60000, new wallet, "เริ่มเป้าเก็บเงิน" | S3 "เที่ยว": เก็บได้ 0%, เก็บได้แล้ว ฿0, ต้องเก็บเดือนละ ฿5,000, ถึงเป้าภายใน พฤศจิกายน 2570, "ตามแผนแล้ว"; บัญชีของฉัน › เงินเก็บ has a new wallet "เที่ยว" ฿0; still after reload | smoke |
| SG-5 | SG-4, "โอนเข้าเป้านี้" | Transfer sheet in "โอน" mode from "บัญชีหลัก" with "เที่ยว" already picked as the destination; both can be changed. After a ฿15,000 transfer: ring "เก็บได้ 25%", "เก็บได้แล้ว ฿15,000" = the wallet row in บัญชีของฉัน; 25% "ผ่านแล้ว", 50% "ใกล้แล้ว" | smoke |
| SG-6 | SG-5, from wallet "เที่ยว" transfer ฿5,000 out | ฿10,000, 16%; 25% back to "ใกล้แล้ว"; no red, no blaming words (amber "ยังขาดอีก…" only once a month has passed) | |
| SG-7 | SG-5, "แก้เป้า", change name, and month from the dropdown (scroll to the last one and back), save | No wallet field; the card shows the new name and month; `start_amount` and `start_date` unchanged | |
| SG-8 | SG-5, บัญชีของฉัน › "เที่ยว" › ลบ | Delete sheet shows "กระเป๋านี้ผูกกับเป้า “เที่ยว” อยู่" (warning, delete still allowed). Delete, open เป้าหมาย | "กระเป๋าของเป้านี้ถูกลบแล้ว" with "เลือกกระเป๋าใหม่" and "เลิกเป้านี้" | smoke |
| SG-9 | SG-8, "เลือกกระเป๋าใหม่", pick "ออมทั่วไป", save | Only the wallet field shown; S3 back on "ออมทั่วไป" with its balance; goal `start_amount` = that balance, `start_date` today | |
| SG-10 | Goal wallet balance ≥ target | "ถึงเป้าแล้ว!", 100%, "ตั้งเป้าใหม่" and "เสร็จ"; "เสร็จ" saves status `done` and S1 shows; the money stays in the wallet | |
| SG-11 | Target month in the past, not reached | Amber "เลยเดือนเป้ามาแล้ว · ยังขาด ฿X" with "ตั้งเดือนใหม่" (→ S2 edit) | |
| SG-12 | Card owing ฿30,000, no savings goal. Open เป้าหมาย | Under the debt goal card "หรือตั้งเป้าเก็บเงินควบคู่ไปด้วย" → S2; after starting, the debt card and the savings card both show | |
| SG-13 | Offline after the wallet was added (new wallet, goal save fails) | Toast "สร้างกระเป๋าแล้ว แต่ตั้งเป้าไม่สำเร็จ ลองกดอีกครั้ง"; the wallet stays and is now picked; no goal; tapping again adds no second wallet | |

### เป้าปลดหนี้: ระหว่างทาง (JJ-85; spec: GP-1, GP-9)

Fake data: as DG-12 (goal set 24 Dec 2569, "กำหนดเอง" 6 months, target พ.ค. 70, start ฿100,000 over a card ฿30,000 and a personal loan ฿70,000), no payments yet unless the row says so.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| GP-1 | Open เป้าหมาย › "หนี้ & แผน" | Ring "ปลดแล้ว 0%"; "จ่ายไปแล้ว ฿0"; "ปิดได้แล้ว 0 จาก 2 ก้อน"; "ต้องจ่ายเดือนละ ฿16,667" with "ยังไม่รวมดอกเบี้ยที่จะเกิด"; "เดือนนี้จ่ายแล้ว ฿0", amber bar "ยังขาดอีก ฿16,667 เดือนนี้"; milestones ปลดหนี้ 10% (ใกล้แล้ว), 25%, 50%, หมด, ปิด <card>, ปิด <loan>; "หนี้คงเหลือทั้งหมด ฿100,000"; list "ลำดับการปิดหนี้ที่แนะนำ · ยอดน้อยก่อน": card ฿30,000 then loan ฿70,000; no Avalanche toggle; "เลิกเป้านี้" at the bottom; nothing red | smoke |
| GP-2 | GP-1, in chat record a card payment ฿10,000 today, back to Goals | "เดือนนี้จ่ายแล้ว ฿10,000"; bar amber "ยังขาดอีก ฿6,667 เดือนนี้"; ring 10%; "ปลดหนี้ 10%" green ✓ "ผ่านแล้ว", "ปลดหนี้ 25%" "ใกล้แล้ว" | |
| GP-3 | GP-2, record a card payment ฿20,000 | Card at the top of the list with ✓ "ปิดแล้ว"; "ปิดได้แล้ว 1 จาก 2 ก้อน"; "ปิด <card>" ผ่านแล้ว; ring 30%; bar green "ตามเป้าแล้ว" | |
| GP-4 | GP-3, delete the ฿20,000 payment | Card back as open ฿20,000; "ปิด <card>" no longer passed; bar amber again; ring 10% | |
| GP-5 | GP-1, add a new loan with ฿30,000 left | "มีหนี้ก้อนใหม่เข้ามาในเป้า" (grey); "จาก 3 ก้อน"; "หนี้คงเหลือทั้งหมด ฿130,000" | |
| GP-6 | GP-1, delete the card | It leaves the list and milestones; "จาก 1 ก้อน"; ring stays 0%; no celebration | |
| GP-7 | Pay the card and the loan off | Ring 100% green, every milestone ✓, "ปลดหนี้หมดแล้ว!", button "เสร็จ"; tap it: goal status `done`, page shows "ไม่มีหนี้คงค้าง" | |
| GP-8 | Set the device date to Jun 2570 (after the target), debt left | Amber "เลยเดือนเป้ามาแล้ว · ยังเหลือ ฿X"; "ต้องจ่ายเดือนละ" = X; "ตั้งเดือนเป้าใหม่" opens G2 with "หนี้ที่เหลือตอนนี้ ฿X" and 12 months picked | |
| GP-9 | GP-1, "เลิกเป้านี้" › "เลิกเป้า" | Goal status `ended`; G1 "ตั้งเป้าปลดหนี้" and the Avalanche/Snowball plan are back | |
| GP-10 | Card ฿30,000 paid ฿10,000 but ฿8,000 new spending on it | One grey line "มียอดรูดใหม่ ฿8,000 ตั้งแต่เริ่มเป้า" | |
| GP-11 | GP-7 (reached, no savings goal) | "ตั้งเป้าเก็บเงินต่อ" shows under "เสร็จ"; tap: S2 "ตั้งเป้าเก็บเงิน" opens with an empty name; back: reached screen intact, goal still active; start a goal: back on the reached screen, savings card shows, the button is gone, "เสร็จ" still works. Hidden when a savings goal exists or the goal is not reached. No spec yet | |
| GP-12 | Debt goal card at 0% paid, then after a partial payment | At 0% the whole ring track is clearly visible (medium indigo) on the light indigo card; after a partial payment the dark indigo arc is easy to tell apart from the track. No spec yet | |

### cards-and-debt · R6 (JJ-45b)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CD-31 | บัญชีของฉัน > บัตร & สินเชื่อ > "เพิ่มบัตร & สินเชื่อ" > บัตรเครดิต. Pick KBank, name, last four, limit ฿30,000, balance 0, statement day 25, due day 10, "บันทึกบัตร" | "บัตรเครดิต 1 ใบ"; limit line "วงเงิน ฿30,000 · วงเงินว่าง ฿30,000" | smoke |
| CD-32 | Card with ฿6,000 owing (limit ฿50,000), main wallet ฿20,000. "ชำระบิล" > "ยืนยันชำระ ฿6,000" | Bill "จ่ายครบแล้ว"; free limit goes from ฿44,000 to ฿50,000 | smoke |
| CD-33 | Two cards in one limit group (limit ฿80,000, owing ฿10,000 and ฿2,000). Select each in the carousel (JJ-36) | Both show "วงเงินร่วม ฿80,000 · วงเงินว่าง ฿68,000" | |
| CD-34 | Add installment on a card: type ยอดผ่อนทั้งหมด 24,000, งวด 10, ดอกเบี้ย 0.74. Then overwrite ยอดต่องวด, then change the rate. Open an existing plan to edit (JJ-01) | ยอดต่องวด fills 2,577.60; the overwritten value stays until the rate/price/months change again; empty rate leaves ยอดต่องวด untouched. Saved plan holds only the ยอดต่องวด (no rate stored); edit form shows the helper fields empty | |

### loans · R7 (JJ-45b)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| LN-1 | บัตร & สินเชื่อ > สินเชื่อ tab > add a loan (name, ฿24,000, ฿2,000/month, day 5). Then open เป้าหมาย | Loan row with ฿24,000; "ลำดับการปิดหนี้ที่แนะนำ" lists it as 1 | smoke |
| LN-2 | One card (฿3,000, 16%/year) and one loan (฿20,000, 5%). Open เป้าหมาย | Payoff order: 1 the card, 2 the loan (highest interest first) | |
| LN-3 | Loan ฿120,000, 6%, ฿2,000/month, 72 periods (10 paid); wallets บัญชีหลัก (default) and เงินสด. Tap "จ่ายค่างวด ฿2,000" (JJ-142) | Sheet "จ่ายค่างวด": "ค่างวดนี้" ฿2,000 picked, "ระบุเอง", "ปิดยอดทั้งหมด" ฿120,600; บัญชีหลัก picked. "ระบุเอง" ฿5,200 + เงินสด, save → row "งวดนี้จ่ายแล้ว ฿5,200", งวด 11/72, balance ฿115,400, เงินสด −฿5,200. Empty or 0 cannot be saved; ฿1,000 warns "ต่ำกว่าค่างวด", above ฿120,600 warns "เกินยอดปิดทั้งหมด", both still save | smoke |
| LN-4 | After LN-3: "โปะเพิ่ม" > "ระบุเอง" ฿3,000 > save | No "ค่างวดนี้" in the sheet; new line "โปะเพิ่ม ฿3,000"; balance −฿3,000 in full; งวด still 11/72, no due date again; "จ่ายหนี้ + เก็บ" +฿3,000, ใช้ไป unchanged; debt goal progress +฿3,000. Edit the loan (แก้ไข): balance and periods typed show exactly | |
| LN-5 | Loan as LN-3, nothing paid this month: "ปิดยอดทั้งหมด" ฿120,600 > save. Then again with a regular payment first and "โปะเพิ่ม" > "ปิดยอดทั้งหมด" | Balance ฿0, "ผ่อนครบแล้ว", no pay buttons; this month's payment lines still listed with "แก้ยอดที่จ่าย" / "ยกเลิกการจ่าย". Second case: extra pay-off is the balance only (no interest) and ends at ฿0 too | |
| LN-6 | After LN-4: "ยกเลิกการจ่าย" on the "โปะเพิ่ม" line, then "แก้ยอดที่จ่าย" on "งวดนี้จ่ายแล้ว" > pick another wallet > save. Open "แก้ไข" on an old loan payment and save untouched | Only the extra row is gone (balance back up ฿3,000, period kept); edit moves the money to the new wallet, still a period of the same loan; the old row keeps its wallet. "ยกเลิกการจ่าย" ends at the right edge of the row (under the arrow) at 375 and 430 px; the full amount and both buttons are visible, wrapping if needed; buttons ≥ 40 px high | |
| LN-7 | Three loans, two with the same name, one paid this month (JJ-153). Look at the list, then tap each row (name, balance or arrow) | Every row has the › arrow; only the paid loan shows "แก้ยอดที่จ่าย" / "ยกเลิกการจ่าย"; each row opens "แก้ไขสินเชื่อ" of its own loan, with the delete button | |

### subscriptions · R8 (JJ-45b)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| SU-1 | บัญชีของฉัน > "รายการประจำ" > "เพิ่ม" > name, ฿199, day 20, "เพิ่มรายการประจำ" | Item listed with ฿199 | smoke |
| SU-2 | Automatic item ฿199 on day 5, today 15 Dec, not yet billed. Open สรุปรายเดือน, then the chat | Summary "ใช้ไป" ฿199 (it was recorded on load); chat balance of the main wallet ฿1,000 → ฿801 | |

### statement-import · R9 (JJ-45b)

The PDF is built by `e2e/fixtures/pdf.ts` from made-up lines (`e2e/fixtures/cardxStatement.ts`, CardX layout, card ending 1111, closing 23 Nov, rows add up to ฿9,000), never a real file. The locked version uses the fake password in that fixture.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| SI-1 | Card "CardX •••• 1111" (statement day 23, due 13). Chat "+" > "นำเข้า Statement บัตรเครดิต", pick the fake PDF, "เริ่มอ่าน Statement" | Review shows the card, "พบบัตรในแอป", "พร้อมบันทึก 3" (the ฿4,000 payment is not ticked); "บันทึก 3 รายการ" > "บันทึกแล้ว 3 รายการ"; "ดูในสรุปรายเดือน" opens the summary tab | smoke |
| SI-2 | Same, locked PDF; type the fake password in "รหัสเปิดไฟล์ PDF" before reading | Same review as SI-1 | |

JJ-159: if SI-1/SI-2 lose the open sheet (page logs a navigation to `/`), suspect a dev-server dependency re-optimize reload; `optimizeDeps.include` in `vite.config.ts` pre-bundles the lazy-chunk deps.

### qr-slip-scanner · R10 (JJ-45b, JJ-104)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| SL-1 | Chat "+" > "สลิปจากธนาคาร", pick a fake slip image | Result sheet shows the amount; saves as an expense. **Automated (JJ-104):** tesseract needs a CDN download the route guard blocks, so the OCR text is stubbed with `VITE_E2E_SLIP_TEXT` (set only in `playwright.config.ts`; made-up ฿1,234.56). Image pick, text parsing, result sheet and save run for real; tesseract itself is not exercised. JJ-147: no React console errors on this flow (the scroll effect must return nothing, new Chrome returns a Promise from `scrollIntoView`) **JJ-165:** after the read the sheet shows only "สรุปสลิป" (subtitle "ตรวจให้ถูกต้องก่อนบันทึก", back button on the left, no X, no upload tiles or statement buttons), with the amber remark "เช็กอีกครั้งว่าจ่ายจากบัญชีนี้ใช่ไหม แตะเพื่อเปลี่ยนได้" right under "จ่ายด้วย" ("บัตรนี้" when a card is picked, follows a change of pick; none when there is no wallet or card). Save closes the sheet in one tap and one later phone back does not reopen it. The read error and progress stay on the menu | |
| SL-2 | JJ-118 multi-slip import. Chat "+" > "สลิปจากธนาคาร", pick 3 fake slip images at once (one clean, one the same ref as the clean one, one missing its amount) | Progress "กำลังอ่านสลิป n/3", then a list: row 1 ticked, row 2 "ซ้ำ" and cannot be ticked, row 3 has "กรอกเพิ่ม". "กรอกเพิ่ม" opens the form on top; after saving there the list is still there and the row shows "บันทึกแล้ว". Save button "บันทึก 1 สลิป" saves only the ticked rows (one chat message each) and shows one toast "บันทึก 1 สลิปแล้ว". Picking 1 image keeps the SL-1 flow (no list). Picking 12 reads 10 and shows "เลือกได้ครั้งละ 10 สลิป". Closing the sheet while reading saves nothing. **Manual only** (e2e skipped: ba follow-up) **JJ-165:** the list takes over the sheet: title "สรุปสลิป N รายการ", the "เลือกได้ครั้งละ 10" message on it, the remark "เช็กอีกครั้งว่าแต่ละสลิปจ่ายถูกบัญชีหรือบัตรไหม แตะเพื่อเปลี่ยนได้" once above save (none when no row can be saved). Save closes the sheet in one tap | |
| SL-3 | Read one slip as in SL-1. Tap "หมวดที่ตรวจพบ", pick another category; tap "จ่ายด้วย", pick another wallet, also one set to not show in the chat. Save. Repeat with a card | Choices open under the row and close after a pick; the row shows the pick and the label turns to "หมวด". Typing a caption afterwards does not change a picked category. "หมวดใหม่" opens the category form over the sheet and the new category is selected on return. The saved item has the picked category and wallet/card, and the wallet/card picked in the chat bar is unchanged. **Manual only** (e2e skipped: ba follow-up) **JJ-165:** "หมวดใหม่" opened from the summary and closed (save, X or phone back) returns to the same summary with the picks kept | |
| SL-4 | Read several slips as in SL-2 with two ready rows. On row 1 pick another category and another wallet or card, leave row 2, save both | Each ready row has its own "หมวดที่ตรวจพบ" and "จ่ายด้วย" rows; a pick changes only that row and stays after "กรอกเพิ่ม" or "หมวดใหม่" was opened and closed. Row 1 is saved with the picks, row 2 with what was detected; the chat bar's wallet/card is unchanged. Rows marked duplicate, unreadable or "กรอกเพิ่ม" have no pickers. **Manual only** (e2e skipped: ba follow-up) **JJ-165:** same after "กรอกเพิ่ม": back on the same list, picks kept | |
| SL-5 | JJ-165: read one slip (or several), type a caption and change a pick. Tap "ย้อนกลับ"; read again; then press the phone back (and Escape on desktop); read again; tap the dark area outside the sheet | Each back returns to the upload menu with the sheet still open and nothing saved; the next read starts with an empty caption and default picks. Backdrop tap on the summary does nothing (on the menu it still closes the sheet). Back on the menu closes the sheet. Forward after save or back never shows an empty summary. After a page reload the sheet is closed. **Manual only** (check phone back on real Android Chrome and iOS Safari; e2e: ba follow-up) | |

### ai · R11 (JJ-45b)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| AI-1 | Avatar > "นโยบายความเป็นส่วนตัว" | Privacy page opens with its sections incl. "การใช้ AI (เฉพาะเมื่อคุณยินยอม)" | smoke |
| AI-2 | First open with AI on (e2e build flag `VITE_E2E_AI` + `localStorage e2e:ai`, `aiAvailable` in src/lib/aiAvailable.ts): consent sheet; tick 18+, accept; type "ข้าวสี่สิบ" (mocked `ai-parse`) | Entry "ข้าว" ฿40 logged from the stubbed reply; one request `{text}` sent | @ai |
| AI-3 | Same start; "ไม่ยอมรับ · ใช้โหมดพิมพ์อย่างเดียว"; type "ข้าว 40" | "โหมดพิมพ์" banner; entry logged manually; no `ai-parse` call | @ai |
| AI-4 | AI-2 start; mocked `ai-parse` answers 429 `{ error: "limit" }` (JJ-120). Type text the keywords can read but are unsure of (sent to AI), e.g. "ข้าว 40 บาท ร้านป้า" | Entry saved from the keyword result; no "AI ไม่ว่าง" toast, no other toast | @ai |
| AI-5 | Same 429 stub; hold the mic and record a voice clip | Toast "ใช้ AI ครบ 50 ครั้งของวันนี้แล้ว พิมพ์แทนได้เลย"; nothing saved | @ai |
| AI-6 | Real backend (manual, not e2e): call `ai-parse` 51 times in one Bangkok day as one user; then after 00:00 Asia/Bangkok once more. Also try `update`/`delete`/`insert` on `ai_usage` via the REST API with the user token | Calls 1–50 answer normally (even when Gemini fails they count); call 51 → 429 `limit`; after midnight → 200 again. REST writes on `ai_usage` are refused (no grant / no policy); `select` shows only own rows | manual |

### monthly-summary · R12 (JJ-45b)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| MS-1 | Income ฿30,000, expense ฿40 (อาหาร), automatic ฿199 item on day 5, card owing ฿3,000. Open สรุปรายเดือน | "เงินเข้า" ฿30,000; "ใช้ไป" ฿239; "บิลที่ยังต้องจ่าย ฿3,000"; the อาหาร row ฿40 | smoke |

### การ์ดฉลองในแชท (JJ-87, no spec yet)

Setup: demo user with an active debt goal as in GP-1 (card ฿30,000, loan ฿70,000, nothing paid). The card is computed on the device, never stored; "shown" ids sit in local storage (`jodjai:goal-card-shown`, `jodjai:goal-milestones`).

| ID | Steps | Expected | Tag |
|---|---|---|---|
| GC-1 | In chat record a card payment ฿10,000 | Under the reply: one card "เป้าปลดหนี้ · จุดหมายใหม่" with "ถึงจุดหมาย 10% แล้ว", "ปิดได้แล้ว 0 จาก 2 ก้อน · ปลดไปแล้ว 10%", "ก้อนต่อไป: <card> เหลือ ฿20,000"; no "ปิดหนี้ …" line | smoke |
| GC-2 | GC-1, pay the card's ฿20,000 from the pay sheet | One card: "ปิดหนี้ <card> ได้แล้ว", "ถึงจุดหมาย 25% แล้ว", "ปิดได้แล้ว 1 จาก 2 ก้อน · ปลดไปแล้ว 30%", "ก้อนต่อไป: <loan> เหลือ ฿70,000" | |
| GC-3 | Record a payment that crosses nothing (e.g. ฿100 more); also any payment with no active goal | No card | |
| GC-4 | GC-2, reload the page | No card under either payment | |
| GC-5 | GC-2, edit the ฿20,000 payment down to ฿5,000 (card open again), then back to ฿20,000, or record a new payment that closes it | No new card (milestone celebrated already) | |
| GC-6 | Import a card statement whose payment closes a card | No card | |
| GC-7 | Delete a card of the goal | No card | |
| GC-8 | Pay off the last item (loan payment from the loan page) | Card with "ปลดหนี้หมดแล้ว!", "ปิดครบทุกก้อนตามที่ตั้งใจไว้ เก่งมาก", 100%, no "ก้อนต่อไป" | |

### Other features

Everything in R1 to R12 has a section above. Add a section here (table: Id, Steps, Expected, Tags) when the spec is written.

### offline cache pruning (JJ-125, manual only, no spec yet)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| SW-1 | Build and serve build A (`npm run build && npx vite preview`), open the app once, then DevTools > Application > Cache Storage > `jodjai-v1` | Holds `./`, the build's `assets/index-*.js` and `.css`, fonts and a `__sw-assets` entry | manual |
| SW-2 | Change any source file, rebuild (new hashes), reload the app twice (second load lets the new index.html be seen) | Cache holds only build B's `assets/*` plus `./`, fonts and `__sw-assets`; build A's `index-*.js/.css` and old chunks are gone | manual |
| SW-3 | After SW-2, DevTools > Network > Offline, reload | App still opens and works from cache | manual |
| SW-4 | Use a lazy feature online (statement PDF import or QR scan), rebuild after changing only app code, reload twice | The lazy chunk (same hash) stays in the cache; only chunks the new build no longer references are removed. A reload with no new build deletes nothing | manual |

### lazy-screens (JJ-123)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| LZ1 | Open categories, privacy, subscriptions, statement import and attach sheets, each from a fresh load | A short spinner may flash, then the screen renders and works as before | smoke |
| LZ2 | Open each of those screens once online, go offline, reload and open them again | Screens still open (service worker cached the chunks) | offline |

### cards-and-debt · installments by billing cycle (JJ-117, no spec yet)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CD-50 | Installment sheet | no "ผ่อนเดือนนี้แล้ว (งวดที่ n)" button, helper line or undo row (replaces older flows that tick it). Chip: "ปิดยอดแล้ว", "งวดนี้เข้าบิลแล้ว", "เริ่มในบิลรอบหน้า" or none, also on the card's installment rows. | |
| CD-51 | Statement date passes | period moves on: card with statement day D, plan 0 paid added before D → on D the plan shows 1/N, the bill includes one period, chip "งวดนี้เข้าบิลแล้ว". A plan added after D shows "เริ่มในบิลรอบหน้า" and starts on the next bill. | |
| CD-52 | Paying, editing or deleting a bill payment | changes the bill due, never the plan's periods. | |
| CD-53 | Edit "จ่ายแล้ว (งวด)" | the sheet shows exactly the typed value; it moves on at the next statement date. | |
| CD-54 | "ปิดยอดทั้งหมด" | plan closed, normal spending unchanged. | |
| CD-55 | Statement import | a new plan shows the printed n/N; an existing plan updates to n/N; the bill equals the statement total; importing the same file again changes nothing. | |

### accounts · export all data as CSV zip (JJ-134, no spec yet)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| AC-5 | Seeded account (2+ wallets incl. one archived, 1 deleted card, 1 loan, 1 goal, 1 recurring, 3 transactions) → บัญชี → "ส่งออกข้อมูลทั้งหมด" | Row shows "กำลังเตรียมไฟล์…" then one `jodjai-export-YYYY-MM-DD.zip` downloads and the green note "ดาวน์โหลดไฟล์แล้ว…" shows. | smoke |
| AC-6 | Unzip (macOS Finder / Windows Explorer) | 9 CSVs with Thai names. `รายการ.csv` has Thai header row, 3 data rows, no uuid anywhere, time (Bangkok, Gregorian year) matches the app list. `โปรไฟล์.csv` shows display name and income. The deleted card and archived wallet appear with their deletion/archive dates. Opens in Excel with Thai text intact. | |
| AC-7 | New empty account | zip holds header-only files, and `โปรไฟล์.csv` still has its row; no error. | |
| AC-8 | Open บัญชี before data has loaded; then repeat in demo mode | Row is disabled until data has loaded; works in demo mode. | |

### data store split by domain (JJ-119, no behaviour change, no spec yet)

| Id | Steps | Expected | Tags |
|---|---|---|---|
| DS-1 | Smoke only: log a chat expense, edit and delete it (undo toast works), pay a card bill, add/edit/delete a loan, a wallet switch (set default, archive), add a goal, add a subscription. | Each saves, survives a reload and rolls back on offline failure exactly as before; nothing looks different | smoke |

## JJ-163 · pr-ready script (tooling, no app screen; checked by `scripts/pr-ready.test.mjs`)
- Open a code PR with a reviewer "ready to merge" on the board → `scripts/pr-ready.sh <pr>` waits, prints `PR #n checks pass <sha7>` and appends the ready line once. A docs-only PR gets the line without a verdict.
- Failing check → prints the job and about 30 log lines, exit 1, no line. Code PR without a verdict, or a draft → exit 2 with the reason, no line. Checks still running after 20 min → exit 3.
- `--board <file>` writes only to that file. `dispatch.sh` runs it after the worker exits and the result lands in the worker board note.
