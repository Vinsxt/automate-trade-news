begin;
do $$
begin
  if has_function_privilege('anon', 'public.prune_public_ai(text,int)', 'execute')
    or has_function_privilege('authenticated', 'public.record_public_ai_event(text,text)', 'execute')
    or has_function_privilege('regulation_search', 'public.record_public_ai_event(text,text)', 'execute') then
    raise exception 'Monitoring functions must remain internal';
  end if;
end $$;

delete from public.public_ai_counters where pool in ('production', 'provider', 'operations');
delete from public.public_ai_leases where pool = 'production';
insert into public.public_ai_leases (id, pool, guest, expires_at)
select gen_random_uuid(), 'production', repeat('1', 32), statement_timestamp() - interval '1 minute'
from generate_series(1, 201);
insert into public.public_ai_counters (pool, scope, subject, window_start, expires_at, used)
values ('production', 'global_day', 'all', statement_timestamp() - interval '3 days', statement_timestamp() - interval '2 days', 2);
set local role public_ai_runtime;
do $$
declare
  result jsonb;
  guest text := repeat('2',32);
  ip text := repeat('3',64);
  lease uuid := gen_random_uuid();
begin
  result := public.admit_public_ai('production', lease, guest, ip, 3, 3, 3, 2, 1, 1);
  if result->>'reason' is not null then raise exception 'Expired leases block active admission'; end if;
  if (select count(*) from public.public_ai_leases where expires_at <= statement_timestamp() and pool = 'production') <> 101 then
    raise exception 'Admission cleanup was not bounded';
  end if;

  result := public.admit_public_ai('production', gen_random_uuid(), guest, ip, 3, 3, 3, 2, 1, 1);
  if result->>'reason' is distinct from 'global_concurrency' then raise exception 'Active lease did not block concurrency'; end if;
  perform public.release_public_ai(lease);
  result := public.admit_public_ai('production', lease, guest, ip, 3, 3, 3, 2, 1, 1);
  if result->>'reason' is not null then raise exception 'Released lease still blocked work'; end if;
  result := public.admit_public_ai('production', gen_random_uuid(), guest, ip, 3, 3, 3, 2, 1, 1);
  if result->>'reason' is distinct from 'global_day' then raise exception 'Expected global request rejection'; end if;
  result := public.reserve_public_ai_provider('{"gemini_calls":2}', '{"gemini_calls":1}');
  if result->>'reason' is distinct from 'provider_capacity' then raise exception 'Expected global provider rejection'; end if;
  perform public.record_public_ai_event('failed_gemini', 'production');
  if (select count(*) from public.public_ai_counters where pool = 'operations' and used = 1
      and scope in ('blocked_global_concurrency','blocked_global_day','blocked_provider_capacity','failed_gemini')) <> 4 then
    raise exception 'Monitoring outcomes were not recorded';
  end if;
  if (select count(*) from public.public_ai_counters where pool = 'production' and scope = 'global_day') <> 2 then
    raise exception 'Default aggregate retention deleted recent history';
  end if;
  perform public.prune_public_ai('production', 1);
  if (select count(*) from public.public_ai_counters where pool = 'production' and scope = 'global_day') <> 1
    or (select count(*) from public.public_ai_leases where pool = 'production') <> 1 then
    raise exception 'Configured retention did not preserve active state';
  end if;
end $$;
rollback;
