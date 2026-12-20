-- Subscriptions are recorded as card expenses when their billing day arrives.
-- Run once in Supabase → SQL Editor, before deploying the app version that needs it.
--
-- `billed_through` is any date in the last month already handled. Existing rows start
-- at the end of last month, so this month's billing days that have passed are caught up.

alter table public.subscriptions
  add column if not exists billed_through date not null
  default ((date_trunc('month', now() at time zone 'Asia/Bangkok') - interval '1 day')::date);
