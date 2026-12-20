-- Consent to send entries to an external AI, and categories made by the user.
-- Run once, after 0004 and before deploying the app version that needs it.

begin;

-- Empty until the user has answered. `ai_consent_version` is the version of the text they answered.
alter table public.profiles
  add column if not exists ai_consent boolean,
  add column if not exists ai_consent_at timestamptz,
  add column if not exists ai_consent_version int;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  label text not null check (label = btrim(label) and char_length(label) between 1 and 20),
  kind text not null check (kind in ('in', 'out')),
  color int not null default 0 check (color between 0 and 7),
  keywords text[] not null default '{}'
    check (cardinality(keywords) <= 30 and char_length(array_to_string(keywords, '')) <= 1200),
  created_at timestamptz not null default now(),
  unique (id, user_id) -- target of the ownership-checking foreign key below
);
create unique index if not exists categories_user_label on public.categories (user_id, lower(label));

alter table public.categories enable row level security;
drop policy if exists "own categories" on public.categories;
create policy "own categories" on public.categories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.categories from anon;
grant select, insert, update, delete on public.categories to authenticated;

-- `category` stays one of the built-in names ('อื่นๆ' or 'รายรับ' when category_id is set), so
-- deleting a category only clears category_id and its items fall back to that name.
alter table public.transactions add column if not exists category_id uuid;
alter table public.transactions drop constraint if exists transactions_category_id_fkey;
alter table public.transactions
  add constraint transactions_category_id_fkey foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete set null (category_id);
create index if not exists transactions_category_id_idx on public.transactions (category_id);

commit;
