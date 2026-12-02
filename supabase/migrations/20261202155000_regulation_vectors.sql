alter table public.regulation_chunk_embeddings
  drop constraint regulation_chunk_embeddings_status_check,
  drop constraint regulation_chunk_embeddings_pkey,
  add column indexing_version text not null default 'legacy',
  add column input_hash text,
  add column metadata_hash text,
  add column revision_key text,
  add column last_error text,
  add primary key (chunk_id, index_key, namespace, embedding_model, indexing_version),
  add check (status in ('pending','embedding','indexing','indexed','failed','inactive'));
grant update (input_hash, metadata_hash, revision_key, last_error) on public.regulation_chunk_embeddings to service_role;

create table public.regulation_vector_cache (
  input_hash text primary key check (input_hash ~ '^[0-9a-f]{64}$'),
  embedding_model text not null,
  embedding_config text not null,
  vector_values real[] not null check (cardinality(vector_values) = 1024 and array_position(vector_values, null) is null)
);

create table public.regulation_vector_publications (
  document_id uuid not null references public.regulation_documents(id),
  index_key text not null,
  namespace text not null,
  embedding_model text not null,
  indexing_version text not null,
  chunk_ids uuid[] not null check (cardinality(chunk_ids) > 0),
  revisions text[] not null check (cardinality(revisions) > 0),
  published_at timestamptz not null default now(),
  primary key (document_id,index_key,namespace,embedding_model)
);

create table public.regulation_vector_usage (
  month date not null,
  model text not null,
  estimated_tokens bigint not null default 0,
  actual_tokens bigint not null default 0,
  embedding_requests bigint not null default 0,
  upsert_requests bigint not null default 0,
  upsert_vectors bigint not null default 0,
  search_requests bigint not null default 0,
  read_units bigint not null default 0,
  primary key (month,model)
);

alter table public.regulation_vector_cache enable row level security;
alter table public.regulation_vector_publications enable row level security;
alter table public.regulation_vector_usage enable row level security;
revoke all on public.regulation_vector_cache, public.regulation_vector_publications, public.regulation_vector_usage
  from public, anon, authenticated, service_role;
grant select, insert on public.regulation_vector_cache to service_role;
grant select, insert, update on public.regulation_vector_publications, public.regulation_vector_usage to service_role;

create function public.reserve_regulation_vector_usage(
  billing_month date, model_key text, tokens integer, vectors integer, searches integer,
  token_cap integer, vector_cap integer, search_cap integer,
  billed_tokens integer default 0, billed_reads integer default 0
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if least(tokens,vectors,searches,billed_tokens,billed_reads) < 0 then raise exception 'Negative usage'; end if;
  insert into public.regulation_vector_usage(month,model) values (billing_month,model_key) on conflict do nothing;
  update public.regulation_vector_usage
  set estimated_tokens=estimated_tokens+tokens, actual_tokens=actual_tokens+billed_tokens,
      embedding_requests=embedding_requests+(tokens>0)::integer, upsert_requests=upsert_requests+(vectors>0)::integer,
      upsert_vectors=upsert_vectors+vectors, search_requests=search_requests+searches, read_units=read_units+billed_reads
  where month=billing_month and model=model_key
    and (tokens=0 or greatest(estimated_tokens,actual_tokens)+tokens <= token_cap)
    and (vectors=0 or upsert_vectors+vectors <= vector_cap)
    and (searches=0 or search_requests+searches <= search_cap);
  return found;
end;
$$;

create function public.publish_regulation_vectors(
  doc uuid, destination text, space text, model_key text, config_key text, expected uuid[]
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  ready_ids uuid[];
  ready_revisions text[];
  candidate_count integer;
begin
  perform 1 from public.regulation_documents where id=doc for update;
  perform 1 from public.regulation_document_versions where document_id=doc order by id for update;
  perform 1 from public.regulation_download_receipts where document_id=doc for share;
  if exists (
    select from public.regulation_download_receipts r
    left join public.regulation_document_versions v on v.id=r.version_id
    where r.document_id=doc and (
      (r.state='stored' and v.extraction_status <> 'succeeded') or r.state='pending'
    )
  ) then return false; end if;
  select count(*) into candidate_count from public.regulation_embedding_queue where document_id=doc;
  select array_agg(c.id order by c.id),array_agg(distinct e.revision_key order by e.revision_key)
    into ready_ids,ready_revisions
  from public.regulation_embedding_queue c
  join public.regulation_chunk_embeddings e on e.chunk_id=c.id
  where c.document_id=doc and e.index_key=destination and e.namespace=space and e.embedding_model=model_key
    and e.indexing_version=config_key and e.status='indexed' and e.revision_key is not null
    and e.revision_key = c.document_version_id::text || ':' || c.extraction_id::text || ':' || c.chunker_version || ':' || config_key;
  if ready_ids is null or candidate_count <> cardinality(ready_ids) or ready_ids is distinct from expected then
    return false;
  end if;
  insert into public.regulation_vector_publications(document_id,index_key,namespace,embedding_model,indexing_version,chunk_ids,revisions)
  values(doc,destination,space,model_key,config_key,ready_ids,ready_revisions)
  on conflict(document_id,index_key,namespace,embedding_model) do update
  set indexing_version=excluded.indexing_version,chunk_ids=excluded.chunk_ids,revisions=excluded.revisions,published_at=now()
  where regulation_vector_publications.chunk_ids is distinct from excluded.chunk_ids or
    regulation_vector_publications.indexing_version is distinct from excluded.indexing_version;
  update public.regulation_chunk_embeddings e set status='inactive',updated_at=now()
  from public.regulation_chunks c
  where c.id=e.chunk_id and c.document_id=doc and e.index_key=destination and e.namespace=space and e.embedding_model=model_key
    and e.status='indexed' and (e.indexing_version <> config_key or not (e.chunk_id=any(ready_ids)));
  return true;
end;
$$;
revoke all on function public.publish_regulation_vectors(uuid,text,text,text,text,uuid[]) from public, anon, authenticated;
revoke all on function public.reserve_regulation_vector_usage(date,text,integer,integer,integer,integer,integer,integer,integer,integer)
  from public, anon, authenticated;
grant execute on function public.publish_regulation_vectors(uuid,text,text,text,text,uuid[]) to service_role;
grant execute on function public.reserve_regulation_vector_usage(date,text,integer,integer,integer,integer,integer,integer,integer,integer) to service_role;

create function public.save_regulation_vector_checkpoints(entries jsonb)
returns setof public.regulation_chunk_embeddings
language sql security invoker set search_path = '' as $$
  insert into public.regulation_chunk_embeddings as existing
    (chunk_id,index_key,namespace,embedding_model,indexing_version,vector_id,input_hash,metadata_hash,revision_key,status,indexed_at,updated_at,last_error)
  select chunk_id,index_key,namespace,embedding_model,indexing_version,vector_id,input_hash,metadata_hash,revision_key,status,indexed_at,updated_at,last_error
  from jsonb_populate_recordset(null::public.regulation_chunk_embeddings, entries)
  on conflict (chunk_id,index_key,namespace,embedding_model,indexing_version) do update
  set input_hash=excluded.input_hash, metadata_hash=excluded.metadata_hash, revision_key=excluded.revision_key,
      status=excluded.status,indexed_at=excluded.indexed_at,updated_at=excluded.updated_at,last_error=excluded.last_error
  where existing.vector_id=excluded.vector_id
  returning *;
$$;
revoke all on function public.save_regulation_vector_checkpoints(jsonb) from public, anon, authenticated;
grant execute on function public.save_regulation_vector_checkpoints(jsonb) to service_role;
