create role public_ai_runtime nologin noinherit;
grant public_ai_runtime to authenticator;
grant usage on schema public to public_ai_runtime;

-- The web role can run admission and manage the BPS AI cache. It cannot read or mutate the regulatory corpus.
grant select, insert, update, delete on public.public_ai_counters to public_ai_runtime;
grant select, insert, delete on public.public_ai_leases to public_ai_runtime;
create policy public_ai_runtime_counters on public.public_ai_counters to public_ai_runtime using (true) with check (true);
create policy public_ai_runtime_leases on public.public_ai_leases to public_ai_runtime using (true) with check (true);
grant execute on function public.admit_public_ai(text,uuid,text,text,int,int,int,int,int,int),
  public.release_public_ai(uuid), public.reserve_public_ai_provider(jsonb,jsonb),
  public.record_public_ai_provider(timestamptz,jsonb,jsonb),
  public.reserve_bps_coffee_analysis(text,text,text,text,integer,boolean) to public_ai_runtime;

grant select (id,published_at) on public.bps_export_releases to public_ai_runtime;
create policy public_ai_runtime_published_releases on public.bps_export_releases
  for select to public_ai_runtime using (published_at is not null);
grant select (cache_key,response,generated_at,bps_coverage,bps_release_id,hs_code,analysis_type,prompt_version,period_end),
  insert (cache_key,hs_code,analysis_type,data_hash,prompt_version,model,bps_release_id,bps_coverage,period_start,period_end,response)
  on public.ai_analyses to public_ai_runtime;
create policy public_ai_runtime_read_bps_cache on public.ai_analyses for select to public_ai_runtime
  using (bps_release_id is not null and hs_code = '090111' and analysis_type = 'coffee_outlook');
create policy public_ai_runtime_write_bps_cache on public.ai_analyses for insert to public_ai_runtime
  with check (bps_release_id is not null and hs_code = '090111' and analysis_type = 'coffee_outlook');

-- Count existing operator attempts in the established shared quota without permitting the web role to update them.
grant select (id,bps_release_id,generation_version,status,evidence_hashes,started_at,quota_day),
  insert (bps_release_id,model,generation_version,evidence_hashes,quota_day), update (status)
  on public.trade_explanation_attempts to public_ai_runtime;
create policy public_ai_runtime_shared_attempt_count on public.trade_explanation_attempts for select to public_ai_runtime using (true);
create policy public_ai_runtime_insert_bps_attempt on public.trade_explanation_attempts for insert to public_ai_runtime
  with check (bps_release_id is not null);
create policy public_ai_runtime_update_bps_attempt on public.trade_explanation_attempts for update to public_ai_runtime
  using (bps_release_id is not null) with check (bps_release_id is not null);

-- The corpus reader cannot operate the legacy quota or read/write the private answer cache.
revoke execute on function public.admit_regulation_search(),
  public.reserve_regulation_search_usage(int,int,int,int),
  public.read_regulation_answer(text), public.reserve_regulation_answer(int),
  public.finish_regulation_answer(text,text,int,int) from regulation_search;
grant execute on function public.read_regulation_answer(text), public.reserve_regulation_answer(int),
  public.finish_regulation_answer(text,text,int,int) to service_role;

-- These policies are restrictive for the scoped corpus role. The loopback operator client is unaffected.
alter policy regulation_search_public_publications on public.regulation_vector_publications
  using (namespace = 'indonesia-export-regulations-prod');
alter policy regulation_search_public_references on public.regulation_source_references
  using (source_id <> 'ditjen_pp' and exists (
    select from public.regulation_vector_publications p where p.document_id = regulation_source_references.document_id
  ));
alter policy regulation_search_public_documents on public.regulation_documents
  using (exists (select from public.regulation_source_references r where r.document_id = regulation_documents.id));
alter policy regulation_search_public_versions on public.regulation_document_versions
  using (processing_status = 'succeeded' and extraction_status = 'succeeded' and active_extraction_id is not null
    and exists (select from public.regulation_source_references r where r.id = regulation_document_versions.source_reference_id)
    and exists (select from public.regulation_vector_publications p where p.document_id = regulation_document_versions.document_id));
alter policy regulation_search_public_chunks on public.regulation_chunks
  using (exists (select from public.regulation_document_versions v
      where v.id = regulation_chunks.document_version_id and v.active_extraction_id = regulation_chunks.extraction_id
        and v.active_chunker_version = regulation_chunks.chunker_version)
    and exists (select from public.regulation_vector_publications p
      where p.document_id = regulation_chunks.document_id and regulation_chunks.id = any(p.chunk_ids)));
alter policy regulation_search_public_observations on public.regulation_status_observations
  using (exists (select from public.regulation_source_references r where r.id = regulation_status_observations.source_reference_id)
    and exists (select from public.regulation_documents d where d.id = regulation_status_observations.document_id));
alter policy regulation_search_public_receipts on public.regulation_download_receipts
  using (state = 'stored'
    and exists (select from public.regulation_source_references r where r.id = regulation_download_receipts.source_reference_id)
    and exists (select from public.regulation_document_versions v where v.id = regulation_download_receipts.version_id));
