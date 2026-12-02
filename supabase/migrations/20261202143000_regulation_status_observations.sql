create table public.regulation_status_observations (
  document_id uuid not null,
  source_reference_id uuid not null,
  observed_at timestamptz not null,
  reported_status text,
  normalized_status text not null check (normalized_status in (
    'ACTIVE', 'REPEALED', 'EXPIRED', 'NOT_YET_EFFECTIVE', 'UNKNOWN'
  )),
  verified_on date,
  enacted_on date,
  promulgated_on date,
  effective_on date,
  expires_on date,
  published_on date,
  updated_on date,
  raw_fields jsonb not null check (jsonb_typeof(raw_fields) = 'object'),
  relationships jsonb not null check (jsonb_typeof(relationships) = 'array'),
  primary key (source_reference_id, observed_at),
  foreign key (document_id, source_reference_id) references public.regulation_source_references(document_id, id),
  check (verified_on is null or (reported_status is not null and verified_on = (observed_at at time zone 'Asia/Jakarta')::date)),
  check (normalized_status = 'UNKNOWN' or verified_on is not null)
);

create index regulation_status_observations_by_document on public.regulation_status_observations(document_id, observed_at desc);
alter table public.regulation_status_observations enable row level security;
revoke all on public.regulation_status_observations from public, anon, authenticated, service_role;
grant select, insert on public.regulation_status_observations to service_role;

create view public.regulation_latest_status_observations with (security_invoker = true) as
select distinct on (source_reference_id) *
from public.regulation_status_observations
order by source_reference_id, observed_at desc;

revoke all on public.regulation_latest_status_observations from public, anon, authenticated, service_role;
grant select on public.regulation_latest_status_observations to service_role;
