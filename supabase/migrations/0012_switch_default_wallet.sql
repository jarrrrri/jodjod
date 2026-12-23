-- JJ-38: the default wallet ("บัญชีหลัก") can move to another wallet, and can be deleted while
-- another wallet is in use. Rows that count as its money only because they name no wallet are made
-- to name it first, so no balance moves with it.
-- The only ways to move is_default: set_default_wallet and archive_wallet below. A direct update
-- of is_default, either way, is refused by the trigger.
-- Run once, after 0011 and before deploying the app version that needs it. Safe to run again.
-- No new table: row level security and the policies of 0009 stay as they are.

begin;

-- Direct updates of is_default ------------------------------------------------

-- Allowed only while set_default_wallet runs, which sets app.switching_default for its transaction.
-- A client cannot set it: PostgREST runs no SQL of its own and set_config is not exposed.
create or replace function public.keep_default_wallet() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.is_default is distinct from new.is_default
     and coalesce(current_setting('app.switching_default', true), '') <> 'on' then
    raise exception 'บัญชีหลักเปลี่ยนได้ผ่าน set_default_wallet เท่านั้น' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.keep_default_wallet() from public, anon, authenticated;
drop trigger if exists accounts_keep_default on public.accounts;
create trigger accounts_keep_default before update of is_default on public.accounts
  for each row execute function public.keep_default_wallet();

-- The last wallet in use (JJ-37) ------------------------------------------------

create or replace function public.keep_last_wallet() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.archived_at is null and new.archived_at is not null and new.kind <> 'invest' then
    -- One at a time per user, so two wallets deleted at once cannot both pass.
    perform pg_advisory_xact_lock(hashtext('wallets:' || new.user_id::text));
    if not exists (
      select 1 from public.accounts a
      where a.user_id = new.user_id and a.id <> new.id and a.kind <> 'invest' and a.archived_at is null
    ) then
      raise exception 'ต้องมีอย่างน้อยหนึ่งบัญชี' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.keep_last_wallet() from public, anon, authenticated;
drop trigger if exists accounts_keep_last_wallet on public.accounts;
create trigger accounts_keep_last_wallet before update of archived_at on public.accounts
  for each row execute function public.keep_last_wallet();

-- Switching the default wallet ----------------------------------------------------

-- Makes p_wallet the user's default wallet. Before that, every row of the old default wallet that
-- names no wallet is made to name it (the same as pinDefaultRows in src/lib/wallets.ts):
--   rows paid by transfer or cash, card bill payments and wallet transfers: account_id = old;
--   deposits and withdrawals: to_account_id = old, their wallet side.
-- Every balance and the total stay as they were. Nothing happens if p_wallet is the default already.
create or replace function public.set_default_wallet(p_wallet uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_new public.accounts%rowtype;
  v_old uuid;
begin
  if v_user is null then
    raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('wallets:' || v_user::text));
  select * into v_new from public.accounts where id = p_wallet and user_id = v_user for update;
  if not found then
    raise exception 'ไม่พบกระเป๋านี้' using errcode = 'P0002';
  end if;
  if v_new.kind = 'invest' or v_new.archived_at is not null then
    raise exception 'ตั้งเป็นบัญชีหลักไม่ได้' using errcode = 'check_violation';
  end if;
  if v_new.is_default then
    return;
  end if;

  select id into v_old from public.accounts where user_id = v_user and is_default for update;
  if v_old is not null then
    update public.transactions set account_id = v_old
    where user_id = v_user and account_id is null and (
      (type in ('INCOME', 'EXPENSE') and payment_method = 'CASH_TRANSFER')
      or type = 'CARD_BILL_PAYMENT'
      or (type = 'TRANSFER' and metadata ->> 'transfer' = 'wallet')
    );
    update public.transactions set to_account_id = v_old
    where user_id = v_user and type = 'TRANSFER' and to_account_id is null
      and coalesce(metadata ->> 'transfer', '') <> 'wallet';
  end if;

  perform set_config('app.switching_default', 'on', true);
  -- The old one first: one default per user (accounts_one_default_idx).
  update public.accounts set is_default = false where id = v_old;
  update public.accounts set is_default = true, show_in_chat = true where id = p_wallet;
  perform set_config('app.switching_default', 'off', true);
end;
$$;
revoke execute on function public.set_default_wallet(uuid) from public, anon;
grant execute on function public.set_default_wallet(uuid) to authenticated;

-- Deletes (hides) a wallet. The default wallet first moves to the first other wallet in use, in
-- the order of the wallet list: spending before savings, then sort_order. Returns the new default
-- wallet, or null if it did not change. The last wallet in use is refused.
create or replace function public.archive_wallet(p_wallet uuid, p_archived_at timestamptz default null) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_wallet public.accounts%rowtype;
  v_next uuid;
begin
  if v_user is null then
    raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('wallets:' || v_user::text));
  select * into v_wallet from public.accounts where id = p_wallet and user_id = v_user for update;
  if not found or v_wallet.kind = 'invest' or v_wallet.archived_at is not null then
    raise exception 'ไม่พบกระเป๋านี้' using errcode = 'P0002';
  end if;
  if v_wallet.is_default then
    select id into v_next from public.accounts
    where user_id = v_user and id <> p_wallet and kind <> 'invest' and archived_at is null
    order by (kind = 'save'), sort_order, created_at, id
    limit 1;
    if v_next is null then
      raise exception 'ต้องมีอย่างน้อยหนึ่งบัญชี' using errcode = 'check_violation';
    end if;
    perform public.set_default_wallet(v_next);
  end if;
  update public.accounts set archived_at = coalesce(p_archived_at, now()) where id = p_wallet;
  return v_next;
end;
$$;
revoke execute on function public.archive_wallet(uuid, timestamptz) from public, anon;
grant execute on function public.archive_wallet(uuid, timestamptz) to authenticated;

alter table public.accounts enable row level security;
alter table public.transactions enable row level security;

commit;
