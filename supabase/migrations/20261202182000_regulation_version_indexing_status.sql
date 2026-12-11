create or replace function public.publish_regulation_vectors(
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
  -- Version status records successful publication of its active extraction.
  update public.regulation_document_versions v
  set indexing_status='indexed'
  where v.document_id=doc and v.indexing_status <> 'indexed'
    and exists (
      select from public.regulation_embedding_queue c
      where c.document_version_id=v.id and c.id=any(ready_ids)
    );
  return true;
end;
$$;
