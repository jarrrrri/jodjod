-- JJ-82: deleting a card hides it. deleted_at is set and the row stays, so its transactions keep
-- card_id and still name the card. Its installments and subscriptions are plans tied to a live card,
-- so delete_card removes them for real, in the same transaction as setting deleted_at.
-- Investment accounts reuse accounts.archived_at (0010); no new column there.
-- Run once, after 0013 and before deploying the app version that needs it. Safe to run again.
-- Row level security and the policies of 0001 cover the new column; no new table. Soft-deleted
-- rows stay owner-only, and deleting the user still cascades every row from auth.users.

begin;

-- When the user deleted the card; null: in use.
alter table public.credit_cards add column if not exists deleted_at timestamptz;

-- Deletes (hides) a card of the signed-in user: removes its installments and subscriptions and
-- sets deleted_at, all or nothing. A card that is unknown or already deleted answers P0002.
create or replace function public.delete_card(p_card uuid, p_deleted_at timestamptz default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = '42501';
  end if;
  perform 1 from public.credit_cards
  where id = p_card and user_id = v_user and deleted_at is null
  for update;
  if not found then
    raise exception 'ไม่พบบัตรนี้' using errcode = 'P0002';
  end if;
  delete from public.installments where card_id = p_card and user_id = v_user;
  delete from public.subscriptions where card_id = p_card and user_id = v_user;
  update public.credit_cards set deleted_at = coalesce(p_deleted_at, now()) where id = p_card and user_id = v_user;
end;
$$;
revoke execute on function public.delete_card(uuid, timestamptz) from public, anon;
grant execute on function public.delete_card(uuid, timestamptz) to authenticated;

commit;
