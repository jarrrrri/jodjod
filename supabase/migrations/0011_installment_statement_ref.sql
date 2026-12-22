-- Remembers which plan of a card statement an installment is, so the next import finds it again
-- even when the amount per period changes (e.g. the last period). Written by the statement import.
-- Run once, after 0010 and before deploying the app version that needs it. Safe to run again.
-- Row level security and the policies of 0001 cover the new column; no new table.

begin;

-- "bank:ref" when the bank prints a plan reference, otherwise "bank:name:periods:first month".
-- null: added by hand, or before this column existed.
alter table public.installments add column if not exists statement_ref text
  check (statement_ref is null or char_length(statement_ref) between 1 and 200);

commit;
