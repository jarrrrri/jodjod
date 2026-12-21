-- Savings and investment accounts, and money moved between them and cash.
-- Run once, after 0006 and before deploying the app version that needs it.

begin;

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('save', 'invest')),
  -- e.g. ออมทรัพย์, ฝากประจำ, กองทุน, หุ้น, กองทุนรวม, คริปโต, อื่นๆ
  type text not null check (char_length(type) between 1 and 20),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  institution text check (char_length(institution) <= 30),
  -- Balance before any transfer recorded in the app. The balance is this plus deposits minus
  -- withdrawals; editing the balance moves this, so it may go negative.
  base_amount numeric(14,2) not null default 0,
  -- When the user last typed in the value of an investment.
  value_updated_at timestamptz,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (id, user_id) -- target of the ownership-checking foreign key below
);
create index if not exists accounts_user_id_idx on public.accounts (user_id);

alter table public.accounts enable row level security;
drop policy if exists "own accounts" on public.accounts;
create policy "own accounts" on public.accounts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.accounts from anon;
grant select, insert, update, delete on public.accounts to authenticated;

-- A TRANSFER moves cash into an account (metadata.transfer = 'deposit') or back out of it
-- ('withdraw'). It is neither income nor an expense.
alter table public.transactions drop constraint if exists transactions_type_check;
alter table public.transactions
  add constraint transactions_type_check check (type in ('INCOME', 'EXPENSE', 'CARD_BILL_PAYMENT', 'TRANSFER'));

-- Deleting an account keeps its transfers in the history.
alter table public.transactions add column if not exists account_id uuid;
alter table public.transactions drop constraint if exists transactions_account_id_fkey;
alter table public.transactions
  add constraint transactions_account_id_fkey foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete set null (account_id);
create index if not exists transactions_account_id_idx on public.transactions (account_id);

commit;
