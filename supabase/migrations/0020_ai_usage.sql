-- JJ-120: per-user daily limit on AI calls. ai-parse calls use_ai_quota before Gemini;
-- each accepted call adds one to the caller's row for today (Asia/Bangkok day).
-- Users can read their own rows but cannot insert, update or delete them (no policies for that),
-- so nobody can reset their own count. Only use_ai_quota (security definer) writes.
-- Deleting the user cascades from auth.users.
-- Run once, after 0019 and before deploying the ai-parse version that needs it. Safe to run again.

begin;

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  count int not null default 0 check (count >= 0),
  primary key (user_id, day)
);

alter table public.ai_usage enable row level security;

drop policy if exists "ai_usage_select_own" on public.ai_usage;
create policy "ai_usage_select_own" on public.ai_usage
  for select using (user_id = auth.uid());

-- Belt and braces: no write grants for API roles even if a policy is added later by mistake.
revoke insert, update, delete, truncate on public.ai_usage from anon, authenticated;

-- Adds one call for the caller today and says whether it is within p_max. Atomic: concurrent
-- calls serialize on the row. Calls over the limit still count, so retrying does not help.
create or replace function public.use_ai_quota(p_max int)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_count int;
begin
  if v_user is null then
    raise exception 'ต้องเข้าสู่ระบบก่อน' using errcode = '42501';
  end if;
  insert into public.ai_usage as u (user_id, day, count)
  values (v_user, (now() at time zone 'Asia/Bangkok')::date, 1)
  on conflict (user_id, day) do update set count = u.count + 1
  returning u.count into v_count;
  return v_count <= p_max;
end;
$$;

revoke all on function public.use_ai_quota(int) from public, anon;
grant execute on function public.use_ai_quota(int) to authenticated;

commit;
