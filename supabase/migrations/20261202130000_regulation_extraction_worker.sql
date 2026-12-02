alter table public.regulation_extractions
  add column cleaned_text text;

alter table public.regulation_chunks
  add column cleaned_text text check (cleaned_text is null or btrim(cleaned_text) <> ''),
  add column embedding_text text check (embedding_text is null or (btrim(embedding_text) <> '' and token_count is not null and token_count between 1 and 507)),
  add column normalized_sha256 text check (normalized_sha256 is null or (
    cleaned_text is not null and normalized_sha256 = encode(sha256(convert_to(normalize(cleaned_text), 'UTF8')), 'hex')
  )),
  add column locator jsonb check (locator is null or jsonb_typeof(locator) = 'object');

alter table public.regulation_chunks drop column search_vector;
alter table public.regulation_chunks add column search_vector tsvector generated always as (
  to_tsvector('pg_catalog.simple'::regconfig, coalesce(section_heading, '') || ' ' || coalesce(cleaned_text, original_text))
) stored not null;
create index regulation_chunks_text on public.regulation_chunks using gin(search_vector);

alter table public.regulation_document_versions
  add column active_extraction_id uuid,
  add column active_chunker_version text,
  add column extraction_quality jsonb check (extraction_quality is null or jsonb_typeof(extraction_quality) = 'object'),
  add check ((active_extraction_id is null) = (active_chunker_version is null)),
  add foreign key (document_id, id, active_extraction_id)
    references public.regulation_extractions(document_id, document_version_id, id);

-- Keep existing extraction history intact and select only the active revision for embedding.
create view public.regulation_embedding_queue with (security_invoker = true) as
select c.*
from public.regulation_chunks c
join public.regulation_document_versions v on v.id = c.document_version_id
  and v.active_extraction_id = c.extraction_id and v.active_chunker_version = c.chunker_version
where v.extraction_status = 'succeeded' and c.embedding_text is not null
  and exists (
    select from public.regulation_download_receipts d
    where d.document_id = v.document_id and d.version_id = v.id and d.state = 'stored'
  );
revoke all on public.regulation_embedding_queue from public, anon, authenticated, service_role;
grant select on public.regulation_embedding_queue to service_role;
grant update (active_extraction_id, active_chunker_version, extraction_quality) on public.regulation_document_versions to service_role;

create function public.finish_regulation_extraction(
  version_id uuid, method text, parser text, chunker text, source_text text, clean_text text,
  quality_report jsonb, chunks jsonb, force_reprocess boolean default false
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  original public.regulation_document_versions%rowtype;
  extraction uuid;
  raw_hash text;
  chunk_count integer;
  written_count integer;
begin
  select * into strict original from public.regulation_document_versions where id = version_id for update;
  if original.active_extraction_id is not null and not force_reprocess then
    return original.active_extraction_id;
  end if;
  if not exists (
    select from public.regulation_download_receipts d
    where d.document_id = original.document_id and d.version_id = original.id and d.state = 'stored'
  ) then
    raise exception 'No confirmed regulatory original';
  end if;

  chunk_count := jsonb_array_length(chunks);
  raw_hash := encode(sha256(convert_to(source_text, 'UTF8')), 'hex');
  insert into public.regulation_extractions
    (document_id, document_version_id, extraction_method, parser_version, content_sha256, extracted_text, cleaned_text)
  values (original.document_id, original.id, method, parser, raw_hash, source_text, clean_text)
  on conflict (document_version_id, extraction_method, parser_version, content_sha256) do nothing
  returning id into extraction;
  if extraction is null then
    select id into strict extraction from public.regulation_extractions
    where document_version_id = original.id and extraction_method = method and parser_version = parser and content_sha256 = raw_hash;
  end if;

  insert into public.regulation_chunks (
    id, document_id, document_version_id, extraction_id, chunker_version, sequence_no, original_text, cleaned_text,
    embedding_text, normalized_sha256, token_count, chapter, article, annex, section_heading, paragraph,
    page_start, page_end, locator, content_sha256
  )
  select c.id, original.document_id, original.id, extraction, chunker, c.sequence_no, c.original_text,
    c.cleaned_text, c.embedding_text, c.normalized_sha256, c.token_count, c.chapter, c.article, c.annex,
    c.section_heading, c.paragraph, c.page_start, c.page_end, c.locator,
    encode(sha256(convert_to(c.original_text, 'UTF8')), 'hex')
  from jsonb_to_recordset(chunks) as c(
    id uuid, sequence_no int, original_text text, cleaned_text text, embedding_text text,
    normalized_sha256 text, token_count int, chapter text, article text, annex text, section_heading text,
    paragraph text, page_start int, page_end int, locator jsonb
  )
  on conflict (extraction_id, chunker_version, sequence_no) do nothing;

  select count(*) into written_count
  from public.regulation_chunks c
  where c.extraction_id = extraction and c.chunker_version = chunker;
  if chunk_count <> written_count or exists (
    select from jsonb_to_recordset(chunks) as incoming(id uuid, sequence_no int, original_text text, embedding_text text)
    left join public.regulation_chunks c on c.extraction_id = extraction and c.chunker_version = chunker
      and c.sequence_no = incoming.sequence_no and c.id = incoming.id
    where c.id is null or c.original_text is distinct from incoming.original_text
      or c.embedding_text is distinct from incoming.embedding_text
  ) then
    raise exception 'Regulation chunk revision conflicts with persisted records';
  end if;

  update public.regulation_document_versions
  set active_extraction_id = extraction, active_chunker_version = chunker, extraction_quality = quality_report,
    extraction_status = case when chunk_count > 0 then 'succeeded' else 'needs_review' end,
    processing_status = case when chunk_count = 0 or coalesce(jsonb_array_length(quality_report->'warnings'), 0) > 0
      then 'needs_review' else 'succeeded' end,
    indexing_status = case when active_extraction_id = extraction and active_chunker_version = chunker
      then indexing_status else 'pending' end
  where id = version_id;
  return extraction;
end;
$$;

revoke all on function public.finish_regulation_extraction(uuid, text, text, text, text, text, jsonb, jsonb, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.finish_regulation_extraction(uuid, text, text, text, text, text, jsonb, jsonb, boolean)
  to service_role;
