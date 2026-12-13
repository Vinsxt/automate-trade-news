begin;

do $$
begin
  if has_function_privilege('anon', 'public.admit_account_ai(text,uuid,text,text,int,int,int,int,int,int)', 'execute')
    or has_function_privilege('authenticated', 'public.admit_account_ai(text,uuid,text,text,int,int,int,int,int,int)', 'execute')
    or has_table_privilege('authenticated', 'public.public_ai_counters', 'select')
    or has_table_privilege('anon', 'public.public_ai_leases', 'select')
    or not (select relrowsecurity from pg_class where oid = 'public.public_ai_counters'::regclass)
    or not (select relrowsecurity from pg_class where oid = 'public.public_ai_leases'::regclass) then
    raise exception 'account quota permissions are too broad';
  end if;
end $$;

set local role public_ai_runtime;
do $$
declare
  account_key text := replace(gen_random_uuid()::text, '-', '');
  month_start timestamptz := date_trunc('month', clock_timestamp() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  month_end timestamptz := (date_trunc('month', clock_timestamp() at time zone 'Asia/Jakarta') + interval '1 month') at time zone 'Asia/Jakarta';
  decision jsonb;
  lease uuid;
begin
  for i in 1..5 loop
    lease := gen_random_uuid();
    decision := public.admit_account_ai('production', lease, account_key, lpad(i::text, 64, '0'), 500, 1000, 1000, 1000, 1, 5);
    if decision->>'reason' is not null then raise exception 'account should be admitted: %', decision; end if;
    perform public.release_public_ai(lease);
  end loop;

  decision := public.admit_account_ai('production', gen_random_uuid(), account_key, repeat('f', 64), 500, 1000, 1000, 1000, 1, 5);
  if decision->>'reason' is distinct from 'guest_day' then raise exception 'switching IPs bypassed the daily account limit'; end if;
  if (select used from public.public_ai_counters where scope = 'account_month' and public_ai_counters.subject = account_key) is distinct from 5 then
    raise exception 'daily rejection consumed monthly allowance';
  end if;

  update public.public_ai_counters c set used = 50 where c.scope = 'account_month' and c.subject = account_key and c.window_start = month_start;
  lease := gen_random_uuid();
  decision := public.admit_account_ai('production', lease, account_key, repeat('e', 64), 5, 1000, 1000, 1000, 1, 5);
  if decision->>'reason' is distinct from 'account_month' or (decision->>'reset_at')::timestamptz is distinct from month_end
    or exists(select 1 from public.public_ai_leases where id = lease) then
    raise exception 'monthly exhaustion should return the Jakarta reset without creating a lease';
  end if;
end $$;

rollback;
