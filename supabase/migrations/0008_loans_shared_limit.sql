-- Loans (home, car, personal), and credit cards that share one credit limit.
-- Run once, after 0007 and before deploying the app version that needs it.

begin;

-- Cards with the same limit_group share one credit limit: their balances count against it
-- together. The app keeps credit_limit the same on every card of a group. null: its own limit.
alter table public.credit_cards add column if not exists limit_group uuid;
create index if not exists credit_cards_limit_group_idx on public.credit_cards (limit_group);

create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  type text not null check (type in ('home', 'car', 'personal', 'other')),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 30),
  lender text check (char_length(lender) <= 30),
  -- Principal still owed before any payment recorded in the app. Payments recorded in the app
  -- (transactions whose metadata.loan_id is this loan) bring it down; see loanView.
  base_balance numeric(14,2) not null check (base_balance >= 0),
  monthly_amount numeric(12,2) not null check (monthly_amount > 0),
  due_day int not null check (due_day between 1 and 31),
  -- %/year, if the user knows it. Splits a payment into interest and principal.
  interest_rate numeric(5,2) check (interest_rate >= 0 and interest_rate < 100),
  -- null: not known; the months left are then estimated from the balance.
  total_months int check (total_months > 0),
  -- Periods paid outside the app.
  paid_months int not null default 0 check (paid_months >= 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists loans_user_id_idx on public.loans (user_id);

alter table public.loans enable row level security;
drop policy if exists "own loans" on public.loans;
create policy "own loans" on public.loans for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.loans from anon;
grant select, insert, update, delete on public.loans to authenticated;

commit;
