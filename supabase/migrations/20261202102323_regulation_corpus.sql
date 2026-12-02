create table public.regulation_sources (
  id text primary key check (id ~ '^[a-z][a-z0-9_-]*$'),
  institution text not null check (btrim(institution) <> ''),
  base_url text not null unique check (base_url ~ '^https://'),
  source_type text not null check (source_type in ('legal_repository', 'issuing_authority', 'agency_guidance')),
  enabled boolean not null default false,
  last_successful_crawl_at timestamptz,
  last_attempted_crawl_at timestamptz,
  crawl_config jsonb not null default '{}' check (jsonb_typeof(crawl_config) = 'object'),
  health text not null default 'unknown' check (health in ('unknown', 'healthy', 'degraded', 'blocked'))
);

insert into public.regulation_sources (id, institution, base_url, source_type, enabled) values
  ('bpk', 'Badan Pemeriksa Keuangan Republik Indonesia', 'https://peraturan.bpk.go.id/', 'legal_repository', true),
  ('kemendag', 'Kementerian Perdagangan Republik Indonesia', 'https://jdih.kemendag.go.id/', 'issuing_authority', false),
  ('djbc', 'Direktorat Jenderal Bea dan Cukai', 'https://www.beacukai.go.id/', 'agency_guidance', false);

create table public.regulation_ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.regulation_sources(id),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null default 'running' check (status in ('running', 'succeeded', 'partial', 'failed')),
  documents_discovered integer not null default 0 check (documents_discovered >= 0),
  documents_downloaded integer not null default 0 check (documents_downloaded >= 0),
  documents_updated integer not null default 0 check (documents_updated >= 0),
  documents_skipped integer not null default 0 check (documents_skipped >= 0),
  documents_failed integer not null default 0 check (documents_failed >= 0),
  documents_indexed integer not null default 0 check (documents_indexed >= 0),
  error_summaries jsonb not null default '[]' check (jsonb_typeof(error_summaries) = 'array'),
  check ((status = 'running') = (completed_at is null)),
  check (completed_at is null or completed_at >= started_at)
);
create index regulation_runs_by_source on public.regulation_ingestion_runs(source_id, started_at desc);

create table public.regulation_documents (
  id uuid primary key default gen_random_uuid(),
  identity_key text not null unique check (btrim(identity_key) <> ''),
  title text not null check (btrim(title) <> ''),
  category text not null check (category in ('legislation', 'guidance', 'faq', 'procedure', 'article')),
  regulation_type text,
  regulation_number text,
  regulation_year integer check (regulation_year between 1 and 9999),
  issuing_authority text,
  jurisdiction text,
  subject text,
  official_url text check (official_url ~ '^https://'),
  official_pdf_url text check (official_pdf_url ~ '^https://'),
  enacted_on date,
  promulgated_on date,
  effective_on date,
  expires_on date,
  official_legal_status text,
  status_verified_on date,
  raw_metadata jsonb not null default '{}' check (jsonb_typeof(raw_metadata) = 'object'),
  first_discovered_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  unique (id, identity_key),
  check (expires_on is null or effective_on is null or expires_on >= effective_on)
);
create unique index regulation_legislation_identity on public.regulation_documents (
  lower(btrim(issuing_authority)), lower(btrim(regulation_type)), lower(btrim(regulation_number)), regulation_year
) where category = 'legislation';
create index regulation_documents_number on public.regulation_documents(lower(btrim(regulation_number)), regulation_year);
create index regulation_documents_status on public.regulation_documents(category, official_legal_status);
create index regulation_documents_text on public.regulation_documents
  using gin (to_tsvector('pg_catalog.simple'::regconfig, title || ' ' || coalesce(subject, '')));

create table public.regulation_source_references (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.regulation_documents(id),
  source_id text not null references public.regulation_sources(id),
  official_url text not null check (official_url ~ '^https://'),
  official_pdf_url text check (official_pdf_url ~ '^https://'),
  external_id text,
  raw_metadata jsonb not null default '{}' check (jsonb_typeof(raw_metadata) = 'object'),
  first_discovered_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  unique (source_id, official_url),
  unique (document_id, id)
);
create index regulation_references_external_id on public.regulation_source_references(source_id, external_id)
  where external_id is not null;

create table public.regulation_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.regulation_documents(id),
  source_reference_id uuid not null,
  content_sha256 text not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
  mime_type text not null check (mime_type in ('application/pdf', 'text/html')),
  storage_path text generated always as (
    'originals/' || document_id::text || '/' || content_sha256 ||
    case mime_type when 'application/pdf' then '.pdf' else '.html' end
  ) stored not null,
  byte_size integer not null check (byte_size between 1 and 50000000),
  downloaded_at timestamptz not null default now(),
  source_updated_at timestamptz,
  extraction_status text not null default 'pending' check (extraction_status in ('pending', 'succeeded', 'failed', 'needs_review')),
  processing_status text not null default 'pending' check (processing_status in ('pending', 'succeeded', 'failed', 'needs_review')),
  indexing_status text not null default 'pending' check (indexing_status in ('pending', 'indexed', 'failed')),
  unique (document_id, content_sha256),
  unique (document_id, id),
  foreign key (document_id, source_reference_id) references public.regulation_source_references(document_id, id)
);
create index regulation_versions_by_reference on public.regulation_document_versions(document_id, source_reference_id);
create index regulation_versions_by_download on public.regulation_document_versions(document_id, downloaded_at desc);

create table public.regulation_relationships (
  id uuid primary key default gen_random_uuid(),
  source_document_id uuid not null references public.regulation_documents(id),
  target_document_id uuid,
  target_identifier text not null check (btrim(target_identifier) <> ''),
  relationship_type text not null check (relationship_type in ('amends', 'revokes', 'replaces', 'implements', 'references')),
  affected_provisions text,
  effective_on date,
  evidence_url text not null check (evidence_url ~ '^https://'),
  evidence_locator text not null check (btrim(evidence_locator) <> ''),
  verification_status text not null default 'unverified' check (verification_status in ('unverified', 'verified', 'disputed')),
  verified_on date,
  check (source_document_id <> target_document_id),
  check (verification_status <> 'verified' or verified_on is not null),
  unique (source_document_id, relationship_type, target_identifier, evidence_url, evidence_locator),
  foreign key (target_document_id, target_identifier) references public.regulation_documents(id, identity_key)
);
create index regulation_relationships_by_target on public.regulation_relationships(target_document_id)
  where target_document_id is not null;
create index regulation_relationships_unresolved on public.regulation_relationships(target_identifier)
  where target_document_id is null;

alter table public.regulation_sources enable row level security;
alter table public.regulation_ingestion_runs enable row level security;
alter table public.regulation_documents enable row level security;
alter table public.regulation_source_references enable row level security;
alter table public.regulation_document_versions enable row level security;
alter table public.regulation_relationships enable row level security;

revoke all on public.regulation_sources, public.regulation_ingestion_runs, public.regulation_documents,
  public.regulation_source_references, public.regulation_document_versions, public.regulation_relationships
  from public, anon, authenticated, service_role;
grant select, update on public.regulation_sources to service_role;
grant select, insert, update on public.regulation_ingestion_runs, public.regulation_relationships to service_role;
grant select, insert on public.regulation_documents, public.regulation_source_references to service_role;
grant update (title, category, regulation_type, regulation_number, regulation_year, issuing_authority,
  jurisdiction, subject, official_url, official_pdf_url, enacted_on, promulgated_on, effective_on,
  expires_on, official_legal_status, status_verified_on, raw_metadata, last_checked_at)
  on public.regulation_documents to service_role;
grant update (official_pdf_url, external_id, raw_metadata, last_checked_at)
  on public.regulation_source_references to service_role;
grant select, insert on public.regulation_document_versions to service_role;
grant update (extraction_status, processing_status, indexing_status) on public.regulation_document_versions to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('regulations', 'regulations', false, 50000000, array['application/pdf', 'text/html', 'text/plain']);

create policy regulation_objects_operator_only on storage.objects as restrictive
  for all to anon, authenticated
  using (bucket_id <> 'regulations')
  with check (bucket_id <> 'regulations');
