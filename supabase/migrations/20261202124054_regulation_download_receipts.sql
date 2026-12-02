create table public.regulation_download_receipts (
  source_reference_id uuid not null,
  document_id uuid not null,
  source_url text not null check (source_url ~ '^https://'),
  version_id uuid,
  confirmed_run_id uuid references public.regulation_ingestion_runs(id),
  state text not null default 'pending' check (state in ('pending', 'stored', 'failed')),
  stored_receipt jsonb check (stored_receipt is null or jsonb_typeof(stored_receipt) = 'object'),
  pending_receipt jsonb check (pending_receipt is null or jsonb_typeof(pending_receipt) = 'object'),
  last_error text,
  checked_at timestamptz not null default now(),
  primary key (source_reference_id, source_url),
  foreign key (document_id, source_reference_id) references public.regulation_source_references(document_id, id),
  foreign key (document_id, version_id) references public.regulation_document_versions(document_id, id),
  check ((version_id is null) = (stored_receipt is null)),
  check (state <> 'stored' or (version_id is not null and pending_receipt is null and last_error is null))
);
create index regulation_download_receipts_by_reference on public.regulation_download_receipts(document_id, source_reference_id);
create index regulation_download_receipts_by_version on public.regulation_download_receipts(document_id, version_id);
create index regulation_download_receipts_by_run on public.regulation_download_receipts(confirmed_run_id) where confirmed_run_id is not null;
create index regulation_download_receipts_incomplete on public.regulation_download_receipts(state, checked_at) where state <> 'stored';

alter table public.regulation_download_receipts enable row level security;
revoke all on public.regulation_download_receipts from public, anon, authenticated, service_role;
grant select, insert on public.regulation_download_receipts to service_role;
grant update (version_id, confirmed_run_id, state, stored_receipt, pending_receipt, last_error, checked_at)
  on public.regulation_download_receipts to service_role;

create view public.regulation_extraction_queue with (security_invoker = true) as
select v.*
from public.regulation_document_versions v
where v.extraction_status = 'pending'
  and exists (
    select from public.regulation_download_receipts d
    where d.document_id = v.document_id and d.version_id = v.id and d.state = 'stored'
  );
revoke all on public.regulation_extraction_queue from public, anon, authenticated, service_role;
grant select on public.regulation_extraction_queue to service_role;
