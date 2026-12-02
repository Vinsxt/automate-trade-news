create table public.regulation_extractions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  document_version_id uuid not null,
  extraction_method text not null check (btrim(extraction_method) <> ''),
  parser_version text not null check (btrim(parser_version) <> ''),
  extracted_at timestamptz not null default now(),
  content_sha256 text not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
  extracted_text text,
  storage_path text generated always as (
    case when extracted_text is null then
      'extracted/' || document_version_id::text || '/' || content_sha256 || '.txt'
    end
  ) stored,
  check (extracted_text is null or (
    btrim(extracted_text) <> '' and content_sha256 = encode(sha256(convert_to(extracted_text, 'UTF8')), 'hex')
  )),
  unique (document_version_id, extraction_method, parser_version, content_sha256),
  unique (document_id, document_version_id, id),
  foreign key (document_id, document_version_id) references public.regulation_document_versions(document_id, id)
);

create table public.regulation_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  document_version_id uuid not null,
  extraction_id uuid not null,
  chunker_version text not null check (btrim(chunker_version) <> ''),
  sequence_no integer not null check (sequence_no >= 0),
  original_text text not null check (btrim(original_text) <> ''),
  chapter text,
  article text,
  paragraph text,
  page_start integer check (page_start > 0),
  page_end integer check (page_end is null or (page_start is not null and page_end >= page_start)),
  annex text,
  section_heading text,
  token_count integer check (token_count > 0),
  content_sha256 text not null check (content_sha256 = encode(sha256(convert_to(original_text, 'UTF8')), 'hex')),
  search_vector tsvector generated always as (
    to_tsvector('pg_catalog.simple'::regconfig, coalesce(section_heading, '') || ' ' || original_text)
  ) stored not null,
  keywords text[] not null default '{}' check (array_position(keywords, null) is null),
  hs_codes text[] not null default '{}' check (
    array_position(hs_codes, null) is null and (
      cardinality(hs_codes) = 0 or array_to_string(hs_codes, ',') ~ '^([0-9]{2}){1,5}(,([0-9]{2}){1,5})*$'
    )
  ),
  hs_verified_on date check (cardinality(hs_codes) = 0 or hs_verified_on is not null),
  hs_edition text,
  valid_from date,
  valid_through date check (valid_from is null or valid_through >= valid_from),
  legal_validity text check (legal_validity in ('applicable', 'superseded', 'revoked', 'uncertain')),
  validity_verified_on date,
  unique (extraction_id, chunker_version, sequence_no),
  foreign key (document_id, document_version_id, extraction_id)
    references public.regulation_extractions(document_id, document_version_id, id)
);
create index regulation_chunks_by_version on public.regulation_chunks(document_id, document_version_id, extraction_id);
create index regulation_chunks_by_article on public.regulation_chunks(document_id, article, paragraph);
create index regulation_chunks_text on public.regulation_chunks using gin(search_vector);
create index regulation_chunks_keywords on public.regulation_chunks using gin(keywords);
create index regulation_chunks_hs_codes on public.regulation_chunks using gin(hs_codes);

create table public.regulation_chunk_embeddings (
  chunk_id uuid not null references public.regulation_chunks(id),
  index_key text not null check (btrim(index_key) <> ''),
  namespace text not null,
  embedding_model text not null check (btrim(embedding_model) <> ''),
  vector_id text not null check (btrim(vector_id) <> ''),
  status text not null default 'pending' check (status in ('pending', 'indexed', 'failed')),
  indexed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (status <> 'indexed' or indexed_at is not null),
  primary key (chunk_id, index_key, namespace, embedding_model),
  unique (index_key, namespace, vector_id)
);
create index regulation_embeddings_by_status on public.regulation_chunk_embeddings(index_key, namespace, status);

create table public.regulation_processing_failures (
  id uuid primary key default gen_random_uuid(),
  failure_key text not null unique check (btrim(failure_key) <> ''),
  run_id uuid references public.regulation_ingestion_runs(id),
  document_id uuid references public.regulation_documents(id),
  document_version_id uuid,
  stage text not null check (stage in ('discovery', 'download', 'storage', 'extraction', 'chunking', 'indexing', 'review')),
  error_code text not null check (btrim(error_code) <> ''),
  summary text not null check (length(btrim(summary)) between 1 and 1000),
  recorded_at timestamptz not null default now(),
  retry_after timestamptz,
  needs_manual_review boolean not null default false,
  resolved_at timestamptz,
  check (document_version_id is null or document_id is not null),
  check (resolved_at is null or resolved_at >= recorded_at),
  foreign key (document_id, document_version_id) references public.regulation_document_versions(document_id, id)
);
create index regulation_failures_by_run on public.regulation_processing_failures(run_id) where run_id is not null;
create index regulation_failures_by_version on public.regulation_processing_failures(document_id, document_version_id);
create index regulation_failures_open on public.regulation_processing_failures(stage, retry_after) where resolved_at is null;

alter table public.regulation_extractions enable row level security;
alter table public.regulation_chunks enable row level security;
alter table public.regulation_chunk_embeddings enable row level security;
alter table public.regulation_processing_failures enable row level security;

revoke all on public.regulation_extractions, public.regulation_chunks, public.regulation_chunk_embeddings,
  public.regulation_processing_failures from public, anon, authenticated, service_role;
grant select, insert on public.regulation_extractions, public.regulation_chunks, public.regulation_chunk_embeddings,
  public.regulation_processing_failures to service_role;
grant update (keywords, hs_codes, hs_verified_on, hs_edition, valid_from, valid_through, legal_validity, validity_verified_on)
  on public.regulation_chunks to service_role;
grant update (status, indexed_at, updated_at) on public.regulation_chunk_embeddings to service_role;
grant update (retry_after, needs_manual_review, resolved_at) on public.regulation_processing_failures to service_role;
