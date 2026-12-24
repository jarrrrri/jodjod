-- JJ-83: goals. One active goal per user per kind: pay off all debt ('debt') or save up for
-- something ('save'). Progress is worked out in the app from the data it already has
-- (src/lib/goals.ts); this table keeps only what was set and where it started.
-- Run once, after 0015 and before deploying the app version that needs it. Safe to run again.

begin;

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('debt', 'save')),
  -- Savings only, e.g. "เที่ยวญี่ปุ่น"; debt: null.
  name text check (char_length(name) <= 40),
  -- Savings: the amount wanted; debt: null (the target is no debt).
  target_amount numeric(14,2) check (target_amount > 0),
  -- First day of the target month.
  target_month date not null check (extract(day from target_month) = 1),
  -- Savings: the linked savings wallet; debt: null.
  account_id uuid references public.accounts on delete set null,
  start_date date not null default current_date,
  -- Debt: "หนี้ทั้งหมด" at start; savings: the wallet balance at start.
  start_amount numeric(14,2) not null check (start_amount >= 0),
  -- Debt only: [{ "kind": "card" | "loan", "id": uuid, "balance": number }] at start.
  start_items jsonb not null default '[]' check (jsonb_typeof(start_items) = 'array'),
  -- The monthly amount shown when the goal was set; kept for history, screens recompute it.
  monthly_amount numeric(14,2) not null check (monthly_amount >= 0),
  -- done: reached; ended: the user stopped it.
  status text not null default 'active' check (status in ('active', 'done', 'ended')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'save' or (name is null and target_amount is null and account_id is null)),
  check (kind = 'debt' or target_amount is not null)
);
create index if not exists goals_user_id_idx on public.goals (user_id);
create index if not exists goals_account_id_idx on public.goals (account_id);
-- At most one active goal per user per kind.
create unique index if not exists goals_one_active on public.goals (user_id, kind) where status = 'active';

create or replace function public.goals_touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.goals_touch_updated_at() from public, anon, authenticated;
drop trigger if exists goals_touch_updated_at on public.goals;
create trigger goals_touch_updated_at before update on public.goals
  for each row execute function public.goals_touch_updated_at();

alter table public.goals enable row level security;
-- Owner only. A linked wallet must be one of the user's own.
drop policy if exists "own goals select" on public.goals;
create policy "own goals select" on public.goals for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "own goals insert" on public.goals;
create policy "own goals insert" on public.goals for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (account_id is null or exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())))
  );
drop policy if exists "own goals update" on public.goals;
create policy "own goals update" on public.goals for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (account_id is null or exists (select 1 from public.accounts a where a.id = account_id and a.user_id = (select auth.uid())))
  );
drop policy if exists "own goals delete" on public.goals;
create policy "own goals delete" on public.goals for delete to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.goals from anon;
grant select, insert, update, delete on public.goals to authenticated;

commit;
