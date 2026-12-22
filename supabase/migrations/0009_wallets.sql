-- Wallets: money kept in a bank account, an e-wallet, cash or savings, each with its own balance.
-- A wallet is an accounts row whose kind is not 'invest'. Every user has one default wallet,
-- "บัญชีหลัก": rows paid by transfer or cash with no account_id count as its money.
-- Run once, after 0008 and before deploying the app version that needs it. Safe to run again.

begin;

-- Kinds -----------------------------------------------------------------------

alter table public.accounts drop constraint if exists accounts_kind_check;
alter table public.accounts
  add constraint accounts_kind_check check (kind in ('bank', 'ewallet', 'cash', 'save', 'invest'));

-- Index into the app's palette of 6 colours.
alter table public.accounts add column if not exists color smallint not null default 0;
alter table public.accounts drop constraint if exists accounts_color_check;
alter table public.accounts add constraint accounts_color_check check (color between 0 and 5);

-- Off: the wallet is left out of the "จ่ายจาก" choices in the chat.
alter table public.accounts add column if not exists show_in_chat boolean not null default true;

-- The default wallet: one per user, never an investment.
alter table public.accounts add column if not exists is_default boolean not null default false;
alter table public.accounts drop constraint if exists accounts_default_wallet_check;
alter table public.accounts
  add constraint accounts_default_wallet_check check (not is_default or kind <> 'invest');
create unique index if not exists accounts_one_default_idx on public.accounts (user_id) where is_default;

-- The default wallet cannot be deleted from the app. Deleting the user still removes it: the
-- cascade from auth.users does not go through row level security.
drop policy if exists "own accounts" on public.accounts;
drop policy if exists "own accounts select" on public.accounts;
drop policy if exists "own accounts insert" on public.accounts;
drop policy if exists "own accounts update" on public.accounts;
drop policy if exists "own accounts delete" on public.accounts;
create policy "own accounts select" on public.accounts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own accounts insert" on public.accounts for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own accounts update" on public.accounts for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own accounts delete" on public.accounts for delete to authenticated
  using ((select auth.uid()) = user_id and not is_default);
alter table public.accounts enable row level security;

-- ...nor turned into an ordinary wallet first and deleted then. Making it an investment is stopped
-- by accounts_default_wallet_check above, which every updated row has to pass.
create or replace function public.keep_default_wallet() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.is_default and not new.is_default then
    raise exception 'บัญชีหลักต้องเป็นบัญชีหลักเสมอ' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.keep_default_wallet() from public, anon, authenticated;
drop trigger if exists accounts_keep_default on public.accounts;
create trigger accounts_keep_default before update of is_default on public.accounts
  for each row execute function public.keep_default_wallet();

-- Savings of type "กองทุน" are investments now; the other savings become savings wallets.
update public.accounts set kind = 'invest', type = 'กองทุนรวม' where kind = 'save' and type = 'กองทุน';

-- The default wallet for every user who has none.
insert into public.accounts (user_id, kind, type, name, base_amount, sort_order, is_default)
select u.id, 'bank', 'บัญชีธนาคาร', 'บัญชีหลัก', 0, 0, true
from auth.users u
where not exists (select 1 from public.accounts a where a.user_id = u.id and a.is_default);

-- ...and for every new user, next to the profile.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name')
  )
  on conflict (id) do nothing;
  insert into public.accounts (user_id, kind, type, name, base_amount, sort_order, is_default)
  values (new.id, 'bank', 'บัญชีธนาคาร', 'บัญชีหลัก', 0, 0, true)
  on conflict (user_id) where is_default do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Transfers between wallets ----------------------------------------------------

-- A TRANSFER with metadata.transfer = 'wallet' moves money from account_id to to_account_id.
-- Deleting the wallet keeps the transfer in the history, without it.
alter table public.transactions add column if not exists to_account_id uuid;
alter table public.transactions drop constraint if exists transactions_to_account_id_fkey;
alter table public.transactions
  add constraint transactions_to_account_id_fkey foreign key (to_account_id, user_id)
    references public.accounts (id, user_id) on delete set null (to_account_id);
create index if not exists transactions_to_account_id_idx on public.transactions (to_account_id);

commit;
