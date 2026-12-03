-- Ditjen PP shares the operator database while the HTTP search role reads the
-- public corpus. The keyword fallback also sees rows without vector publications.
create policy regulation_search_public_references
  on public.regulation_source_references as restrictive for select to regulation_search
  using (source_id <> 'ditjen_pp');

create policy regulation_search_public_documents
  on public.regulation_documents as restrictive for select to regulation_search
  using (exists (
    select from public.regulation_source_references r where r.document_id = regulation_documents.id
  ));

create policy regulation_search_public_versions
  on public.regulation_document_versions as restrictive for select to regulation_search
  using (exists (
    select from public.regulation_source_references r where r.id = regulation_document_versions.source_reference_id
  ));

create policy regulation_search_public_chunks
  on public.regulation_chunks as restrictive for select to regulation_search
  using (exists (
    select from public.regulation_document_versions v where v.id = regulation_chunks.document_version_id
  ));

create policy regulation_search_public_observations
  on public.regulation_status_observations as restrictive for select to regulation_search
  using (exists (
    select from public.regulation_source_references r where r.id = regulation_status_observations.source_reference_id
  ));

create policy regulation_search_public_receipts
  on public.regulation_download_receipts as restrictive for select to regulation_search
  using (exists (
    select from public.regulation_source_references r where r.id = regulation_download_receipts.source_reference_id
  ) and exists (
    select from public.regulation_document_versions v where v.id = regulation_download_receipts.version_id
  ));

create policy regulation_search_public_publications
  on public.regulation_vector_publications as restrictive for select to regulation_search
  using (namespace <> 'indonesia-export-regulations-dev' and exists (
    select from public.regulation_documents d where d.id = regulation_vector_publications.document_id
  ));

-- Ordinary operator indexing shares the queue. Keep Ditjen PP versions that
-- failed the stricter registry extraction checks out of automatic indexing.
create or replace view public.regulation_embedding_queue with (security_invoker = true) as
select c.*
from public.regulation_chunks c
join public.regulation_document_versions v on v.id = c.document_version_id
  and v.active_extraction_id = c.extraction_id and v.active_chunker_version = c.chunker_version
where v.extraction_status = 'succeeded' and c.embedding_text is not null
  and (v.processing_status = 'succeeded' or not exists (
    select from public.regulation_source_references r where r.id = v.source_reference_id and r.source_id = 'ditjen_pp'
  ))
  and exists (
    select from public.regulation_download_receipts d
    where d.document_id = v.document_id and d.version_id = v.id and d.state = 'stored'
  );
