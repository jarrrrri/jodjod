-- Lets a subscription be paid by transfer or cash: card_id is then empty.
-- Run once in Supabase → SQL Editor, after 0002 and before deploying the app version that needs it.

alter table public.subscriptions alter column card_id drop not null;
