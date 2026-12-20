-- Subscriptions billed every few months or yearly, an on/off switch for recording them
-- automatically, and the user's own order of cards.
-- Run once in Supabase → SQL Editor, after 0003 and before deploying the app version that needs it.

begin;

-- `monthly_amount` is now the amount per cycle; for existing (monthly) rows that is the same.
alter table public.subscriptions
  add column if not exists cycle_months int not null default 1 check (cycle_months between 1 and 36),
  -- First day of a month it is billed in; later bills follow every `cycle_months`. Empty when monthly.
  add column if not exists anchor_month date,
  add column if not exists auto_record boolean not null default true;

alter table public.subscriptions drop constraint if exists subscriptions_cycle_anchor;
alter table public.subscriptions
  add constraint subscriptions_cycle_anchor check (cycle_months = 1 or anchor_month is not null);

-- Lower comes first; cards with the same number keep the order they were added in.
alter table public.credit_cards add column if not exists sort_order int not null default 0;

commit;
