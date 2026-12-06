begin;
delete from public.public_ai_counters where pool in ('verification', 'production');

do $$
begin
  if has_function_privilege('anon', 'public.reserve_guest_verification(text,text)', 'execute')
    or has_function_privilege('authenticated', 'public.reserve_guest_verification(text,text)', 'execute')
    or has_function_privilege('regulation_search', 'public.reserve_guest_verification(text,text)', 'execute') then
    raise exception 'verification must be restricted to the runtime role';
  end if;
end $$;

set local role public_ai_runtime;
do $$
declare
  result jsonb;
  quota jsonb;
  address text := repeat('a', 64);
  guest text := repeat('b', 32);
begin
  result := public.reserve_guest_verification(address, repeat('c', 64));
  if result->>'reason' is not null then raise exception 'first verification was denied'; end if;
  result := public.reserve_guest_verification(repeat('b',64), repeat('c', 64));
  if result->>'reason' is distinct from 'verification_replayed' then
    raise exception 'replay was allowed across separate IPs';
  end if;
  for i in 1..11 loop
    result := public.reserve_guest_verification(address, lpad(i::text, 64, '0'));
    if result->>'reason' is not null then raise exception 'verification exhausted too early'; end if;
  end loop;
  result := public.reserve_guest_verification(address, repeat('d', 64));
  if result->>'reason' is distinct from 'verification_limit' or result->>'reset_at' is null then
    raise exception 'verification attempts exceeded the per-IP cap';
  end if;

  quota := public.read_public_ai_guest_quota('production', guest, 1);
  if (quota->>'remaining')::int is distinct from 1 then raise exception 'incorrect initial quota'; end if;
  result := public.admit_public_ai('production','00000000-0000-0000-0000-000000000125',guest,address,1,10,2,10,1,5);
  if result->'quota'->>'resetAt' is distinct from quota->>'resetAt'
    or (result->'quota'->>'remaining')::int is distinct from 0 then
    raise exception 'admission and status quota are inconsistent';
  end if;
  result := public.admit_public_ai('production','00000000-0000-0000-0000-000000000126',guest,address,1,10,2,10,1,5);
  if result->>'reason' is distinct from 'guest_day'
    or result->'quota'->>'resetAt' is distinct from result->>'reset_at' then
    raise exception 'exhaustion did not return the daily reset';
  end if;
end $$;

rollback;
