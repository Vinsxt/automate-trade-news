-- Coordinate the cutover with old admission before acquiring schema locks.
select pg_advisory_xact_lock(1942051203, hashtext('local')),
       pg_advisory_xact_lock(1942051203, hashtext('production')),
       pg_advisory_xact_lock(1942051203, hashtext('provider'));

-- Free is the default. Each recorded Pro purchase grants one immutable term.
create table public.account_pro_periods (
  purchase_id uuid primary key,
  account_id uuid not null references auth.users(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  unique (account_id, starts_at),
  check (ends_at - starts_at = interval '720 hours')
);
alter table public.account_pro_periods enable row level security;
revoke all on public.account_pro_periods from public, anon, authenticated, regulation_search, public_ai_runtime, service_role;
grant select on public.account_pro_periods to public_ai_runtime;
grant select, insert on public.account_pro_periods to service_role;
create policy account_pro_periods_runtime on public.account_pro_periods for select to public_ai_runtime using (true);

create function public.grant_account_pro(p_account uuid, p_purchase uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  term public.account_pro_periods;
  starts timestamptz;
begin
  if p_account is null or p_purchase is null then raise exception 'account and purchase are required'; end if;
  perform pg_advisory_xact_lock(1942051205, hashtext(replace(p_account::text, '-', '')));
  select * into term from public.account_pro_periods where purchase_id = p_purchase;
  if found then
    if term.account_id <> p_account then raise exception 'purchase already assigned'; end if;
  else
    select greatest(clock_timestamp(), max(ends_at)) into starts
      from public.account_pro_periods where account_id = p_account;
    insert into public.account_pro_periods(purchase_id, account_id, starts_at, ends_at)
      values (p_purchase, p_account, starts, starts + interval '720 hours')
      returning * into term;
  end if;
  return jsonb_build_object('startsAt', term.starts_at, 'expiresAt', term.ends_at);
end $$;

-- A lease carries only the counter windows it charged. Release or expiration closes the refund window.
alter table public.public_ai_leases
  add column account_day_start timestamptz,
  add column account_month_start timestamptz,
  add column account_period_start timestamptz,
  add column account_refunded boolean not null default false;
grant update (account_day_start, account_month_start, account_period_start, account_refunded)
  on public.public_ai_leases to public_ai_runtime, service_role;

-- The old UTC aggregate cannot be split across a Jakarta midnight. Carry forward the
-- remaining overlapping records conservatively for the first Jakarta day only.
do $$
declare
  day_local timestamp;
  day_start timestamptz;
  day_end timestamptz;
begin
  day_local := date_trunc('day', clock_timestamp() at time zone 'Asia/Jakarta');
  day_start := day_local at time zone 'Asia/Jakarta';
  day_end := (day_local + interval '1 day') at time zone 'Asia/Jakarta';
  insert into public.public_ai_counters(pool, scope, subject, window_start, expires_at, used)
    select c.pool, 'account_day', c.subject, day_start, day_end, sum(c.used)
    from public.public_ai_counters c
    join auth.users u on replace(u.id::text, '-', '') = c.subject
    where c.pool in ('local','production') and c.scope = 'guest_day'
      and c.window_start < day_end and c.expires_at > day_start
    group by c.pool, c.subject
  on conflict do nothing;
  -- Existing shared provider usage all came from the previous Free-only runtime.
  insert into public.public_ai_counters(pool, scope, subject, window_start, expires_at, used, observed)
    select pool, scope, 'free', window_start, expires_at, used, observed
    from public.public_ai_counters where pool = 'provider' and subject = 'all' and expires_at > clock_timestamp()
  on conflict do nothing;
end $$;

create function public.read_account_ai_quota(p_pool text, p_guest text, p_now timestamptz default statement_timestamp()) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  local_now timestamp := p_now at time zone 'Asia/Jakarta';
  day_local timestamp := date_trunc('day', local_now);
  month_local timestamp := date_trunc('month', local_now);
  day_start timestamptz := day_local at time zone 'Asia/Jakarta';
  day_end timestamptz := (day_local + interval '1 day') at time zone 'Asia/Jakarta';
  month_start timestamptz := month_local at time zone 'Asia/Jakarta';
  period_start timestamptz := month_start;
  period_end timestamptz := (month_local + interval '1 month') at time zone 'Asia/Jakarta';
  period_scope text := 'account_month';
  entitlement public.account_pro_periods;
  access_ends_at timestamptz;
  daily_limit int := 5;
  period_limit int := 50;
  daily_used bigint;
  period_used bigint;
  plan text := 'free';
begin
  if p_pool is null or p_pool not in ('local','production') or p_guest is null
    or p_guest !~ '^[0-9a-f]{32}$' or p_now is null then raise exception 'invalid account quota'; end if;

  select * into entitlement from public.account_pro_periods
    where account_id = p_guest::uuid and starts_at <= p_now and ends_at > p_now
    order by starts_at desc limit 1;
  if found then
    plan := 'pro';
    daily_limit := 20;
    period_limit := 300;
    period_scope := 'account_period';
    period_start := entitlement.starts_at;
    period_end := entitlement.ends_at;
    select max(ends_at) into access_ends_at from public.account_pro_periods where account_id = p_guest::uuid;
  end if;

  select used into daily_used from public.public_ai_counters
    where pool = p_pool and scope = 'account_day' and subject = p_guest and window_start = day_start;
  select used into period_used from public.public_ai_counters
    where pool = p_pool and scope = period_scope and subject = p_guest and window_start = period_start;
  daily_used := coalesce(daily_used, 0);
  period_used := coalesce(period_used, 0);

  return jsonb_build_object(
    'plan', plan, 'expiresAt', access_ends_at,
    'dayStart', day_start, 'monthStart', month_start, 'periodStart', period_start,
    'daily', jsonb_build_object('used', daily_used, 'limit', daily_limit,
      'remaining', greatest(0, daily_limit - daily_used), 'resetAt', day_end),
    'period', jsonb_build_object('used', period_used, 'limit', period_limit,
      'remaining', greatest(0, period_limit - period_used), 'resetAt', period_end)
  );
end $$;

create or replace function public.admit_account_ai(
  p_pool text, p_lease uuid, p_guest text, p_ip text, p_guest_day int, p_ip_hour int, p_guest_minute int,
  p_global_day int, p_guest_active int, p_global_active int
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  now_at timestamptz;
  quota jsonb;
  decision jsonb;
  reset_at timestamptz;
  day_start timestamptz;
  month_start timestamptz;
  month_end timestamptz;
  pro_start timestamptz;
begin
  if p_pool is null or p_pool not in ('local','production') or p_guest is null or p_guest !~ '^[0-9a-f]{32}$'
    or p_guest_day is null or p_guest_day < 1 then raise exception 'invalid account admission'; end if;

  perform pg_advisory_xact_lock(1942051205, hashtext(p_guest));
  perform pg_advisory_xact_lock(1942051203, hashtext(p_pool));
  now_at := clock_timestamp();
  quota := public.read_account_ai_quota(p_pool, p_guest, now_at);
  if (quota #>> '{period,remaining}')::int = 0 then
    return jsonb_build_object('reason', case quota->>'plan' when 'pro' then 'account_period' else 'account_month' end,
      'reset_at', quota #> '{period,resetAt}', 'quota', quota);
  end if;
  if (quota #>> '{daily,remaining}')::int = 0 then
    perform public.record_public_ai_event('blocked_guest_day', p_pool);
    return jsonb_build_object('reason', 'guest_day', 'reset_at', quota #> '{daily,resetAt}', 'quota', quota);
  end if;

  -- The legacy helper still gates network, burst, concurrency and global usage. The account day is checked above.
  decision := public.admit_public_ai(p_pool, p_lease, p_guest, p_ip, 2147483647, p_ip_hour,
    p_guest_minute, p_global_day, p_guest_active, p_global_active);
  if decision->>'reason' is not null then
    return decision || jsonb_build_object('quota', quota);
  end if;

  day_start := (quota->>'dayStart')::timestamptz;
  month_start := (quota->>'monthStart')::timestamptz;
  month_end := ((month_start at time zone 'Asia/Jakarta') + interval '1 month') at time zone 'Asia/Jakarta';
  if quota->>'plan' = 'pro' then pro_start := (quota->>'periodStart')::timestamptz; end if;
  reset_at := (quota #>> '{period,resetAt}')::timestamptz;
  insert into public.public_ai_counters(pool, scope, subject, window_start, expires_at, used)
    select p_pool, w.scope, p_guest, w.starts, w.ends, 1
    from (values ('account_day', day_start, (quota #>> '{daily,resetAt}')::timestamptz),
      ('account_month', month_start, month_end), ('account_period', pro_start, reset_at)) w(scope, starts, ends)
    where w.starts is not null
  on conflict (pool, scope, subject, window_start) do update set used = public_ai_counters.used + 1;

  update public.public_ai_leases set account_day_start = day_start, account_month_start = month_start,
    account_period_start = pro_start where id = p_lease;
  return decision || jsonb_build_object('quota', public.read_account_ai_quota(p_pool, p_guest, now_at));
end $$;

create function public.restore_account_ai(p_pool text, p_lease uuid, p_guest text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  charge public.public_ai_leases;
begin
  if p_pool is null or p_pool not in ('local','production') or p_guest is null or p_guest !~ '^[0-9a-f]{32}$'
    or p_lease is null then raise exception 'invalid account restoration'; end if;

  perform pg_advisory_xact_lock(1942051203, hashtext(p_pool));
  update public.public_ai_leases set account_refunded = true
    where id = p_lease and pool = p_pool and guest = p_guest and account_day_start is not null
      and not account_refunded and expires_at > clock_timestamp() returning * into charge;

  if not found then
    if exists(select 1 from public.public_ai_leases
      where id = p_lease and pool = p_pool and guest = p_guest and account_refunded) then
      return public.read_account_ai_quota(p_pool, p_guest, clock_timestamp());
    end if;
    return null;
  end if;

  update public.public_ai_counters c set used = c.used - 1
    from (values ('account_day', charge.account_day_start), ('account_month', charge.account_month_start),
      ('account_period', charge.account_period_start)) w(scope, starts)
    where c.pool = p_pool and c.subject = p_guest and c.scope = w.scope and c.window_start = w.starts
      and c.used > 0;
  return public.read_account_ai_quota(p_pool, p_guest, clock_timestamp());
end $$;

create function public.reserve_account_ai_provider(
  p_amounts jsonb, p_limits jsonb, p_tier text, p_percent int
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  decision jsonb;
  reset_at timestamptz;
  start_at timestamptz;
begin
  if p_tier is null or p_tier not in ('free','pro') or p_percent is null or p_percent not between 1 and 100
    or (p_tier = 'free' and p_percent = 100) then
    raise exception 'invalid provider tier';
  end if;
  begin
    decision := public.reserve_public_ai_provider(p_amounts, p_limits);
    if decision->>'reason' is not null then return decision; end if;
    reset_at := (decision->>'reset_at')::timestamptz;
    start_at := reset_at - interval '24 hours';
    if exists (
      select 1 from jsonb_each_text(p_amounts) meter
      left join public.public_ai_counters c on c.pool = 'provider' and c.scope = meter.key
        and c.subject = p_tier and c.window_start = start_at
      where coalesce(c.used,0) + meter.value::int > floor((p_limits->>meter.key)::numeric * p_percent / 100)
    ) then
      -- Undo the shared reservation before returning a tier capacity denial.
      raise sqlstate 'PT429';
    end if;
    insert into public.public_ai_counters(pool, scope, subject, window_start, expires_at, used)
      select 'provider', key, p_tier, start_at, reset_at, value::int from jsonb_each_text(p_amounts)
    on conflict (pool, scope, subject, window_start) do update set used = public_ai_counters.used + excluded.used;
    return decision;
  exception when sqlstate 'PT429' then
    perform public.record_public_ai_event('blocked_provider_capacity', 'shared');
    return jsonb_build_object('reason', 'provider_capacity', 'reset_at', reset_at);
  end;
end $$;

create function public.record_account_ai_provider(p_reset timestamptz, p_reserved jsonb, p_actual jsonb, p_tier text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_tier is null or p_tier not in ('free','pro') then raise exception 'invalid provider tier'; end if;
  perform pg_advisory_xact_lock(1942051203, hashtext('provider'));
  perform public.record_public_ai_provider(p_reset, p_reserved, p_actual);
  update public.public_ai_counters c
    set observed = c.observed + actual.value::int,
      used = c.used + greatest(0, actual.value::int - (p_reserved->>actual.key)::int)
    from jsonb_each_text(p_actual) actual
    where c.pool = 'provider' and c.scope = actual.key and c.subject = p_tier
      and c.window_start = p_reset - interval '24 hours' and p_reserved ? actual.key and actual.value::int >= 0;
end $$;

revoke all on function public.grant_account_pro(uuid,uuid)
  from public, anon, authenticated, regulation_search, public_ai_runtime;
grant execute on function public.grant_account_pro(uuid,uuid) to service_role;

revoke all on function public.read_account_ai_quota(text,text,timestamptz), public.restore_account_ai(text,uuid,text),
  public.reserve_account_ai_provider(jsonb,jsonb,text,int), public.record_account_ai_provider(timestamptz,jsonb,jsonb,text)
  from public, anon, authenticated, regulation_search;
grant execute on function public.read_account_ai_quota(text,text,timestamptz), public.restore_account_ai(text,uuid,text),
  public.reserve_account_ai_provider(jsonb,jsonb,text,int), public.record_account_ai_provider(timestamptz,jsonb,jsonb,text)
  to public_ai_runtime, service_role;
