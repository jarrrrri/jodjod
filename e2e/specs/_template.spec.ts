// TEMPLATE: copy to e2e/specs/<folder name in src/features>.spec.ts and edit. Files starting with "_" never run.
//
// Checklist for a new feature (details in docs/REGRESSION.md):
//   1. Page object in e2e/pages/<screen>.ts: ALL locators and UI steps live there. Prefer
//      getByRole / getByText with the Thai UI text; data-testid only when nothing stable exists.
//      Register it as a fixture in e2e/support/fixtures.ts (one line in Fixtures + one in extend).
//   2. Seed state with seed.store({...}) (e2e/support/seed.ts), never by clicking through another feature.
//   3. Add the flows as rows in docs/REGRESSION.md, with the same ids as the test titles.
//   4. Run `npm run e2e:coverage` to check nothing is missing.
//
// import { test } from '../support/fixtures'
// import { baht, out } from '../support/money'
// import { seed } from '../support/seed'
//
// test.describe('<feature>', () => {
//   // Title = flow id + what it proves + tags. '@smoke' only for the core flows of the feature.
//   test('XX-1 <what the user does and sees> @<feature> @smoke', async ({ app, nav, chat /* , yourPage */ }) => {
//     await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 })] }))
//
//     await nav.toAccounts()
//     // one line per user step, through the page object
//     // one line per expectation, through the page object (expectX methods)
//   })
// })
