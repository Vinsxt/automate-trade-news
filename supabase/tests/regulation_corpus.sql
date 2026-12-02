-- Run on a disposable Supabase database after applying the migrations.
begin;
set local role service_role;

do $$
declare
  document uuid;
  amendment uuid;
  reference uuid;
  version uuid;
begin
  insert into public.regulation_documents (identity_key, title, category, regulation_number, regulation_year)
  values ('test:permendag:23:2023', 'Kebijakan dan Pengaturan Ekspor', 'legislation', '23', 2023)
  returning id into document;

  insert into public.regulation_documents (identity_key, title, category)
  values ('test:permendag:23:2023', 'Kebijakan dan Pengaturan Ekspor', 'legislation')
  on conflict (identity_key) do nothing;
  if (select count(*) from public.regulation_documents where identity_key = 'test:permendag:23:2023') <> 1 then
    raise exception 'Expected one document for an identity';
  end if;

  insert into public.regulation_source_references (document_id, source_id, official_url)
  values (document, 'bpk', 'https://peraturan.bpk.go.id/Details/260195/permendag-no-23-tahun-2023')
  returning id into reference;
  insert into public.regulation_source_references (document_id, source_id, official_url)
  values (document, 'kemendag', 'https://jdih.kemendag.go.id/peraturan/peraturan-menteri-perdagangan-nomor-23-tahun-2023-tentang-kebijakan-dan-pengaturan-ekspor')
  on conflict (source_id, official_url) do nothing;

  if (select count(*) from public.regulation_source_references where document_id = document) <> 2 then
    raise exception 'Expected two sources for the same instrument';
  end if;

  insert into public.regulation_document_versions (document_id, source_reference_id, content_sha256, mime_type, byte_size)
  values (document, reference, repeat('a', 64), 'application/pdf', 100)
  returning id into version;
  insert into public.regulation_document_versions (document_id, source_reference_id, content_sha256, mime_type, byte_size)
  values (document, reference, repeat('a', 64), 'application/pdf', 100),
         (document, reference, repeat('b', 64), 'application/pdf', 101)
  on conflict (document_id, content_sha256) do nothing;
  if (select count(*) from public.regulation_document_versions where document_id = document) <> 2
    or (select storage_path from public.regulation_document_versions where id = version)
      is distinct from 'originals/' || document::text || '/' || repeat('a', 64) || '.pdf' then
    raise exception 'Expected two unique, separately stored originals';
  end if;

  update public.regulation_document_versions set extraction_status = 'needs_review' where id = version;
  begin
    update public.regulation_document_versions set content_sha256 = repeat('c', 64) where id = version;
    raise exception 'Expected immutable file contents';
  exception when insufficient_privilege then null;
  end;

  insert into public.regulation_documents (identity_key, title, category)
  values ('test:permendag:12:2026', 'Perubahan Kelima atas Permendag Nomor 23 Tahun 2023', 'legislation')
  returning id into amendment;
  insert into public.regulation_relationships
    (source_document_id, target_identifier, relationship_type, evidence_url, evidence_locator)
  values (amendment, 'test:permendag:23:2023', 'amends',
    'https://peraturan.bpk.go.id/Details/351304/permendag-no-12-tahun-2026', 'STATUS PERATURAN');
  update public.regulation_relationships set target_document_id = document
  where source_document_id = amendment and target_document_id is null;
  if not exists (
    select from public.regulation_relationships where source_document_id = amendment and target_document_id = document
  ) then
    raise exception 'Expected a resolved amendment link';
  end if;

  begin
    insert into public.regulation_document_versions (document_id, source_reference_id, content_sha256, mime_type, byte_size)
    values (amendment, reference, repeat('a', 64), 'application/pdf', 100);
    raise exception 'Expected cross-document source reference to fail';
  exception when foreign_key_violation then null;
  end;
end;
$$;

reset role;
do $$
begin
  if not exists (
    select from storage.buckets where id = 'regulations' and not public
      and allowed_mime_types @> array['application/pdf', 'text/html', 'text/plain']
  ) then
    raise exception 'Expected a private regulations bucket';
  end if;
end;
$$;

set local role anon;
do $$
begin
  begin
    insert into public.regulation_documents (identity_key, title, category) values ('test:anon', 'Anon', 'guidance');
    raise exception 'Expected anon write to fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role authenticated;
do $$
begin
  begin
    update public.regulation_sources set enabled = true;
    raise exception 'Expected authenticated write to fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
