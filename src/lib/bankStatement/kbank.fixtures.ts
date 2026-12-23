// Test data only (made up): imported by the tests, never by the app.
// A made-up KBank savings statement (English copy) in the shape pdf.js gives for real ones.
// Names, numbers and amounts are fake.
export const KBANK_EN_HEAD = [
  'PAGE/OF 1/1',
  'Ref. No. DD.000 : N00000000000000000000I/0000',
  'Account MR. SAMPLE TEST | Reference Code 00000000000000000000',
  '1 Sample Road Bangkok 10000 | Account Number 123-4-56789-0',
  'Period | 01/12/2026 - 15/12/2026',
  'Owner Branch | Sample Branch',
  'Ending Balance | 1,416.35',
  'Total Withdrawal 3 Items | 585.00',
  'Total Deposit 2 Items | 501.35',
  'Date | Descriptions | Withdrawal / Deposit | Channel | Details',
  '01-12-26 | Beginning Balance | 1,500.00',
]
export const KBANK_EN_ROWS = [
  '03-12-26 | 10:20 Transfer Withdrawal | 85.00 | 1,415.00 K PLUS | To PromptPay X3333 MR. SAMPLE TEST+',
  '05-12-26 | 14:05 Transfer Deposit | 500.25 | 1,915.25 Internet/Mobile SCB | From SCB X4444 MR. SAMPLE TEST+',
  '07-12-26 | 08:00 Direct Debit | 200.00 | 1,715.25 Online Direct Debit | To X6666 SAMPLE WALLET CO.,LTD. F+ Ref',
  'X7777 SAMPLE WALLET CO., LTD (ODD)',
  '09-12-26 | 19:45 Payment | 300.00 | 1,415.25 EDC/K SHOP/MYQR | Paid for Ref X5555 SAMPLE SHOP',
  'BRANCH+',
  '12-12-26 | 06:00 Interest Deposit | 1.10 | 1,416.35 Automatic Transfer | Ref Code TEST0001',
]
export const KBANK_EN_FOOT = [
  'KBPDF-FM000-CA_SA-V.0-00-00',
  'For more information, call K-Contact Center (Individuals) at 00-0000000.',
  'Issued by K PLUS',
]
