create table public.regulation_answer_usage (
  day date primary key, calls int not null default 0, input_tokens bigint not null default 0, output_tokens bigint not null default 0
);
create table public.regulation_answer_cache (
  evidence_hash text primary key check (evidence_hash ~ '^[0-9a-f]{64}$'),
  selection text not null check (octet_length(selection) between 1 and 8192),
  created_at timestamptz not null default now()
);
alter table public.regulation_answer_usage enable row level security;
alter table public.regulation_answer_cache enable row level security;
revoke all on public.regulation_answer_usage, public.regulation_answer_cache from public, anon, authenticated, regulation_search;

create function public.read_regulation_answer(key text) returns text
language sql stable security definer set search_path='' as $$
  select selection from public.regulation_answer_cache where evidence_hash=key and created_at > now()-interval '24 hours';
$$;

create function public.reserve_regulation_answer(cap int) returns boolean
language plpgsql security definer set search_path='' as $$
declare today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if cap is null or cap < 1 or cap > 100 then return false; end if;
  insert into public.regulation_answer_usage(day,calls) values(today,1)
  on conflict(day) do update set calls=regulation_answer_usage.calls+1
  where regulation_answer_usage.calls<cap;
  return found;
end $$;

create function public.finish_regulation_answer(key text, selected text, prompt_tokens int, completion_tokens int) returns void
language plpgsql security definer set search_path='' as $$
begin
  if prompt_tokens between 0 and 20000 and completion_tokens between 0 and 6000 then
    update public.regulation_answer_usage set input_tokens=input_tokens+prompt_tokens, output_tokens=output_tokens+completion_tokens
    where day=(now() at time zone 'America/Los_Angeles')::date;
  end if;
  if selected is not null and key ~ '^[0-9a-f]{64}$' and octet_length(selected) between 1 and 8192 then
    delete from public.regulation_answer_cache where created_at < now()-interval '24 hours';
    insert into public.regulation_answer_cache(evidence_hash,selection) values(key,selected)
    on conflict(evidence_hash) do nothing;
  end if;
end $$;

revoke all on function public.read_regulation_answer(text), public.reserve_regulation_answer(int),
  public.finish_regulation_answer(text,text,int,int) from public, anon, authenticated;
grant execute on function public.read_regulation_answer(text), public.reserve_regulation_answer(int),
  public.finish_regulation_answer(text,text,int,int) to regulation_search;
