-- Source review applies to one extraction. Re-extraction requires a fresh review.
alter table public.regulation_source_references
  add column production_reviewed_extraction_id uuid references public.regulation_extractions(id);
grant update (production_reviewed_extraction_id) on public.regulation_source_references to service_role;

alter policy regulation_search_public_references on public.regulation_source_references
  using ((source_id <> 'ditjen_pp' or production_reviewed_extraction_id is not null) and exists (
    select from public.regulation_vector_publications p where p.document_id = regulation_source_references.document_id
  ));

alter policy regulation_search_public_versions on public.regulation_document_versions
  using (processing_status = 'succeeded' and extraction_status = 'succeeded' and active_extraction_id is not null
    and exists (
      select from public.regulation_source_references r
      where r.id = regulation_document_versions.source_reference_id
        and (r.source_id <> 'ditjen_pp' or (
          r.production_reviewed_extraction_id = regulation_document_versions.active_extraction_id
          and regulation_document_versions.mime_type = 'application/pdf'
          and exists (select from public.regulation_documents d where d.id = r.document_id and d.category = 'legislation')
        ))
    )
    and exists (select from public.regulation_vector_publications p where p.document_id = regulation_document_versions.document_id));

-- Enforce the extraction review even when an operator calls the publication RPC directly.
create function public.require_reviewed_ditjen_publication()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.namespace = 'indonesia-export-regulations-prod' and exists (
    select
    from public.regulation_chunks c
    join public.regulation_document_versions v on v.id = c.document_version_id
    join public.regulation_source_references r on r.id = v.source_reference_id
    join public.regulation_documents d on d.id = v.document_id
    where c.id = any(new.chunk_ids) and r.source_id = 'ditjen_pp'
      and (d.category is distinct from 'legislation'
        or v.mime_type is distinct from 'application/pdf'
        or v.processing_status is distinct from 'succeeded'
        or v.extraction_status is distinct from 'succeeded'
        or v.active_extraction_id is null
        or c.extraction_id is distinct from v.active_extraction_id
        or c.extraction_id is distinct from r.production_reviewed_extraction_id
        or (v.extraction_quality #>> '{recovery,omittedAnnex,from}' is not null
          and (c.page_start is null or c.page_end is null or (
            c.page_end >= (v.extraction_quality #>> '{recovery,omittedAnnex,from}')::integer
            and c.page_start <= (v.extraction_quality #>> '{recovery,omittedAnnex,through}')::integer
            and not coalesce(c.page_start = c.page_end and c.annex is not null
              and jsonb_typeof(c.locator->'productEvidence') = 'object', false)
          )))
      )
  ) then
    raise exception 'production_requires_reviewed_ditjen_legislation';
  end if;
  return new;
end;
$$;
revoke execute on function public.require_reviewed_ditjen_publication() from public, anon, authenticated;
create trigger require_reviewed_ditjen_publication
before insert or update on public.regulation_vector_publications
for each row execute function public.require_reviewed_ditjen_publication();
