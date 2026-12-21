-- The caller is the trusted app runtime, which verifies the Supabase account before passing its UUID.
-- Reuse the same admission lock, counters and leases so month and day cannot race.
create function public.admit_account_ai(
  p_pool text, p_lease uuid, p_guest text, p_ip text, p_guest_day int, p_ip_hour int, p_guest_minute int,
  p_global_day int, p_guest_active int, p_global_active int
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  month_local timestamp;
  month_start timestamptz;
  month_end timestamptz;
  decision jsonb;
begin
  if p_pool is null or p_pool not in ('local', 'production') or p_guest is null or p_guest !~ '^[0-9a-f]{32}$'
    or p_guest_day is null or p_guest_day < 1 then
    raise exception 'invalid account admission';
  end if;

  perform pg_advisory_xact_lock(1942051203, hashtext(p_pool));
  month_local := date_trunc('month', clock_timestamp() at time zone 'Asia/Jakarta');
  month_start := month_local at time zone 'Asia/Jakarta';
  month_end := (month_local + interval '1 month') at time zone 'Asia/Jakarta';

  if exists (select 1 from public.public_ai_counters where pool = p_pool and scope = 'account_month'
    and subject = p_guest and window_start = month_start and used >= 50) then
    return jsonb_build_object('reason', 'account_month', 'reset_at', month_end);
  end if;

  decision := public.admit_public_ai(p_pool, p_lease, p_guest, p_ip, least(p_guest_day, 5), p_ip_hour,
    p_guest_minute, p_global_day, p_guest_active, p_global_active);
  if decision->>'reason' is null then
    insert into public.public_ai_counters(pool, scope, subject, window_start, expires_at, used)
      values (p_pool, 'account_month', p_guest, month_start, month_end, 1)
    on conflict (pool, scope, subject, window_start) do update set used = public_ai_counters.used + 1;
  end if;
  return decision;
end $$;

revoke all on function public.admit_account_ai(text,uuid,text,text,int,int,int,int,int,int)
  from public, anon, authenticated, regulation_search;
grant execute on function public.admit_account_ai(text,uuid,text,text,int,int,int,int,int,int)
  to public_ai_runtime, service_role;
