begin;
set local role service_role;
do $$
declare key text := repeat('a',64);
begin
  if not public.reserve_regulation_answer(1) then raise exception 'First answer denied'; end if;
  if public.reserve_regulation_answer(1) then raise exception 'Answer cap exceeded'; end if;
  if public.read_regulation_answer(key) is not null then raise exception 'Unexpected cache item'; end if;
  perform public.finish_regulation_answer(key, '{"sections":[]}', 12, 6);
  if public.read_regulation_answer(key) is distinct from '{"sections":[]}' then raise exception 'Cache unavailable'; end if;
  if has_table_privilege('regulation_search','public.regulation_answer_cache','SELECT') or
     has_function_privilege('regulation_search','public.reserve_regulation_answer(int)','EXECUTE') or
     has_function_privilege('regulation_search','public.read_regulation_answer(text)','EXECUTE') or
     has_function_privilege('regulation_search','public.finish_regulation_answer(text,text,int,int)','EXECUTE') or
     has_function_privilege('anon','public.reserve_regulation_answer(int)','EXECUTE') then
    raise exception 'Answer privileges exceed intended role';
  end if;
end $$;
rollback;
