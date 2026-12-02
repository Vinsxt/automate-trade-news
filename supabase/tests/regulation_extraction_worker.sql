-- Run on a disposable Supabase database. Fixtures roll back.
begin;
set local role service_role;
do $$
declare
  doc uuid;
  source_ref uuid;
  version uuid;
  original_extraction uuid;
  row_id uuid := gen_random_uuid();
  alternate_id uuid := gen_random_uuid();
  locator_url text := 'https://peraturan.bpk.go.id/Details/test-' || gen_random_uuid()::text;
  raw text := E'Pasal 1\nBarang tidak dapat\ndiekspor.';
  cleaned text := 'Pasal 1 Barang tidak dapat diekspor.';
  chunks jsonb := jsonb_build_array(jsonb_build_object(
    'id', row_id, 'sequence_no', 0, 'original_text', raw,
    'cleaned_text', cleaned, 'embedding_text', 'passage: ' || cleaned, 'token_count', 20,
    'normalized_sha256', encode(sha256(convert_to(cleaned, 'UTF8')), 'hex'),
    'article', '1', 'page_start', 2, 'page_end', 3, 'locator', '{}'::jsonb
  ));
  quality jsonb := '{"chunks":1,"warnings":[]}';
begin
  insert into public.regulation_documents(identity_key,title,category)
  values ('test:' || gen_random_uuid()::text, 'Ketentuan Kepabeanan di Bidang Ekspor', 'legislation') returning id into doc;
  insert into public.regulation_source_references(document_id,source_id,official_url)
  values (doc,'bpk',locator_url) returning id into source_ref;
  insert into public.regulation_document_versions(document_id,source_reference_id,content_sha256,mime_type,byte_size)
  values (doc,source_ref,repeat('a',64),'application/pdf',100) returning id into version;
  insert into public.regulation_download_receipts(source_reference_id,document_id,source_url,version_id,stored_receipt,state)
  values (source_ref,doc,locator_url,version,'{"size":100}','stored');

  begin
    perform public.finish_regulation_extraction(version,'pdf_text','parser-1','chunker-1',raw,cleaned,quality,
      jsonb_set(chunks,'{0,token_count}','508'));
    raise exception 'Oversized embedding input was accepted';
  exception when check_violation then
    if exists (select from public.regulation_extractions where document_version_id = version) then
      raise exception 'Failed chunk left a partial extraction';
    end if;
  end;

  original_extraction := public.finish_regulation_extraction(version,'pdf_text','parser-1','chunker-1',raw,cleaned,quality,chunks);
  if original_extraction is distinct from public.finish_regulation_extraction(
    version,'pdf_text','parser-1','chunker-1',raw,cleaned,quality,chunks,true
  ) or (select count(*) from public.regulation_chunks where document_version_id = version) <> 1 then
    raise exception 'Repeat processing changed extraction or chunk identity';
  end if;
  if not exists (select from public.regulation_embedding_queue where id=row_id
    and article='1' and page_start=2 and page_end=3 and search_vector @@ plainto_tsquery('simple','tidak diekspor')) then
    raise exception 'Safe regulation chunk unavailable for lexical retrieval and embedding';
  end if;

  perform public.finish_regulation_extraction(version,'pdf_text','parser-1','chunker-2',raw,cleaned,quality,
    jsonb_set(chunks,'{0,id}',to_jsonb(alternate_id)),true);
  if exists (select from public.regulation_embedding_queue where id=row_id) or
     not exists (select from public.regulation_chunks where id=row_id) or
     not exists (select from public.regulation_embedding_queue where id=alternate_id) then
    raise exception 'Reprocessing did not retain history with one active revision';
  end if;

  perform public.finish_regulation_extraction(version,'pdf_text','parser-2','chunker-2','[PDF page 1]','',
    '{"chunks":0,"ocrPages":[1],"warnings":["pdf_pages_need_ocr"]}', '[]', true);
  if exists (select from public.regulation_embedding_queue where document_version_id=version) or
     (select extraction_status from public.regulation_document_versions where id=version) <> 'needs_review' then
    raise exception 'OCR-only original is eligible for embedding';
  end if;
end;
$$;
set local role authenticated;
do $$
begin
  if has_table_privilege(current_user, 'public.regulation_embedding_queue', 'SELECT') or
     has_function_privilege(current_user,
       'public.finish_regulation_extraction(uuid,text,text,text,text,text,jsonb,jsonb,boolean)', 'EXECUTE') then
    raise exception 'Client can access operator-only extraction';
  end if;
end;
$$;
rollback;
