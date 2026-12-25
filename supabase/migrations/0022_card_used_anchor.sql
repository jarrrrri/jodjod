-- JJ-151: the "used" amount the user typed from the bank app, stored apart from the latest bill
-- (initial_balance and the bill_* columns of 0019), so correcting the bill never moves the limit.
-- Run once, after 0021. Safe to run again. Row level security and the policies of 0001 cover the
-- new columns; no new table. Deleting the card or the user removes them with the row.
-- No backfill: null means an old card, which keeps the formula from before (see `cardView`).

begin;

-- Normal part of "used" (installments in it taken out) at the moment it was saved.
alter table public.credit_cards add column if not exists used_anchor numeric(14,2);
-- When it was saved. A timestamp, not a date: a spend logged later the same day must still count.
alter table public.credit_cards add column if not exists used_anchor_at timestamptz;

commit;
