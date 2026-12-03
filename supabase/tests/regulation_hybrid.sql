begin;
do $$
declare
  doc uuid;
  ref uuid;
  ver uuid;
  chunk uuid := gen_random_uuid();
  base text := 'https://peraturan.bpk.go.id/Details/test-hybrid-' || gen_random_uuid();
  clause text := 'Persetujuan Ekspor dan dokumen pelengkap untuk kopi.';
begin
  insert into public.regulation_documents(identity_key,title,category,regulation_type,regulation_number,regulation_year,subject)
  values ('hybrid:' || gen_random_uuid(),'Ketentuan Ekspor','legislation','Permendag','323',2023,'kepabeanan')
  returning id into doc;
  insert into public.regulation_source_references(document_id,source_id,official_url)
  values (doc,'bpk',base) returning id into ref;
  insert into public.regulation_document_versions(document_id,source_reference_id,content_sha256,mime_type,byte_size)
  values (doc,ref,repeat('a',64),'application/pdf',100) returning id into ver;
  insert into public.regulation_download_receipts(source_reference_id,document_id,source_url,version_id,stored_receipt,state)
  values (ref,doc,base,ver,'{}','stored');
  perform public.finish_regulation_extraction(ver,'pdf','parser','chunker',clause,clause,'{}',
    jsonb_build_array(jsonb_build_object('id',chunk,'sequence_no',0,'original_text',clause,'cleaned_text',clause,
      'embedding_text','passage: ' || clause,'token_count',12,'article','5')));
  update public.regulation_chunks set hs_codes=array['090111'],hs_edition='2022',hs_verified_on='2026-12-01' where id=chunk;
  set local role regulation_search;
  if not exists (select from public.search_regulation_chunks(array['kopi'],null,null,null,null,null,null,null,false,10,'export','test')
      where chunk_id=chunk and keyword_score>0) then raise exception 'FTS missing'; end if;
  if not exists (select from public.search_regulation_chunks(array['kepabeanan'],null,null,null,null,null,null,null,false,10,'export','test')
      where chunk_id=chunk) then raise exception 'Subject missing'; end if;
  if not exists (select from public.search_regulation_chunks('{}','permendag','323',2023,'5',null,null,null,false,10,'export','test')
      where chunk_id=chunk and exact_law) then raise exception 'Exact law missing'; end if;
  if not exists (select from public.search_regulation_chunks('{}',null,null,null,null,'090111',null,null,false,10,'export','test')
      where chunk_id=chunk) then raise exception 'Exact HS missing'; end if;
  if exists (select from public.search_regulation_chunks('{}','permendag','323',2023,'8',null,null,null,false,10,'export','test')
      where chunk_id=chunk) then raise exception 'Wrong article surfaced'; end if;
  for i in 1..30 loop
    if not public.admit_regulation_search() then raise exception 'Early quota cutoff'; end if;
  end loop;
  if public.admit_regulation_search() then raise exception 'Missing rate limit'; end if;
  if has_table_privilege(current_user,'public.regulation_chunks','INSERT') or
     has_table_privilege(current_user,'public.regulation_vector_cache','SELECT') or
     has_function_privilege('anon','public.admit_regulation_search()','EXECUTE') then
    raise exception 'Search exceeded privilege boundary';
  end if;
end $$;
rollback;
