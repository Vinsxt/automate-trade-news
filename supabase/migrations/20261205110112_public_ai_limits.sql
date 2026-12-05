create table public.public_ai_counters (
  pool text not null,
  scope text not null,
  subject text not null,
  window_start timestamptz not null,
  expires_at timestamptz not null,
  used bigint not null default 0 check (used >= 0),
  observed bigint not null default 0 check (observed >= 0),
  primary key (pool, scope, subject, window_start)
);
create index public_ai_counters_expiry on public.public_ai_counters (pool, expires_at);

create table public.public_ai_leases (
  id uuid primary key,
  pool text not null,
  guest text not null,
  expires_at timestamptz not null
);
create index public_ai_leases_expiry on public.public_ai_leases (pool, expires_at);

alter table public.public_ai_counters enable row level security;
alter table public.public_ai_leases enable row level security;
revoke all on public.public_ai_counters, public.public_ai_leases from public, anon, authenticated, regulation_search, service_role;
grant select, insert, update, delete on public.public_ai_counters to service_role;
grant select, insert, delete on public.public_ai_leases to service_role;

create function public.admit_public_ai(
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
  delete from public.public_ai_leases where pool = p_pool and expires_at <= current_time_utc;
  delete from public.public_ai_counters where pool = p_pool and expires_at <= current_time_utc;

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
    return jsonb_build_object('reason', reason, 'reset_at', denied_until);
  end if;

  select expires_at into active_until from public.public_ai_leases
    where pool = p_pool order by expires_at desc offset (p_global_active - 1) limit 1;
  if active_until is not null then
    return jsonb_build_object('reason', 'global_concurrency', 'reset_at', active_until);
  end if;
  select expires_at into active_until from public.public_ai_leases
    where pool = p_pool and guest = p_guest order by expires_at desc offset (p_guest_active - 1) limit 1;
  if active_until is not null then
    return jsonb_build_object('reason', 'guest_concurrency', 'reset_at', active_until);
  end if;

  insert into public.public_ai_counters (pool, scope, subject, window_start, expires_at, used)
  select p_pool, pool_scopes[i], subjects[i], start_at, start_at + windows[i], 1
    from generate_series(1,4) i
    cross join lateral (select date_bin(windows[i], current_time_utc, '1970-01-01 00:00:00+00') start_at) stamp
  on conflict (pool, scope, subject, window_start)
  do update set used = public_ai_counters.used + 1;

  insert into public.public_ai_leases values (p_lease,p_pool,p_guest,current_time_utc + interval '90 seconds');
  return jsonb_build_object('reason', null, 'reset_at', null);
end $$;

create function public.release_public_ai(p_lease uuid) returns void
language sql security invoker set search_path = '' as $$
  delete from public.public_ai_leases where id = p_lease
$$;

create function public.reserve_public_ai_provider(p_amounts jsonb, p_limits jsonb) returns jsonb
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
  delete from public.public_ai_counters where pool = 'provider' and expires_at <= start_at - interval '168 hours';
  for metric in select key, value::int as amount, (p_limits->>key)::int as cap from jsonb_each_text(p_amounts) loop
    if metric.key not in ('gemini_calls','gemini_input','gemini_output','embedding_calls',
                           'embedding_tokens','pinecone_queries','pinecone_reads')
      or metric.amount is null or metric.amount < 1 or coalesce(metric.cap, 0) < 1 then
      raise exception 'invalid provider budget';
    end if;
    if metric.amount + coalesce((select used from public.public_ai_counters
      where pool = 'provider' and scope = metric.key and subject = 'all' and window_start = start_at), 0) > metric.cap then
      return jsonb_build_object('reason', 'provider_capacity', 'reset_at', start_at + interval '24 hours');
    end if;
  end loop;

  insert into public.public_ai_counters (pool,scope,subject,window_start,expires_at,used)
    select 'provider',key,'all',start_at,start_at + interval '24 hours',value::int from jsonb_each_text(p_amounts)
  on conflict (pool,scope,subject,window_start) do update set used = public_ai_counters.used + excluded.used;
  return jsonb_build_object('reason', null, 'reset_at', start_at + interval '24 hours');
end $$;

create function public.record_public_ai_provider(p_reset timestamptz, p_reserved jsonb, p_actual jsonb) returns void
language sql security invoker set search_path = '' as $$
  update public.public_ai_counters c
  set observed = c.observed + actual.value::int,
      used = c.used + greatest(0, actual.value::int - (p_reserved->>actual.key)::int)
  from jsonb_each_text(p_actual) actual
  where c.pool = 'provider' and c.scope = actual.key and c.subject = 'all'
    and c.window_start = p_reset - interval '24 hours' and p_reserved ? actual.key and actual.value::int >= 0
$$;

revoke all on function public.admit_public_ai(text,uuid,text,text,int,int,int,int,int,int),
  public.release_public_ai(uuid), public.reserve_public_ai_provider(jsonb,jsonb),
  public.record_public_ai_provider(timestamptz,jsonb,jsonb) from public, anon, authenticated, regulation_search;
grant execute on function public.admit_public_ai(text,uuid,text,text,int,int,int,int,int,int),
  public.release_public_ai(uuid), public.reserve_public_ai_provider(jsonb,jsonb),
  public.record_public_ai_provider(timestamptz,jsonb,jsonb) to service_role;
