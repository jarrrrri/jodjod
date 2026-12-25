-- JJ-117: installments move on by billing cycle, not by bill payments. A plan's paid periods are
-- paid_months + the card's statement dates after paid_as_of (up to today) + periods closed early.
-- Run once, after 0020 and before deploying the app version that needs it. Safe to run again: only
-- rows with no paid_as_of are backfilled, and paid_months moves in the same statement. Row level
-- security and the policies of 0001 cover the new column; no new table.
--
-- Backfill per plan (mirrored in TS by `legacyAnchor`, src/lib/calculators.ts):
-- 1. paid_months takes the periods its bill payments ticked (metadata.payment.installments), except
--    installment_close rows, which keep carrying their periods.
-- 2. L = the card's latest statement date up to today (statement_day clamped to month end), in
--    Asia/Bangkok local days, as the app counts them.
-- 3. paid_as_of = L when a payment dated from L on ticked it, or the plan is not on bill L (no
--    statement_ref, paid_months 0, added after L); otherwise L - 1 day, so the billed but unpaid
--    period of L counts once.

begin;

alter table public.installments add column if not exists paid_as_of date;

with today as (
  select (now() at time zone 'Asia/Bangkok')::date as d
),
cards as (
  select c.id,
    case
      when make_date(extract(year from t.d)::int, extract(month from t.d)::int,
             least(c.statement_day, extract(day from (date_trunc('month', t.d) + interval '1 month - 1 day'))::int)) <= t.d
      then make_date(extract(year from t.d)::int, extract(month from t.d)::int,
             least(c.statement_day, extract(day from (date_trunc('month', t.d) + interval '1 month - 1 day'))::int))
      else make_date(extract(year from (t.d - interval '1 month'))::int, extract(month from (t.d - interval '1 month'))::int,
             least(c.statement_day, extract(day from (date_trunc('month', t.d) - interval '1 day'))::int))
    end as l
  from public.credit_cards c cross join today t
),
ticks as (
  select (e ->> 'id')::uuid as inst_id,
    coalesce((e ->> 'periods')::int, 0) as periods,
    (tx.tx_date at time zone 'Asia/Bangkok')::date as day
  from public.transactions tx
  cross join lateral jsonb_array_elements(coalesce(tx.metadata -> 'payment' -> 'installments', '[]'::jsonb)) e
  where tx.type = 'CARD_BILL_PAYMENT'
    and coalesce(tx.metadata -> 'payment' ->> 'pay_type', '') <> 'installment_close'
    and (e ->> 'id') ~* '^[0-9a-f-]{36}$'
),
plans as (
  select i.id,
    least(i.total_months, i.paid_months + coalesce((select sum(k.periods) from ticks k where k.inst_id = i.id), 0))::int as paid,
    case
      when exists (select 1 from ticks k where k.inst_id = i.id and k.periods > 0 and k.day >= c.l)
        or (i.statement_ref is null and i.paid_months = 0 and (i.created_at at time zone 'Asia/Bangkok')::date > c.l)
      then c.l
      else c.l - 1
    end as anchor
  from public.installments i
  join cards c on c.id = i.card_id
  where i.paid_as_of is null
)
update public.installments i
set paid_months = p.paid, paid_as_of = p.anchor
from plans p
where p.id = i.id and i.paid_as_of is null;

commit;
