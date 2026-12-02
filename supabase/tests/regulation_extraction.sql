-- Run on a disposable Supabase database after applying the migrations.
begin;
set local role service_role;

do $$
declare
  document uuid;
  reference uuid;
  original_version uuid;
  revised_version uuid;
  extraction uuid;
  chunk uuid;
  passage text := 'Eksportir wajib mengisi Pemberitahuan Pabean Ekspor dengan lengkap dan benar';
  digest text := encode(sha256(convert_to(passage, 'UTF8')), 'hex');
begin
  insert into public.regulation_documents (identity_key, title, category)
  values ('test:pmk:155:2022', 'Ketentuan Kepabeanan di Bidang Ekspor', 'legislation')
  returning id into document;

  insert into public.regulation_source_references (document_id, source_id, official_url)
  values (document, 'bpk', 'https://peraturan.bpk.go.id/Details/230762/pmk-no-155pmk042022')
  returning id into reference;

  insert into public.regulation_document_versions (document_id, source_reference_id, content_sha256, mime_type, byte_size)
  values (document, reference, repeat('a', 64), 'application/pdf', 100)
  returning id into original_version;

  insert into public.regulation_document_versions (document_id, source_reference_id, content_sha256, mime_type, byte_size)
  values (document, reference, repeat('b', 64), 'application/pdf', 101)
  returning id into revised_version;

  insert into public.regulation_extractions
    (document_id, document_version_id, extraction_method, parser_version, content_sha256, extracted_text)
  values (document, original_version, 'pdf-text', 'test-1', digest, passage)
  returning id into extraction;

  insert into public.regulation_chunks
    (document_id, document_version_id, extraction_id, chunker_version, sequence_no,
     original_text, content_sha256, page_start, article, keywords)
  values (document, original_version, extraction, 'test-1', 0, passage, digest, 5, '3', array['peb'])
  returning id into chunk;

  insert into public.regulation_chunks
    (document_id, document_version_id, extraction_id, chunker_version, sequence_no, original_text, content_sha256)
  values (document, original_version, extraction, 'test-1', 0, passage, digest)
  on conflict (extraction_id, chunker_version, sequence_no) do nothing;

  if (select count(*) from public.regulation_chunks where extraction_id = extraction) <> 1 or not exists (
    select from public.regulation_chunks
    where id = chunk and document_version_id = original_version and article = '3' and page_start = 5
      and search_vector @@ plainto_tsquery('pg_catalog.simple', 'pemberitahuan ekspor')
      and keywords @> array['peb']
      and legal_validity is null
  ) then
    raise exception 'Expected one searchable passage with original version and citation';
  end if;

  begin
    insert into public.regulation_chunks
      (document_id, document_version_id, extraction_id, chunker_version, sequence_no, original_text, content_sha256)
    values (document, revised_version, extraction, 'test-1', 1, passage, digest);
    raise exception 'Expected cross-version extraction to fail';
  exception when foreign_key_violation then null;
  end;

  begin
    update public.regulation_chunks set original_text = 'Edited' where id = chunk;
    raise exception 'Expected immutable chunk text';
  exception when insufficient_privilege then null;
  end;

  insert into public.regulation_chunk_embeddings (chunk_id, index_key, namespace, embedding_model, vector_id)
  values (chunk, 'regulations', 'test', 'multilingual-e5-large', chunk::text);

  insert into public.regulation_processing_failures
    (failure_key, document_id, document_version_id, stage, error_code, summary, needs_manual_review)
  values ('test:failure', document, original_version, 'review', 'page_unreadable', 'Verify the scanned annex', true);
end;
$$;

reset role;
do $$
begin
  if not exists (select from pg_catalog.pg_ts_config where cfgname = 'simple') then
    raise exception 'Required text search configuration missing';
  end if;
end;
$$;

set local role authenticated;
do $$
begin
  begin
    delete from public.regulation_chunks;
    raise exception 'Expected authenticated chunk write to fail';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
