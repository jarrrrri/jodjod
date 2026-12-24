-- JJ-43: ties a wallet to the bank account its statements come from, so an imported statement lands
-- in the right wallet. Only the bank and the LAST 4 digits are kept, never the full number.
-- Not unique: two banks can share the last 4, so the pair identifies the account.
-- Run once, before deploying the app version that needs it. Safe to run again.
-- Row level security and the policies of 0009 cover the new columns; no new table.

begin;

alter table public.accounts add column if not exists statement_bank text;
alter table public.accounts add column if not exists account_last4 text;

alter table public.accounts drop constraint if exists accounts_account_last4_check;
alter table public.accounts
  add constraint accounts_account_last4_check check (account_last4 is null or account_last4 ~ '^[0-9]{4}$');

commit;
