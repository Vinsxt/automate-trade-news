create role prototype_regulation_runtime nologin noinherit;
grant prototype_regulation_runtime to authenticator;
grant usage on schema public to prototype_regulation_runtime;

-- Reuse only the shared provider totals, verification counters and operational
-- aggregates. Account data, other quota pools and live leases have no policy.
grant select, insert, update, delete on public.public_ai_counters to prototype_regulation_runtime;
grant select, delete on public.public_ai_leases to prototype_regulation_runtime;
create policy prototype_regulation_counters on public.public_ai_counters to prototype_regulation_runtime
  using (pool in ('prototype-provider','verification') or (pool = 'provider' and subject = 'all')
    or (pool = 'operations' and subject in ('production','shared')))
  with check (pool in ('prototype-provider','verification') or (pool = 'provider' and subject = 'all')
    or (pool = 'operations' and subject in ('production','shared')));
grant execute on function public.prune_public_ai(text,int), public.record_public_ai_event(text,text),
  public.reserve_guest_verification(text,text), public.reserve_public_ai_provider(jsonb,jsonb),
  public.record_public_ai_provider(timestamptz,jsonb,jsonb) to prototype_regulation_runtime;

create table public.prototype_regulation_attempts (
  id uuid primary key,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  guest_id text not null check (guest_id ~ '^[0-9a-f]{32}$'),
  admitted_at timestamptz not null,
  expires_at timestamptz not null,
  outcome text not null check (outcome in (
    'pending', 'supported', 'missing_evidence', 'incomplete', 'conflicting', 'clarification',
    'invalid_grounding', 'provider_failure', 'invalid_request', 'internal_failure', 'expired'
  ))
);
alter table public.prototype_regulation_attempts enable row level security;
revoke all on public.prototype_regulation_attempts from public, anon, authenticated, regulation_search;
grant select, insert, update on public.prototype_regulation_attempts to prototype_regulation_runtime;
create policy prototype_regulation_runtime on public.prototype_regulation_attempts
  to prototype_regulation_runtime using (true) with check (true);

create function public.prototype_regulation_credit(p_action text, p_id uuid, p_ip text, p_guest text, p_outcome text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  now_at timestamptz;
  day_start timestamptz;
  reset_at timestamptz;
  remaining int;
  reason text;
  outcome text;
  total int;
  ip_today int;
  all_today int;
  guests_today int;
  returning_today boolean;
  ip_active int;
  all_active int;
begin
  if p_action is null or p_action not in ('status','admit','settle')
    or p_ip is null or p_ip !~ '^[0-9a-f]{64}$' or p_guest is null or p_guest !~ '^[0-9a-f]{32}$'
    or (p_action <> 'status' and p_id is null)
    or (p_action = 'settle' and (p_outcome is null or p_outcome in ('pending','expired'))) then
    raise exception 'invalid trial credit request';
  end if;
  perform pg_advisory_xact_lock(1942051203, hashtext('prototype-regulation-trial'));
  now_at := clock_timestamp();
  day_start := date_trunc('day', now_at, 'Asia/Jakarta');

  if p_action = 'settle' then
    update public.prototype_regulation_attempts a
       set outcome = case when a.expires_at <= now_at then 'expired'
         when exists (select 1 from public.public_ai_counters where pool = 'prototype-provider' and scope = 'halt') then 'provider_failure'
         else p_outcome end
     where a.id = p_id and a.ip_hash = p_ip and a.guest_id = p_guest and a.outcome = 'pending';
    select a.outcome into outcome from public.prototype_regulation_attempts a
      where a.id = p_id and a.ip_hash = p_ip and a.guest_id = p_guest;
    if outcome is null then raise exception 'unknown trial reservation'; end if;
  end if;

  select count(*),
    count(*) filter (where a.admitted_at >= day_start and a.ip_hash = p_ip),
    count(*) filter (where a.admitted_at >= day_start),
    count(distinct a.guest_id) filter (where a.admitted_at >= day_start),
    count(*) filter (where a.admitted_at >= day_start and a.guest_id = p_guest) > 0,
    count(*) filter (where a.outcome = 'pending' and a.expires_at > now_at and a.ip_hash = p_ip),
    count(*) filter (where a.outcome = 'pending' and a.expires_at > now_at),
    greatest(0, 3 - greatest(
      count(*) filter (where a.ip_hash = p_ip and (a.outcome = 'supported' or (a.outcome = 'pending' and a.expires_at > now_at))),
      count(*) filter (where a.guest_id = p_guest and (a.outcome = 'supported' or (a.outcome = 'pending' and a.expires_at > now_at)))
    ))
  into total, ip_today, all_today, guests_today, returning_today, ip_active, all_active, remaining
  from public.prototype_regulation_attempts a;

  if p_action = 'admit' then
    if exists (select 1 from public.public_ai_counters where pool = 'prototype-provider' and scope = 'halt') then
      reason := 'trial_provider_halted';
    elsif exists (select 1 from public.prototype_regulation_attempts a where a.id = p_id) then
      reason := 'trial_duplicate';
    elsif total >= 300 then
      reason := 'trial_closed';
    -- The first admitted request holds a slot until midnight WIB, even after a refund.
    elsif guests_today >= 3 and not returning_today then
      reason := 'global_day';
      reset_at := day_start + interval '24 hours';
    elsif ip_active >= 1 or all_active >= 2 then
      reason := case when ip_active >= 1 then 'ip_concurrency' else 'global_concurrency' end;
      select min(a.expires_at) into reset_at from public.prototype_regulation_attempts a
        where a.outcome = 'pending' and a.expires_at > now_at and (ip_active = 0 or a.ip_hash = p_ip);
    elsif remaining = 0 then
      reason := 'trial_credits_exhausted';
    elsif ip_today >= 8 or all_today >= 30 then
      reason := case when ip_today >= 8 then 'ip_day' else 'global_day' end;
      reset_at := day_start + interval '24 hours';
    else
      insert into public.prototype_regulation_attempts values (p_id, p_ip, p_guest, now_at, now_at + interval '40 seconds', 'pending');
      remaining := remaining - 1;
    end if;
  end if;
  return jsonb_build_object('reason', reason, 'reset_at', reset_at, 'remaining', remaining, 'outcome', outcome);
end $$;

-- Keep conservative trial allocations for its whole lifetime and reserve the
-- shared daily budget in the same transaction. Failed calls never refund either.
create function public.reserve_prototype_regulation_provider(p_amounts jsonb, p_limits jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  caps constant jsonb := '{"gemini_calls":60,"gemini_input":900000,"gemini_output":245760,"embedding_calls":150,"embedding_tokens":76800,"pinecone_queries":150,"pinecone_reads":3750}';
  daily constant jsonb := '{"gemini_calls":10,"gemini_input":150000,"gemini_output":40960,"embedding_calls":30,"embedding_tokens":15360,"pinecone_queries":30,"pinecone_reads":750}';
  epoch constant timestamptz := '1970-01-01 00:00:00+00';
  decision jsonb;
  reset_at timestamptz;
  start_at timestamptz;
begin
  if p_amounts is null or p_limits is null or jsonb_typeof(p_amounts) <> 'object' or p_amounts = '{}'::jsonb
    or exists (select 1 from jsonb_each_text(p_amounts) m where not caps ? m.key or m.value !~ '^[1-9][0-9]{0,8}$') then
    raise exception 'invalid trial provider reservation';
  end if;
  perform pg_advisory_xact_lock(1942051203, hashtext('provider'));
  if exists (select 1 from public.public_ai_counters where pool = 'prototype-provider' and scope = 'halt') then
    return jsonb_build_object('reason', 'trial_provider_halted', 'reset_at', null);
  end if;
  if exists (select 1 from jsonb_each_text(p_amounts) m
      left join public.public_ai_counters c on c.pool = 'prototype-provider' and c.scope = m.key
        and c.subject = 'lifetime' and c.window_start = epoch
      where coalesce(c.used, 0) + m.value::int > (caps->>m.key)::int) then
    return jsonb_build_object('reason', 'trial_provider_exhausted', 'reset_at', null);
  end if;
  decision := public.reserve_public_ai_provider(p_amounts, p_limits);
  if decision->>'reason' is not null then return decision; end if;
  reset_at := (decision->>'reset_at')::timestamptz;
  start_at := reset_at - interval '24 hours';
  -- A separate trial daily counter avoids imposing trial caps on account traffic.
  if exists (select 1 from jsonb_each_text(p_amounts) m
    left join public.public_ai_counters c on c.pool = 'prototype-provider' and c.scope = m.key
      and c.subject = 'daily' and c.window_start = start_at
    where coalesce(c.used, 0) + m.value::int > (daily->>m.key)::int) then
    raise sqlstate 'PT429';
  end if;
  insert into public.public_ai_counters(pool, scope, subject, window_start, expires_at, used)
    select 'prototype-provider', m.key, w.subject, w.start_at, w.expires_at, m.value::int
    from jsonb_each_text(p_amounts) m
    cross join (values ('lifetime', epoch, 'infinity'::timestamptz), ('daily', start_at, reset_at)) w(subject, start_at, expires_at)
  on conflict (pool, scope, subject, window_start) do update set used = public_ai_counters.used + excluded.used;
  return decision;
exception when sqlstate 'PT429' then
  return jsonb_build_object('reason', 'provider_capacity', 'reset_at', reset_at);
end $$;

create function public.record_prototype_regulation_provider(p_reset timestamptz, p_reserved jsonb, p_actual jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(1942051203, hashtext('provider'));
  perform public.record_public_ai_provider(p_reset, p_reserved, p_actual);
  update public.public_ai_counters c
    set observed = c.observed + m.value::int,
        used = c.used + greatest(0, m.value::int - (p_reserved->>m.key)::int)
    from jsonb_each_text(p_actual) m
    where c.pool = 'prototype-provider' and c.scope = m.key and p_reserved ? m.key and m.value::int >= 0
      and (c.subject = 'lifetime' or (c.subject = 'daily' and c.window_start = p_reset - interval '24 hours'));
  if exists (select 1 from jsonb_each_text(p_actual) m where m.value::int > (p_reserved->>m.key)::int) then
    insert into public.public_ai_counters(pool, scope, subject, window_start, expires_at)
      values ('prototype-provider', 'halt', 'lifetime', '1970-01-01 00:00:00+00', 'infinity')
      on conflict do nothing;
  end if;
end $$;

revoke all on function public.prototype_regulation_credit(text,uuid,text,text,text),
  public.reserve_prototype_regulation_provider(jsonb,jsonb),
  public.record_prototype_regulation_provider(timestamptz,jsonb,jsonb)
  from public, anon, authenticated, regulation_search, public_ai_runtime;
grant execute on function public.prototype_regulation_credit(text,uuid,text,text,text),
  public.reserve_prototype_regulation_provider(jsonb,jsonb),
  public.record_prototype_regulation_provider(timestamptz,jsonb,jsonb) to prototype_regulation_runtime;
