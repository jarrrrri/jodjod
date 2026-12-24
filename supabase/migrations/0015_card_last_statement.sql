-- JJ-57: the latest credit card statement imported for the card, so its bill shows as exact even
-- when the import saved no row (every line already recorded in chat) or the printed statement date
-- differs from statement_day by a few days.
-- Run once, after 0014 and before deploying the app version that needs it. Safe to run again.
-- Row level security and the policies of 0001 cover the new columns; no new table. Deleting the card
-- or the user removes them with the row.

begin;

-- The statement date printed on the latest imported file (the later one wins); null: never imported.
alter table public.credit_cards add column if not exists last_statement_date date;
-- When that statement was imported.
alter table public.credit_cards add column if not exists last_statement_imported_at timestamptz;

commit;
