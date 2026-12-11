begin;
set local timezone = 'America/Los_Angeles';
truncate public.public_ai_counters, public.public_ai_leases;

create function pg_temp.admit(id uuid, guest text, network text, guest_day int default 5, ip_hour int default 20,
  guest_minute int default 2, global_day int default 200, guest_active int default 1, global_active int default 5)
returns jsonb language sql as $$
  select public.admit_public_ai('local',id,guest,network,guest_day,ip_hour,guest_minute,global_day,guest_active,global_active)
$$;

do $$
declare
  guest1 text := repeat('a',32);
  guest2 text := repeat('b',32);
  ip1 text := repeat('c',64);
  ip2 text := repeat('d',64);
  id1 uuid := gen_random_uuid();
  id2 uuid := gen_random_uuid();
  denial jsonb;
  usage jsonb := '{"gemini_calls":1,"gemini_input":100}';
  caps jsonb := '{"gemini_calls":2,"gemini_input":150}';
  reservation jsonb;
begin
  if exists (select 1 from pg_class where oid in ('public.public_ai_counters'::regclass, 'public.public_ai_leases'::regclass)
      and not relrowsecurity)
    or has_table_privilege('anon','public.public_ai_counters','select')
    or has_table_privilege('authenticated','public.public_ai_leases','insert')
    or has_function_privilege('regulation_search','public.release_public_ai(uuid)','execute') then
    raise exception 'quota store should be inaccessible to visitors and the corpus reader';
  end if;

  if pg_temp.admit(id1,guest1,ip1)->>'reason' is not null then raise exception 'first request rejected'; end if;
  if pg_temp.admit(id2,guest1,ip1)->>'reason' is distinct from 'guest_concurrency' then
    raise exception 'guest concurrency not enforced';
  end if;
  if pg_temp.admit(id2,guest2,ip2,global_active=>1)->>'reason' is distinct from 'global_concurrency' then
    raise exception 'global concurrency not enforced';
  end if;

  perform public.release_public_ai(id1);
  if pg_temp.admit(id2,guest1,ip1)->>'reason' is not null then raise exception 'released lease not recovered'; end if;
  perform public.release_public_ai(id2);
  if pg_temp.admit(id2,guest1,ip1)->>'reason' is distinct from 'guest_minute' then raise exception 'burst not enforced'; end if;
  denial := pg_temp.admit(id2,guest1,ip1,guest_day=>2);
  if denial->>'reason' is distinct from 'guest_day' or extract(epoch from (denial->>'reset_at')::timestamptz)::bigint % 86400 <> 0 then
    raise exception 'daily limits must reset at midnight UTC';
  end if;
  if pg_temp.admit(id2,guest2,ip1,ip_hour=>2)->>'reason' is distinct from 'ip_hour' then
    raise exception 'IP limit must survive a new guest cookie';
  end if;
  if pg_temp.admit(id2,guest2,ip2,global_day=>2)->>'reason' is distinct from 'global_day' then
    raise exception 'global limit must survive a new guest and IP';
  end if;
  if (select used from public.public_ai_counters where pool='local' and scope='global_day') <> 2 then
    raise exception 'denied requests must not increment any counter';
  end if;

  if pg_temp.admit(id1,guest2,ip2)->>'reason' is not null then raise exception 'new guest rejected'; end if;
  update public.public_ai_leases set expires_at=clock_timestamp()-interval '1 second' where id=id1;
  denial := pg_temp.admit(id2,guest2,ip2);
  if denial->>'reason' is not null or exists (select 1 from public.public_ai_leases where id=id1) then
    raise exception 'expired lease not recovered';
  end if;

  reservation := public.reserve_public_ai_provider(usage,caps);
  if reservation->>'reason' is not null then raise exception 'first provider allowance rejected'; end if;
  if public.reserve_public_ai_provider(usage,caps)->>'reason' is distinct from 'provider_capacity' then
    raise exception 'atomic provider allowance not enforced';
  end if;
  if (select used from public.public_ai_counters where pool='provider' and scope='gemini_calls') <> 1 then
    raise exception 'partial provider debit on denial';
  end if;
  perform public.record_public_ai_provider((reservation->>'reset_at')::timestamptz,usage,'{"gemini_input":120}');
  if (select (used,observed) from public.public_ai_counters where pool='provider' and scope='gemini_input') <> (120::bigint,120::bigint) then
    raise exception 'over-estimate adjustment and actual usage must be recorded';
  end if;
end $$;
rollback;
