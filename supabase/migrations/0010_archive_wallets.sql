-- Deleting a wallet hides it: archived_at is set and the row stays, so its rows keep their account_id
-- and are never counted as the default wallet's money (which is what a null account_id means).
-- Run once, after 0009 and before deploying the app version that needs it. Safe to run again.
-- Row level security and the policies of 0009 cover the new column; no new table.

begin;

-- When the user deleted the wallet; null: in use.
alter table public.accounts add column if not exists archived_at timestamptz;

-- The default wallet cannot be deleted, so it cannot be hidden either.
alter table public.accounts drop constraint if exists accounts_default_not_archived_check;
alter table public.accounts
  add constraint accounts_default_not_archived_check check (not is_default or archived_at is null);

commit;
