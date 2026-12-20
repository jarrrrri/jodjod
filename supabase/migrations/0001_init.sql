-- จดจ่าย (JodJai) MVP v1 schema.
-- Paste the whole file into Supabase → SQL Editor and run it once.
--
-- Bill payments are ordinary rows in `transactions` (type CARD_BILL_PAYMENT).
-- Card balances, "paid this cycle" and installment progress are all derived from
-- those rows, so editing or deleting one undoes it everywhere and nothing has to
-- be reset when a new month starts.

begin;

-- 1. Profiles -------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  monthly_income numeric(12,2) not null default 0, -- Phase 2: financial health tab
  payoff_strategy text not null default 'AVALANCHE'
    check (payoff_strategy in ('AVALANCHE', 'SNOWBALL')),
  created_at timestamptz not null default now()
);

-- 2. Credit cards ---------------------------------------------------------
create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  bank_name text not null,
  card_name text not null,
  last_four_digits varchar(4) check (last_four_digits ~ '^[0-9]{4}$'),
  card_color text not null default '#3730A3',
  credit_limit numeric(12,2) not null default 0 check (credit_limit >= 0),
  -- Balance before anything recorded in the app. May go negative when the user
  -- corrects the current balance downwards.
  initial_balance numeric(12,2) not null default 0,
  interest_rate numeric(5,2) not null default 16.00 check (interest_rate >= 0),
  statement_day int not null check (statement_day between 1 and 31),
  due_day int not null check (due_day between 1 and 31),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id) -- target of the ownership-checking foreign keys below
);

-- 3. Installments ---------------------------------------------------------
create table public.installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  card_id uuid not null,
  item_name text not null,
  total_amount numeric(12,2) not null check (total_amount > 0),
  monthly_amount numeric(12,2) not null check (monthly_amount > 0),
  total_months int not null check (total_months > 0),
  -- Periods paid outside the app. Periods paid in the app come from transactions.
  paid_months int not null default 0,
  created_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.credit_cards (id, user_id) on delete cascade
);

-- 4. Subscriptions --------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  card_id uuid not null,
  service_name text not null,
  monthly_amount numeric(12,2) not null check (monthly_amount > 0),
  billing_day int not null check (billing_day between 1 and 31),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.credit_cards (id, user_id) on delete cascade
);

-- 5. Transactions ---------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tx_date timestamptz not null default now(),
  type text not null check (type in ('INCOME', 'EXPENSE', 'CARD_BILL_PAYMENT')),
  category text not null,
  item_title text not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null default 'CASH_TRANSFER'
    check (payment_method in ('CASH_TRANSFER', 'CREDIT_CARD')),
  -- The card charged (EXPENSE) or the card being paid off (CARD_BILL_PAYMENT).
  card_id uuid,
  card_name_snapshot text, -- still shown after the card is deleted
  is_edited boolean not null default false,
  -- Chat grouping, bill payment details, and QR slip data in Phase 2.
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  -- Deleting a card keeps its history: only card_id is cleared, never user_id.
  foreign key (card_id, user_id) references public.credit_cards (id, user_id)
    on delete set null (card_id)
);

create index on public.credit_cards (user_id);
create index on public.installments (user_id);
create index on public.installments (card_id);
create index on public.subscriptions (user_id);
create index on public.subscriptions (card_id);
create index on public.transactions (user_id, tx_date desc);
create index on public.transactions (card_id);

-- Row-level security: every user sees and changes only their own rows ------
alter table public.profiles enable row level security;
alter table public.credit_cards enable row level security;
alter table public.installments enable row level security;
alter table public.subscriptions enable row level security;
alter table public.transactions enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "own cards" on public.credit_cards for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own installments" on public.installments for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own subscriptions" on public.subscriptions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own transactions" on public.transactions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.profiles, public.credit_cards, public.installments,
  public.subscriptions, public.transactions from anon;
grant select, insert, update, delete on public.profiles, public.credit_cards,
  public.installments, public.subscriptions, public.transactions to authenticated;

-- Create a profile for every new account ----------------------------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

commit;
