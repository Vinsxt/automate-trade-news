-- Run on a disposable Supabase database. Fixtures roll back.
begin;
set local role service_role;
do $$
declare
  doc uuid;
  first_ref uuid;
  second_ref uuid;
  version uuid;
  doc_url text := 'https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022#test-' || gen_random_uuid()::text;
  pdf_url text := 'https://peraturan.bpk.go.id/Download/247836/155_PMK.04_2022.pdf';
  receipt jsonb := '{"sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","size":100}';
begin
  insert into public.regulation_documents(identity_key,title,category)
  values ('test:' || gen_random_uuid()::text, 'Ketentuan Kepabeanan di Bidang Ekspor', 'legislation') returning id into doc;
  insert into public.regulation_source_references(document_id,source_id,official_url)
  values (doc,'bpk',doc_url), (doc,'kemendag',doc_url)
  on conflict do nothing;
  select id into first_ref from public.regulation_source_references where source_id='bpk' and official_url=doc_url;
  select id into second_ref from public.regulation_source_references where source_id='kemendag' and official_url=doc_url;
  insert into public.regulation_document_versions(document_id,source_reference_id,content_sha256,mime_type,byte_size)
  values (doc,first_ref,repeat('a',64),'application/pdf',100) returning id into version;
  insert into public.regulation_download_receipts(source_reference_id,document_id,source_url,pending_receipt)
  values (first_ref,doc,pdf_url,receipt);
  if exists (select from public.regulation_extraction_queue where id=version) then
    raise exception 'Pending receipt exposed to extractor';
  end if;
  update public.regulation_download_receipts
  set version_id=version,stored_receipt=receipt,pending_receipt=null,state='stored'
  where source_reference_id=first_ref and source_url=pdf_url;
  insert into public.regulation_download_receipts(source_reference_id,document_id,source_url,version_id,stored_receipt,state)
  values (second_ref,doc,pdf_url,version,receipt,'stored');
  if (select count(*) from public.regulation_extraction_queue where id=version) <> 1 then
    raise exception 'Duplicate or missing extraction job';
  end if;
  update public.regulation_download_receipts set state='failed',last_error='stored_object_missing' where version_id=version;
  if exists (select from public.regulation_extraction_queue where id=version) then
    raise exception 'Missing object exposed to extractor';
  end if;
end;
$$;
set local role authenticated;
do $$
begin
  if has_table_privilege(current_user, 'public.regulation_download_receipts', 'SELECT') or
     has_table_privilege(current_user, 'public.regulation_extraction_queue', 'SELECT') then
    raise exception 'Client can access regulatory download state';
  end if;
end;
$$;
rollback;
