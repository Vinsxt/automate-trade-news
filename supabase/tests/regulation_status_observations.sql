-- Run on a disposable Supabase database. Fixtures roll back.
begin;
set local role service_role;
do $$
declare
  doc uuid;
  reference uuid;
  detail text := 'https://peraturan.bpk.go.id/Details/test-' || gen_random_uuid()::text;
begin
  insert into public.regulation_documents(identity_key,title,category)
  values ('test:' || gen_random_uuid()::text, 'Ketentuan Kepabeanan di Bidang Ekspor', 'legislation') returning id into doc;
  insert into public.regulation_source_references(document_id,source_id,official_url)
  values (doc,'bpk',detail) returning id into reference;
  insert into public.regulation_status_observations (
    document_id, source_reference_id, observed_at, reported_status, normalized_status, verified_on,
    promulgated_on, published_on, raw_fields, relationships
  ) values (doc,reference,'2026-12-01 18:00:00Z','Berlaku','ACTIVE','2026-12-02',
    '2023-07-10','2023-07-19','{"tanggal pengundangan":"10 Juli 2023"}',
    '[{"identifier":"Permendag 12/2026","type":"amended_by","scope":"partial","locator":"Diubah dengan"}]');
  insert into public.regulation_status_observations (
    document_id, source_reference_id, observed_at, normalized_status, raw_fields, relationships
  ) values (doc,reference,'2026-12-03 03:00:00Z','UNKNOWN','{}','[]');
  if not exists (select from public.regulation_status_observations where document_id=doc and
    effective_on is null and promulgated_on='2023-07-10' and published_on='2023-07-19' and verified_on='2026-12-02') then
    raise exception 'Lost independent dates or verification history';
  end if;
  if (select count(*) from public.regulation_latest_status_observations where document_id=doc and verified_on is null) <> 1 then
    raise exception 'Latest unknown observation is not visible';
  end if;
  begin
    insert into public.regulation_status_observations (
      document_id, source_reference_id, observed_at, reported_status, normalized_status, verified_on, raw_fields, relationships
    ) values (doc,reference,'2026-12-04 18:00:00Z','Berlaku','ACTIVE','2026-12-04','{}','[]');
    raise exception 'Incorrect Jakarta verification date was accepted';
  exception when check_violation then null;
  end;
end;
$$;
set local role authenticated;
do $$
begin
  if has_table_privilege(current_user, 'public.regulation_status_observations', 'SELECT') or
     has_table_privilege(current_user, 'public.regulation_latest_status_observations', 'SELECT') then
    raise exception 'Client can read operator status observations';
  end if;
end;
$$;
rollback;
