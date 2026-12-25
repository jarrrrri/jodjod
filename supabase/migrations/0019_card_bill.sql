-- JJ-141: the latest bill as printed (statement import) or typed by the user, so the app can show the
-- real minimum and say "from the statement" only when its own figure equals the printed total.
-- Run once, after 0017 and before deploying the app version that needs it (0018 is on hold and not
-- needed). Safe to run again. Row level security and the policies of 0001 cover the new columns; no
-- new table. Deleting the card or the user removes them with the row.

begin;

-- Statement date the figures below belong to; null: none stored.
alter table public.credit_cards add column if not exists bill_date date;
alter table public.credit_cards add column if not exists bill_total numeric(14,2);
-- null: the bank's minimum is not known, the app estimates it.
alter table public.credit_cards add column if not exists bill_minimum numeric(14,2);
alter table public.credit_cards add column if not exists bill_source text check (bill_source in ('statement', 'user'));

commit;
