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
savepoint guest_slots;
do $$
declare
  r jsonb;
  attempt uuid;
  guest text;
  ip text := repeat('a',64);
  today timestamptz := date_trunc('day',clock_timestamp(),'Asia/Jakarta');
begin
  for i in 1..4 loop
    perform public.prototype_regulation_credit('status', null, ip, md5(i::text));
  end loop;
  for i in 1..3 loop
    guest := md5(i::text);
    attempt := gen_random_uuid();
    r := public.prototype_regulation_credit('admit', attempt, ip, guest);
    if r->>'reason' is not null then raise exception 'slot % denied: %', i, r; end if;
    perform public.prototype_regulation_credit('settle', attempt, ip, guest, 'missing_evidence');
  end loop;
  ip := repeat('b',64);
  attempt := gen_random_uuid();
  r := public.prototype_regulation_credit('admit', attempt, ip, md5('4'));
  if r->>'reason' is distinct from 'global_day'
    or (r->>'reset_at')::timestamptz is distinct from (today + interval '24 hours')
    or (select count(*) from public.prototype_regulation_attempts) <> 3 then
    raise exception 'fourth guest was not blocked cleanly: %', r;
  end if;
  r := public.prototype_regulation_credit('admit', gen_random_uuid(), ip, md5('1'));
  if r->>'reason' is not null then raise exception 'returning guest denied: %', r; end if;
  update public.prototype_regulation_attempts set admitted_at = today - interval '1 second',
    expires_at = today - interval '1 second';
  r := public.prototype_regulation_credit('admit', attempt, ip, md5('4'));
  if r->>'reason' is not null then raise exception 'slots did not reset: %', r; end if;
end $$;
rollback to guest_slots;
do $$
declare
  ip text := repeat('a', 64);
  guest text := repeat('b', 32);
  attempt uuid;
  r jsonb;
begin
  if exists (select 1 from public.public_ai_counters where pool = 'production') then
    raise exception 'trial can see account counter';
  end if;
  for i in 1..3 loop
    attempt := gen_random_uuid();
    r := public.prototype_regulation_credit('admit', attempt, ip, guest);
    if r->>'reason' is not null then raise exception 'unexpected admission: %', r; end if;
    r := public.prototype_regulation_credit('admit', attempt, ip, guest);
    if r->>'reason' <> 'trial_duplicate' then raise exception 'request replay admitted'; end if;
    r := public.prototype_regulation_credit('settle', attempt, ip, guest, 'supported');
    if r->>'outcome' <> 'supported' or (r->>'remaining')::int <> 3-i then raise exception 'incorrect settlement: %', r; end if;
    r := public.prototype_regulation_credit('settle', attempt, ip, guest, 'internal_failure');
    if r->>'outcome' <> 'supported' then raise exception 'replayed refund undid a charge'; end if;
  end loop;
  r := public.prototype_regulation_credit('admit', gen_random_uuid(), ip, repeat('c',32));
  if r->>'reason' <> 'trial_credits_exhausted' then raise exception 'replacement guest reset IP quota'; end if;
  r := public.prototype_regulation_credit('admit', gen_random_uuid(), repeat('c',64), guest);
  if r->>'reason' <> 'trial_credits_exhausted' then raise exception 'IP change reset guest quota'; end if;

  ip := repeat('e',64);
  guest := repeat('f',32);
  for i in 1..8 loop
    attempt := gen_random_uuid();
    r := public.prototype_regulation_credit('admit', attempt, ip, guest);
    if r->>'reason' is not null then raise exception 'trial attempts exhausted too early'; end if;
    r := public.prototype_regulation_credit('settle', attempt, ip, guest, 'missing_evidence');
    if (r->>'remaining')::int <> 3 then raise exception 'failed answer consumed a credit'; end if;
  end loop;
  r := public.prototype_regulation_credit('admit', gen_random_uuid(), ip, guest);
  if r->>'reason' <> 'ip_day' or r->>'reset_at' is null then raise exception 'daily attempt cap failed'; end if;
  update public.prototype_regulation_attempts set admitted_at = admitted_at - interval '24 hours' where ip_hash = ip;
  attempt := gen_random_uuid();
  r := public.prototype_regulation_credit('admit', attempt, ip, guest);
  if r->>'reason' is not null then raise exception 'previous day reduced allowance'; end if;
  update public.prototype_regulation_attempts set expires_at = now() - interval '1 second' where id = attempt;
  r := public.prototype_regulation_credit('settle', attempt, ip, guest, 'supported');
  if r->>'outcome' <> 'expired' or (r->>'remaining')::int <> 3 then raise exception 'expired credit was charged'; end if;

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

  for i in 1..(30 - (select count(*) from public.prototype_regulation_attempts
    where admitted_at >= date_trunc('day', now(), 'Asia/Jakarta'))) loop
    ip := lpad(to_hex(i),64,'0');
    attempt := gen_random_uuid();
    r := public.prototype_regulation_credit('admit', attempt, ip, guest);
    if r->>'reason' is not null then raise exception 'global day exhausted too early: %', r; end if;
    perform public.prototype_regulation_credit('settle', attempt, ip, guest, 'missing_evidence');
  end loop;
  r := public.prototype_regulation_credit('admit', gen_random_uuid(), repeat('d',64), guest);
  if r->>'reason' <> 'global_day' then raise exception 'global daily cap was bypassed'; end if;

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
  if r->>'outcome' <> 'provider_failure' or (r->>'remaining')::int <> 3 then
    raise exception 'accounting halt charged an in-flight credit';
  end if;
  r := public.prototype_regulation_credit('admit', gen_random_uuid(), ip, guest);
  if r->>'reason' <> 'trial_provider_halted' then raise exception 'accounting halt allowed new admission'; end if;
end $$;
rollback;
