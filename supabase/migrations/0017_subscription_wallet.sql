-- JJ-73: the wallet a recurring item without a card is paid from, or its income goes into.
-- null: the default wallet at the time of recording (saved by an old app version, or no wallet loaded).
-- Run once, before deploying the app version that needs it. Safe to run again.

begin;

alter table public.subscriptions add column if not exists account_id uuid;

-- Like transactions.account_id (0007): only the user's own wallet; deleting it falls back to the default.
alter table public.subscriptions drop constraint if exists subscriptions_account_id_fkey;
alter table public.subscriptions
  add constraint subscriptions_account_id_fkey foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete set null (account_id);
create index if not exists subscriptions_account_id_idx on public.subscriptions (account_id);

-- A card or a wallet, never both. Money in may have a wallet; subscriptions_income_no_card (0006) stays.
alter table public.subscriptions drop constraint if exists subscriptions_card_or_wallet;
alter table public.subscriptions
  add constraint subscriptions_card_or_wallet check (card_id is null or account_id is null);

-- Existing items without a card keep the wallet they use today, so switching the default later
-- does not move them. Rows already set are left alone.
update public.subscriptions s
  set account_id = a.id
  from public.accounts a
  where s.card_id is null
    and s.account_id is null
    and a.user_id = s.user_id
    and a.is_default
    and a.archived_at is null;

commit;
