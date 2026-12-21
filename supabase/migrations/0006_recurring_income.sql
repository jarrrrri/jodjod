-- Subscriptions become "recurring items": money in (a salary) as well as money out, each with
-- a category, the option to move a weekend date to the Friday before, and one month to skip.
-- Run once, after 0005 and before deploying the app version that needs it.

begin;

alter table public.subscriptions
  add column if not exists kind text not null default 'out' check (kind in ('in', 'out')),
  -- Same rule as transactions: a built-in name, 'อื่นๆ' or 'รายรับ' when category_id is set.
  add column if not exists category text,
  add column if not exists category_id uuid,
  -- On a Saturday or Sunday, record it on the Friday before (within the same month).
  add column if not exists weekend_shift boolean not null default false,
  -- First day of a month not to record, e.g. one the user already typed in the chat.
  add column if not exists skip_month date;

-- Money in is never charged to a card.
alter table public.subscriptions drop constraint if exists subscriptions_income_no_card;
alter table public.subscriptions
  add constraint subscriptions_income_no_card check (kind = 'out' or card_id is null);

alter table public.subscriptions drop constraint if exists subscriptions_category_id_fkey;
alter table public.subscriptions
  add constraint subscriptions_category_id_fkey foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete set null (category_id);
create index if not exists subscriptions_category_id_idx on public.subscriptions (category_id);

commit;
