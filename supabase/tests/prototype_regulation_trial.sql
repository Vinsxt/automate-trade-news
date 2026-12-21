begin;
insert into public.public_ai_counters(pool,scope,subject,window_start,expires_at,used) values
  ('production','global_day','all', now(), now() + interval '1 day', 1);
do $$
begin
  if has_function_privilege('anon', 'public.prototype_regulation_credit(text,uuid,text,text,text)', 'execute')
    or has_function_privilege('authenticated', 'public.reserve_prototype_regulation_provider(jsonb,jsonb)', 'execute')
    or has_table_privilege('anon', 'public.prototype_regulation_attempts', 'select')
    or has_function_privilege('prototype_regulation_runtime','public.read_account_ai_quota(text,text,timestamptz)','execute') then
    raise exception 'trial permission boundary is too broad';
  end if;
end $$;
set local role prototype_regulation_runtime;
do $$
declare
  ip text := repeat('a',64);
  guest text := repeat('b',32);
  today timestamptz := date_trunc('day',clock_timestamp(),'Asia/Jakarta');
  attempt uuid;
  r jsonb;
begin
  if exists (select 1 from public.public_ai_counters where pool = 'production') then
    raise exception 'trial can see account counter';
  end if;
  for day_case in 1..2 loop
    -- One guest can spend all five. Five different guests share the same counter.
    for i in 1..5 loop
      if day_case = 2 then guest := md5(i::text); ip := repeat(guest,2); end if;
      r := public.prototype_regulation_credit('status', null, ip, guest);
      if (r->>'remaining')::int is distinct from 6-i then raise exception 'incorrect shared status: %', r; end if;
      attempt := gen_random_uuid();
      r := public.prototype_regulation_credit('admit', attempt, ip, guest);
      if r->>'reason' is not null or (r->>'remaining')::int is distinct from 5-i then
        raise exception 'unexpected admission: %', r;
      end if;
      r := public.prototype_regulation_credit('admit', attempt, ip, guest);
      if r->>'reason' is distinct from 'trial_duplicate' then raise exception 'duplicate admission'; end if;
      r := public.prototype_regulation_credit('settle', attempt, ip, guest,
        case when day_case = 1 then 'supported' else 'missing_evidence' end);
      r := public.prototype_regulation_credit('settle', attempt, ip, guest, 'invalid_request');
      if r->>'outcome' is distinct from (case when day_case = 1 then 'supported' else 'missing_evidence' end)
        or (r->>'remaining')::int is distinct from 5-i then raise exception 'settlement replay: %', r; end if;
    end loop;
    r := public.prototype_regulation_credit('admit', gen_random_uuid(), repeat('c',64), repeat('c',32));
    if r->>'reason' is distinct from 'global_day' or (r->>'remaining')::int is distinct from 0
      or (r->>'reset_at')::timestamptz is distinct from today + interval '24 hours'
      or (select count(*) from public.prototype_regulation_attempts where admitted_at >= today) <> 5 then
      raise exception 'sixth question not blocked: %', r;
    end if;
    update public.prototype_regulation_attempts set admitted_at = today - interval '1 second';
  end loop;
  for i in 1..8 loop
    attempt := gen_random_uuid();
    perform public.prototype_regulation_credit('admit', attempt, ip, guest);
    r := public.prototype_regulation_credit('settle', attempt, ip, guest, 'invalid_request');
    if (r->>'remaining')::int is distinct from 5 then raise exception 'malformed input charged'; end if;
  end loop;
  r := public.prototype_regulation_credit('admit', gen_random_uuid(), ip, guest);
  if r->>'reason' is distinct from 'ip_day' then raise exception 'abuse cap failed'; end if;
  ip := repeat('e',64);
  attempt := gen_random_uuid();
  perform public.prototype_regulation_credit('admit', attempt, ip, guest);
  update public.prototype_regulation_attempts set expires_at = now() - interval '1 second' where id = attempt;
  r := public.prototype_regulation_credit('settle', attempt, ip, guest, 'supported');
  if r->>'outcome' is distinct from 'expired' or (r->>'remaining')::int is distinct from 4 then
    raise exception 'expired attempt not counted';
  end if;

  r := public.reserve_prototype_regulation_provider('{"embedding_calls":1}', '{"embedding_calls":30}');
  if r->>'reason' is not null then raise exception 'provider reservation rejected'; end if;
  perform public.record_prototype_regulation_provider((r->>'reset_at')::timestamptz,'{"embedding_calls":1}','{"embedding_calls":1}');
  if not exists(select 1 from public.public_ai_counters where pool = 'prototype-provider' and subject = 'lifetime' and scope = 'embedding_calls' and used = 1 and observed = 1)
    then raise exception 'missing isolated provider usage'; end if;
  r := public.reserve_prototype_regulation_provider('{"embedding_calls":150}', '{"embedding_calls":300}');
  if r->>'reason' <> 'trial_provider_exhausted' then raise exception 'lifetime cap was bypassed'; end if;
  r := public.reserve_prototype_regulation_provider('{"embedding_calls":30}', '{"embedding_calls":300}');
  if r->>'reason' <> 'provider_capacity' then raise exception 'daily trial cap was bypassed'; end if;
  if (select sum(used) from public.public_ai_counters where pool = 'provider' and scope = 'embedding_calls') <> 1 then
    raise exception 'rejected trial reservation consumed the shared budget';
  end if;
  r := public.reserve_prototype_regulation_provider('{"gemini_calls":11}', '{"gemini_calls":100}');
  if r->>'reason' <> 'provider_capacity' then raise exception 'Gemini daily cap was bypassed'; end if;
  r := public.reserve_prototype_regulation_provider('{"gemini_calls":61}', '{"gemini_calls":100}');
  if r->>'reason' <> 'trial_provider_exhausted' then raise exception 'Gemini lifetime cap was bypassed'; end if;
  r := public.reserve_prototype_regulation_provider('{"pinecone_queries":1}', '{"pinecone_queries":10}');
  if r->>'reason' is not null then raise exception 'Gemini exhaustion blocked Pinecone'; end if;

  ip := repeat('d',64);
  attempt := gen_random_uuid();
  update public.prototype_regulation_attempts set admitted_at = admitted_at - interval '24 hours';
  r := public.prototype_regulation_credit('admit', attempt, ip, guest);
  if r->>'reason' is not null then raise exception 'could not admit halt test'; end if;
  r := public.reserve_prototype_regulation_provider('{"gemini_calls":1}', '{"gemini_calls":100}');
  perform public.record_prototype_regulation_provider((r->>'reset_at')::timestamptz,'{"gemini_calls":1}','{"gemini_calls":2}');
  r := public.reserve_prototype_regulation_provider('{"pinecone_queries":1}', '{"pinecone_queries":10}');
  if r->>'reason' <> 'trial_provider_halted' then raise exception 'accounting halt allowed Pinecone'; end if;
  r := public.prototype_regulation_credit('settle', attempt, ip, guest, 'supported');
  if r->>'outcome' <> 'provider_failure' or (r->>'remaining')::int is distinct from 4 then
    raise exception 'accounting halt lost the attempt or allowed a supported answer';
  end if;
  r := public.prototype_regulation_credit('admit', gen_random_uuid(), ip, guest);
  if r->>'reason' <> 'trial_provider_halted' then raise exception 'accounting halt allowed new admission'; end if;
end $$;
rollback;
