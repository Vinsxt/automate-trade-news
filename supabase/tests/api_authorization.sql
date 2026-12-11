begin;
do $$
declare
  lease uuid := gen_random_uuid();
  decision jsonb;
begin
  if has_function_privilege('anon','public.admit_public_ai(text,uuid,text,text,int,int,int,int,int,int)','execute')
    or has_function_privilege('authenticated','public.reserve_regulation_search_usage(int,int,int,int)','execute')
    or has_function_privilege('regulation_search','public.read_regulation_answer(text)','execute')
    or has_function_privilege('public_ai_runtime','public.publish_regulation_vectors(uuid,text,text,text,text,uuid[])','execute')
    or has_function_privilege('public_ai_runtime','public.finish_regulation_extraction(uuid,text,text,text,text,text,jsonb,jsonb,boolean)','execute')
    or has_table_privilege('public_ai_runtime','public.regulation_chunks','select')
    or has_table_privilege('public_ai_runtime','public.regulation_sources','insert')
    or has_column_privilege('public_ai_runtime','public.trade_explanation_attempts','quota_day','update')
    or has_table_privilege('public_ai_runtime','public.ai_analyses','delete')
    or (select public from storage.buckets where id='regulations') is distinct from false then
    raise exception 'Role or bucket crosses the authorization boundary';
  end if;

  set local role public_ai_runtime;
  decision := public.admit_public_ai('production',lease,replace(gen_random_uuid()::text,'-',''),
    replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''),5,20,2,200,1,5);
  if decision->>'reason' is not null then raise exception 'Scoped admission unexpectedly denied'; end if;
  perform public.release_public_ai(lease);
  perform public.reserve_public_ai_provider('{"gemini_calls":1}','{"gemini_calls":10000000}');
  if public.reserve_bps_coffee_analysis(repeat('a',64),'test','test',repeat('a',64),1,false)->>'state'
      is distinct from 'unavailable' then raise exception 'Scoped coffee reservation failed'; end if;
end $$;
rollback;
