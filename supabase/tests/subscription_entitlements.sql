begin;

do $$
declare
  signature text := 'public.grant_account_pro(uuid,uuid)';
begin
  if has_function_privilege('anon',signature,'execute') or has_function_privilege('authenticated',signature,'execute')
    or has_function_privilege('public_ai_runtime',signature,'execute')
    or not has_function_privilege('service_role',signature,'execute')
    or has_table_privilege('authenticated','public.account_pro_periods','select')
    or has_table_privilege('public_ai_runtime','public.account_pro_periods','insert')
    or has_table_privilege('authenticated','public.public_ai_counters','update') then
    raise exception 'entitlement permissions are not restricted';
  end if;
end $$;

do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  person text := replace(a::text,'-','');
  expiring text := replace(b::text,'-','');
  purchase uuid := gen_random_uuid();
  lease uuid;
  quota jsonb;
  decision jsonb;
  term jsonb;
  renewal jsonb;
  moment timestamptz := clock_timestamp();
  dstart timestamptz := date_trunc('day', moment at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  dend timestamptz := ((dstart at time zone 'Asia/Jakarta') + interval '1 day') at time zone 'Asia/Jakarta';
  mstart timestamptz := date_trunc('month', moment at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  mend timestamptz := ((mstart at time zone 'Asia/Jakarta') + interval '1 month') at time zone 'Asia/Jakarta';
begin
  insert into auth.users(id) values (a), (b);
  quota := public.read_account_ai_quota('local',person);
  if quota->>'plan' is distinct from 'free' or quota->>'expiresAt' is not null
    or (quota #>> '{daily,limit}')::int is distinct from 5 or (quota #>> '{period,limit}')::int is distinct from 50 then
    raise exception 'new accounts must have Free allowance without expiration';
  end if;
  quota := public.read_account_ai_quota('local',person,'2026-12-31 16:59:59+00');
  if (quota #>> '{daily,resetAt}')::timestamptz is distinct from '2026-12-31 17:00:00+00'::timestamptz
    or (quota #>> '{period,resetAt}')::timestamptz is distinct from '2026-12-31 17:00:00+00'::timestamptz then
    raise exception 'Jakarta day and month must close together on month-end';
  end if;
  quota := public.read_account_ai_quota('local',person,'2026-12-31 17:00:00+00');
  if (quota #>> '{daily,resetAt}')::timestamptz is distinct from '2027-01-01 17:00:00+00'::timestamptz
    or (quota #>> '{period,resetAt}')::timestamptz is distinct from '2027-01-31 17:00:00+00'::timestamptz then
    raise exception 'new Jakarta day and month not recognized';
  end if;

  for i in 1..5 loop
    lease := gen_random_uuid();
    decision := public.admit_account_ai('local',lease,person,lpad(i::text,64,'0'),5,1000,1000,1000,1,5);
    if decision->>'reason' is not null or (decision #>> '{quota,daily,used}')::int is distinct from i then
      raise exception 'daily Free admission failed: %', decision;
    end if;
    perform public.release_public_ai(lease);
  end loop;
  decision := public.admit_account_ai('local',gen_random_uuid(),person,repeat('a',64),5,1000,1000,1000,1,5);
  if decision->>'reason' is distinct from 'guest_day' then raise exception 'switching IP bypassed Free daily quota'; end if;

  term := public.grant_account_pro(a,purchase);
  if public.grant_account_pro(a,purchase) <> term then raise exception 'purchase retry changed entitlement'; end if;
  renewal := public.grant_account_pro(a, gen_random_uuid());
  if (renewal->>'startsAt')::timestamptz is distinct from (term->>'expiresAt')::timestamptz
    or (term->>'expiresAt')::timestamptz - (term->>'startsAt')::timestamptz <> interval '720 hours' then
    raise exception 'early renewal overlapped the current period';
  end if;
  quota := public.read_account_ai_quota('local',person,clock_timestamp());
  if quota->>'plan' is distinct from 'pro'
    or (quota #>> '{daily,remaining}')::int is distinct from 15
    or (quota #>> '{period,remaining}')::int is distinct from 300
    or (quota #>> '{period,resetAt}')::timestamptz is distinct from (term->>'expiresAt')::timestamptz
    or (quota->>'expiresAt')::timestamptz is distinct from (renewal->>'expiresAt')::timestamptz then
    raise exception 'upgrade or renewal reset the wrong bucket: %', quota;
  end if;

  update public.public_ai_counters set used = 19 where scope='account_day' and public_ai_counters.subject=person;
  decision := public.admit_account_ai('local',gen_random_uuid(),person,repeat('b',64),5,1000,1000,1000,1,5);
  if decision->>'reason' is not null or (decision #>> '{quota,daily,remaining}')::int is distinct from 0 then
    raise exception '20th Pro admission must succeed and exhaust the day';
  end if;
  delete from public.public_ai_leases where guest=person;
  decision := public.admit_account_ai('local',gen_random_uuid(),person,repeat('c',64),5,1000,1000,1000,1,5);
  if decision->>'reason' is distinct from 'guest_day' then raise exception '21st Pro request was not blocked'; end if;

  update public.public_ai_counters set used = 0 where scope='account_day' and public_ai_counters.subject=person;
  update public.public_ai_counters set used = 299 where scope='account_period' and public_ai_counters.subject=person;
  lease := gen_random_uuid();
  decision := public.admit_account_ai('local',lease,person,repeat('d',64),5,1000,1000,1000,1,5);
  if decision->>'reason' is not null or (decision #>> '{quota,period,remaining}')::int is distinct from 0 then
    raise exception '300th Pro admission must succeed and exhaust the term: %',decision;
  end if;
  decision := public.admit_account_ai('local',gen_random_uuid(),person,repeat('e',64),5,1000,1000,1000,1,5);
  if decision->>'reason' is distinct from 'account_period' then raise exception '301st Pro request was not blocked'; end if;

  decision := public.reserve_account_ai_provider('{"pinecone_queries":7}', '{"pinecone_queries":10}', 'free',70);
  if decision->>'reason' is not null then raise exception 'Free provider reservation failed'; end if;
  perform public.record_account_ai_provider((decision->>'reset_at')::timestamptz,
    '{"pinecone_queries":7}', '{"pinecone_queries":7}', 'free');
  decision := public.reserve_account_ai_provider('{"pinecone_queries":1}', '{"pinecone_queries":10}', 'free',70);
  if decision->>'reason' is distinct from 'provider_capacity' then raise exception 'Free consumed protected Pro capacity'; end if;
  decision := public.reserve_account_ai_provider('{"pinecone_queries":3}', '{"pinecone_queries":10}', 'pro',100);
  if decision->>'reason' is not null then raise exception 'shared reservation was not rolled back for denied Free'; end if;
  perform public.record_account_ai_provider((decision->>'reset_at')::timestamptz,
    '{"pinecone_queries":3}', '{"pinecone_queries":4}', 'pro');

  quota := public.restore_account_ai('local',lease,person);
  if quota is null or quota is distinct from public.restore_account_ai('local',lease,person)
    or (quota #>> '{daily,used}')::int is distinct from 0
    or (quota #>> '{period,used}')::int is distinct from 299 then
    raise exception 'restoration is not idempotent or failed to restore both account buckets';
  end if;
  if (select used from public.public_ai_counters where scope='account_month' and public_ai_counters.subject=person) is distinct from 6
    or (select used from public.public_ai_counters where pool='provider' and scope='pinecone_queries' and public_ai_counters.subject='all') is distinct from 11
    or (select observed from public.public_ai_counters where pool='provider' and scope='pinecone_queries' and public_ai_counters.subject='pro') is distinct from 4 then
    raise exception 'restoration affected provider records or missed calendar usage';
  end if;
  perform public.release_public_ai(lease);
  if public.restore_account_ai('local',lease,person) is not null then raise exception 'closed lease refunded'; end if;

  insert into public.account_pro_periods values (gen_random_uuid(),b,moment - interval '721 hours',moment - interval '1 hour');
  insert into public.public_ai_counters(pool,scope,subject,window_start,expires_at,used)
    values ('local','account_day',expiring,dstart,dend,6), ('local','account_month',expiring,mstart,mend,50);
  quota := public.read_account_ai_quota('local',expiring,clock_timestamp());
  if quota->>'plan' is distinct from 'free' or (quota #>> '{daily,used}')::int is distinct from 6
    or (quota #>> '{period,used}')::int is distinct from 50 then
    raise exception 'expiration reset history or retained Pro rights';
  end if;
  decision := public.admit_account_ai('local',gen_random_uuid(),expiring,repeat('f',64),5,1000,1000,1000,1,5);
  if decision->>'reason' is distinct from 'account_month' then raise exception 'expired Pro bypassed Free monthly cap'; end if;
  term := public.grant_account_pro(b,gen_random_uuid());
  quota := public.read_account_ai_quota('local',expiring,clock_timestamp());
  if quota->>'plan' is distinct from 'pro' or (quota #>> '{daily,used}')::int is distinct from 6
    or (quota #>> '{period,remaining}')::int is distinct from 300 then
    raise exception 'reactivation reset daily history or failed to start the new paid term';
  end if;
end $$;

rollback;
