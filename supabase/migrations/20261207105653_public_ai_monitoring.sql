-- Only expired rows are touched. Active quota reads do not depend on cleanup finishing.
create function public.prune_public_ai(p_pool text, p_keep_days int default 7) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  now_at timestamptz := statement_timestamp();
  counters int;
  leases int;
begin
  if p_pool is null or p_pool not in ('local','production','provider','verification','operations')
    or p_keep_days is null or p_keep_days not between 0 and 7 then
    raise exception 'invalid monitoring retention';
  end if;
  if not pg_try_advisory_xact_lock(1942051204, hashtext(p_pool)) then return 0; end if;
  delete from public.public_ai_counters where ctid in (
    select ctid from public.public_ai_counters
    where pool = p_pool and expires_at <= now_at
      and (pool not in ('provider','operations') and scope <> 'global_day'
        or expires_at <= now_at - make_interval(days => p_keep_days))
    order by expires_at limit 100
  );
  get diagnostics counters = row_count;
  delete from public.public_ai_leases where ctid in (
    select ctid from public.public_ai_leases where pool = p_pool and expires_at <= now_at
    order by expires_at limit 100
  );
  get diagnostics leases = row_count;
  return counters + leases;
end $$;

-- Bounded-cardinality totals. Never use guest identifiers or IPs as subjects.
create function public.record_public_ai_event(p_event text, p_pool text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  start_at timestamptz := date_bin('24 hours', statement_timestamp(), '1970-01-01 00:00:00+00');
begin
  if p_event is null or p_event not in ('blocked_guest_day','blocked_ip_hour','blocked_guest_minute',
      'blocked_global_day','blocked_global_concurrency','blocked_guest_concurrency','blocked_provider_capacity',
      'failed_gemini','failed_pinecone','failed_turnstile')
    or p_pool is null or p_pool not in ('local','production','shared') then
    raise exception 'invalid monitoring event';
  end if;
  perform public.prune_public_ai('operations');
  insert into public.public_ai_counters (pool, scope, subject, window_start, expires_at, used)
    values ('operations', p_event, p_pool, start_at, start_at + interval '24 hours', 1)
  on conflict (pool, scope, subject, window_start) do update set used = public_ai_counters.used + 1;
end $$;

revoke all on function public.prune_public_ai(text,int), public.record_public_ai_event(text,text)
  from public, anon, authenticated, regulation_search;
grant execute on function public.prune_public_ai(text,int), public.record_public_ai_event(text,text)
  to service_role, public_ai_runtime;

create or replace function public.admit_public_ai(
  p_pool text, p_lease uuid, p_guest text, p_ip text, p_guest_day int, p_ip_hour int, p_guest_minute int,
  p_global_day int, p_guest_active int, p_global_active int
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  current_time_utc timestamptz;
  pool_scopes text[] := array['guest_day','ip_hour','guest_minute','global_day'];
  subjects text[] := array[p_guest,p_ip,p_guest,'all'];
  windows interval[] := array['24 hours','1 hour','1 minute','24 hours']::interval[];
  caps int[] := array[p_guest_day,p_ip_hour,p_guest_minute,p_global_day];
  bound timestamptz;
  denied_until timestamptz;
  reason text;
  active_until timestamptz;
begin
  if p_pool is null or p_pool not in ('local','production')
    or p_guest is null or p_guest !~ '^[0-9a-f]{32}$'
    or p_ip is null or p_ip !~ '^[0-9a-f]{64}$'
    or p_lease is null or array_position(caps, null) is not null or 1 > any(caps)
    or coalesce(p_guest_active, 0) < 1 or coalesce(p_global_active, 0) < 1 then
    raise exception 'invalid admission configuration';
  end if;

  -- Serialize admission only, never the provider work. Both limits and the lease commit together.
  perform pg_advisory_xact_lock(1942051203, hashtext(p_pool));
  current_time_utc := clock_timestamp();
  perform public.prune_public_ai(p_pool);

  for i in 1..4 loop
    bound := date_bin(windows[i], current_time_utc, '1970-01-01 00:00:00+00');
    if exists (select 1 from public.public_ai_counters
      where pool = p_pool and scope = pool_scopes[i] and subject = subjects[i]
        and window_start = bound and used >= caps[i])
      and (denied_until is null or bound + windows[i] >= denied_until) then
      denied_until := bound + windows[i];
      reason := pool_scopes[i];
    end if;
  end loop;

  if reason is not null then
    perform public.record_public_ai_event('blocked_' || reason, p_pool);
    return jsonb_build_object('reason', reason, 'reset_at', denied_until, 'quota', public.read_public_ai_guest_quota(p_pool,p_guest,p_guest_day,current_time_utc));
  end if;

  select expires_at into active_until from public.public_ai_leases
    where pool = p_pool and expires_at > current_time_utc order by expires_at desc offset (p_global_active - 1) limit 1;
  if active_until is not null then
    perform public.record_public_ai_event('blocked_' || 'global_concurrency', p_pool);
    return jsonb_build_object('reason', 'global_concurrency', 'reset_at', active_until, 'quota', public.read_public_ai_guest_quota(p_pool,p_guest,p_guest_day,current_time_utc));
  end if;
  select expires_at into active_until from public.public_ai_leases
    where pool = p_pool and guest = p_guest and expires_at > current_time_utc order by expires_at desc offset (p_guest_active - 1) limit 1;
  if active_until is not null then
    perform public.record_public_ai_event('blocked_' || 'guest_concurrency', p_pool);
    return jsonb_build_object('reason', 'guest_concurrency', 'reset_at', active_until, 'quota', public.read_public_ai_guest_quota(p_pool,p_guest,p_guest_day,current_time_utc));
  end if;

  insert into public.public_ai_counters (pool, scope, subject, window_start, expires_at, used)
  select p_pool, pool_scopes[i], subjects[i], start_at, start_at + windows[i], 1
    from generate_series(1,4) i
    cross join lateral (select date_bin(windows[i], current_time_utc, '1970-01-01 00:00:00+00') start_at) stamp
  on conflict (pool, scope, subject, window_start)
  do update set used = public_ai_counters.used + 1;

  insert into public.public_ai_leases values (p_lease,p_pool,p_guest,current_time_utc + interval '90 seconds');
  return jsonb_build_object('reason', null, 'reset_at', null, 'quota', public.read_public_ai_guest_quota(p_pool,p_guest,p_guest_day,current_time_utc));
end $$;

create or replace function public.reserve_public_ai_provider(p_amounts jsonb, p_limits jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  start_at timestamptz;
  metric record;
begin
  if jsonb_typeof(p_amounts) is distinct from 'object' or p_amounts = '{}'::jsonb
    or jsonb_typeof(p_limits) is distinct from 'object' then
    raise exception 'invalid provider budget';
  end if;
  perform pg_advisory_xact_lock(1942051203, hashtext('provider'));
  start_at := date_bin('24 hours', clock_timestamp(), '1970-01-01 00:00:00+00');
  -- Keep a short operational history, including for calls that finish after midnight.
  perform public.prune_public_ai('provider');
  for metric in select key, value::int as amount, (p_limits->>key)::int as cap from jsonb_each_text(p_amounts) loop
    if metric.key not in ('gemini_calls','gemini_input','gemini_output','embedding_calls',
                           'embedding_tokens','pinecone_queries','pinecone_reads')
      or metric.amount is null or metric.amount < 1 or coalesce(metric.cap, 0) < 1 then
      raise exception 'invalid provider budget';
    end if;
    if metric.amount + coalesce((select used from public.public_ai_counters
      where pool = 'provider' and scope = metric.key and subject = 'all' and window_start = start_at), 0) > metric.cap then
      perform public.record_public_ai_event('blocked_provider_capacity', 'shared');
      return jsonb_build_object('reason', 'provider_capacity', 'reset_at', start_at + interval '24 hours');
    end if;
  end loop;

  insert into public.public_ai_counters (pool,scope,subject,window_start,expires_at,used)
    select 'provider',key,'all',start_at,start_at + interval '24 hours',value::int from jsonb_each_text(p_amounts)
  on conflict (pool,scope,subject,window_start) do update set used = public_ai_counters.used + excluded.used;
  return jsonb_build_object('reason', null, 'reset_at', start_at + interval '24 hours');
end $$;

create or replace function public.reserve_guest_verification(p_ip text, p_token text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  now_at timestamptz;
  ip_start timestamptz;
  global_start timestamptz;
  reset_at timestamptz;
  token_reserved boolean;
begin
  if p_ip is null or p_ip !~ '^[0-9a-f]{64}$' or p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid verification reservation';
  end if;

  -- This transaction commits before calling Siteverify. No concurrent request
  -- can claim the same token, even across instances or at a window boundary.
  perform pg_advisory_xact_lock(1942051203, hashtext('verification'));
  now_at := clock_timestamp();
  ip_start := date_bin('10 minutes', now_at, '1970-01-01 00:00:00+00');
  global_start := date_bin('1 hour', now_at, '1970-01-01 00:00:00+00');
  perform public.prune_public_ai('verification');

  select max(expires_at) into reset_at from public.public_ai_counters
    where pool = 'verification' and (
      (scope = 'ip' and subject = p_ip and window_start = ip_start and used >= 12)
      or (scope = 'global' and subject = 'all' and window_start = global_start and used >= 600)
    );
  if reset_at is not null then
    return jsonb_build_object('reason', 'verification_limit', 'reset_at', reset_at);
  end if;

  insert into public.public_ai_counters (pool, scope, subject, window_start, expires_at, used) values
    ('verification', 'ip', p_ip, ip_start, ip_start + interval '10 minutes', 1),
    ('verification', 'global', 'all', global_start, global_start + interval '1 hour', 1)
  on conflict (pool, scope, subject, window_start) do update set used = public_ai_counters.used + 1;

  insert into public.public_ai_counters (pool, scope, subject, window_start, expires_at) values
    ('verification', 'token', p_token, '1970-01-01 00:00:00+00', now_at + interval '10 minutes')
  on conflict do nothing returning true into token_reserved;
  return jsonb_build_object('reason', case when token_reserved then null else 'verification_replayed' end, 'reset_at', null);
end $$;
