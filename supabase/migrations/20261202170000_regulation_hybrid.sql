-- The web service uses a server-only JWT for this role.
do $$ begin
  if not exists (select from pg_roles where rolname='regulation_search') then
    create role regulation_search nologin;
  end if;
end $$;
grant regulation_search to authenticator;
grant usage on schema public to regulation_search;
grant select on public.regulation_documents, public.regulation_document_versions,
  public.regulation_source_references, public.regulation_status_observations, public.regulation_download_receipts,
  public.regulation_chunks, public.regulation_embedding_queue, public.regulation_vector_publications to regulation_search;

create policy regulation_search_documents on public.regulation_documents for select to regulation_search using (true);
create policy regulation_search_versions on public.regulation_document_versions for select to regulation_search using (true);
create policy regulation_search_references on public.regulation_source_references for select to regulation_search using (true);
create policy regulation_search_observations on public.regulation_status_observations for select to regulation_search using (true);
create policy regulation_search_receipts on public.regulation_download_receipts for select to regulation_search using (true);
create policy regulation_search_chunks on public.regulation_chunks for select to regulation_search using (true);
create policy regulation_search_publications on public.regulation_vector_publications for select to regulation_search using (true);

create table public.regulation_search_rate (
  minute bigint primary key,
  requests int not null default 0
);
alter table public.regulation_search_rate enable row level security;
revoke all on public.regulation_search_rate from public, anon, authenticated, service_role;

create function public.admit_regulation_search()
returns boolean language plpgsql security definer set search_path = '' as $$
declare bucket bigint := floor(extract(epoch from statement_timestamp()) / 60);
begin
  delete from public.regulation_search_rate where minute < bucket - 60;
  insert into public.regulation_search_rate values (bucket,1)
  on conflict (minute) do update set requests=regulation_search_rate.requests+1
  where regulation_search_rate.requests < 30;
  return found;
end $$;

create function public.reserve_regulation_search_usage(tokens int, searches int, billed_tokens int, billed_reads int)
returns boolean language sql security definer set search_path = '' as $$
  select case when tokens between 0 and 507 and searches between 0 and 1 and billed_tokens between 0 and 1024
    and billed_reads between 0 and 100000 then public.reserve_regulation_vector_usage(
      date_trunc('month',now() at time zone 'UTC')::date,'multilingual-e5-large',tokens,0,searches,4000000,50000,25000,billed_tokens,billed_reads
    ) else false end;
$$;
revoke all on function public.admit_regulation_search(), public.reserve_regulation_search_usage(int,int,int,int)
  from public, anon, authenticated;
grant execute on function public.admit_regulation_search(), public.reserve_regulation_search_usage(int,int,int,int)
  to regulation_search, service_role;

create function public.search_regulation_chunks(
  terms text[], law_type text, law_number text, law_year integer, article_no text, hs_code text,
  category_filter text, year_filter integer, historical boolean, candidate_limit integer,
  index_name text, namespace_name text, related_docs uuid[] default null, linked_articles text[] default null
) returns table(chunk_id uuid, keyword_score real, exact_law boolean)
language sql stable security invoker set search_path = '' as $$
  with input as (
    select nullif(string_agg(plainto_tsquery('pg_catalog.simple',t)::text,' | ') filter (
      where numnode(plainto_tsquery('pg_catalog.simple',t))>0),'')::tsquery as q
    from unnest(terms[1:24]) as t
  ), published as materialized (
    select p.document_id,p.chunk_ids from public.regulation_vector_publications p
    where split_part(p.index_key,'@',1)=index_name and p.namespace=namespace_name
      and p.embedding_model='multilingual-e5-large'
  ), hits as (
    select c.id, coalesce(law_type is not null and lower(d.regulation_type)=law_type and d.regulation_year=law_year
       and regexp_replace(lower(d.regulation_number), '/' || law_year || '$','')=law_number,false) as matches_law,
      coalesce(ts_rank_cd(c.search_vector,i.q),0) + 0.5 * coalesce(ts_rank_cd(
        to_tsvector('pg_catalog.simple',d.title || ' ' || coalesce(d.subject,'')),i.q),0)
      + coalesce((law_type is not null and lower(d.regulation_type)=law_type and d.regulation_year=law_year
         and regexp_replace(lower(d.regulation_number), '/' || law_year || '$','')=law_number)::int,0) * 4
      + (article_no is not null and upper(coalesce(c.article,''))=article_no)::int * 2
      + (hs_code is not null and c.hs_codes @> array[hs_code])::int * 6 as score
    from public.regulation_chunks c
    join public.regulation_documents d on d.id=c.document_id
    join public.regulation_document_versions v on v.id=c.document_version_id
    left join published p on p.document_id=d.id
    cross join input i
    where (category_filter is null or d.category=category_filter)
      and (year_filter is null or d.regulation_year=year_filter)
      and (related_docs is null or d.id=any(related_docs))
      and (
        (historical and c.extraction_id=v.active_extraction_id and c.chunker_version=v.active_chunker_version)
        or (not historical and case when p.document_id is not null then c.id=any(p.chunk_ids)
          else exists (select from public.regulation_embedding_queue q where q.id=c.id) end)
      )
      and (
        c.search_vector @@ i.q or to_tsvector('pg_catalog.simple',d.title || ' ' || coalesce(d.subject,'')) @@ i.q
        or c.hs_codes @> array[hs_code]
        or (law_type is not null and lower(d.regulation_type)=law_type and d.regulation_year=law_year
            and regexp_replace(lower(d.regulation_number), '/' || law_year || '$','')=law_number
            and (article_no is null or upper(c.article)=article_no))
        or (law_type is null and article_no is not null and upper(c.article)=article_no)
        or (related_docs is not null and upper(c.article)=any(linked_articles))
      )
  )
  select id,coalesce(score,0)::real,matches_law from hits order by score desc nulls last,id
  limit least(greatest(candidate_limit,1),120);
$$;
revoke all on function public.search_regulation_chunks(text[],text,text,integer,text,text,text,integer,boolean,integer,text,text,uuid[],text[])
  from public, anon, authenticated;
grant execute on function public.search_regulation_chunks(text[],text,text,integer,text,text,text,integer,boolean,integer,text,text,uuid[],text[])
  to regulation_search, service_role;
