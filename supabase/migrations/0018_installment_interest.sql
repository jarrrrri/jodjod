-- JJ-01: interest type and rates of an installment plan.
-- Existing rows become 'zero' (0%), which is how the app treated them so far.
-- interest_rates: [{ "from": 1, "rate": 0.74 }] — % per month for 'flat', % per year per month range for 'reducing'; null: default rate.
-- Run once, before deploying the app version that needs it. Safe to run again.

begin;

alter table public.installments add column if not exists interest_type text not null default 'zero';
alter table public.installments add column if not exists interest_rates jsonb;

alter table public.installments drop constraint if exists installments_interest_type_check;
alter table public.installments
  add constraint installments_interest_type_check check (interest_type in ('zero', 'flat', 'reducing', 'manual'));

commit;
