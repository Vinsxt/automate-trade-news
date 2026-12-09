begin;
do $$
declare
  doc uuid;
  ref uuid;
  ver uuid;
  chunk uuid := gen_random_uuid();
  dev_doc uuid;
  dev_ref uuid;
  dev_ver uuid;
  dev_chunk uuid := gen_random_uuid();
  dev_url text := 'https://peraturan.go.id/id/test-hybrid-' || gen_random_uuid();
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
  insert into public.regulation_sources(id,institution,base_url,source_type,enabled)
  values ('ditjen_pp','Ditjen PP','https://peraturan.go.id/','legal_repository',false) on conflict (id) do nothing;
  insert into public.regulation_documents(identity_key,title,category,regulation_type,regulation_number,regulation_year)
  values ('hybrid:' || gen_random_uuid(),'Ketentuan Ekspor','legislation','PP','948',2026) returning id into dev_doc;
  insert into public.regulation_source_references(document_id,source_id,official_url)
  values (dev_doc,'ditjen_pp',dev_url) returning id into dev_ref;
  insert into public.regulation_document_versions(document_id,source_reference_id,content_sha256,mime_type,byte_size)
  values (dev_doc,dev_ref,repeat('b',64),'application/pdf',100) returning id into dev_ver;
  insert into public.regulation_download_receipts(source_reference_id,document_id,source_url,version_id,stored_receipt,state)
  values (dev_ref,dev_doc,dev_url,dev_ver,'{}','stored');
  perform public.finish_regulation_extraction(dev_ver,'pdf','parser','chunker',clause,clause,'{"warnings":["registry_gazette_conflict"]}',
    jsonb_build_array(jsonb_build_object('id',dev_chunk,'sequence_no',0,'original_text',clause,'cleaned_text',clause,
      'embedding_text','passage: ' || clause,'token_count',12,'article','5')));
  if exists (select from public.regulation_embedding_queue where id=dev_chunk) then
    raise exception 'Unreviewed registry chunk entered the indexing queue';
  end if;
  update public.regulation_document_versions set processing_status='succeeded' where id=dev_ver;
  set local role service_role;
  if not exists (select from public.search_regulation_chunks(array['kopi'],null,null,null,null,null,null,null,false,10,'export','test')
      where chunk_id=dev_chunk) then raise exception 'Registry evidence missing for operator'; end if;
  reset role;
  insert into public.regulation_vector_publications(document_id,index_key,namespace,embedding_model,indexing_version,chunk_ids,revisions)
  values (doc,'export@test','indonesia-export-regulations-prod','multilingual-e5-large','vectors-1',array[chunk],array['published']),
    (dev_doc,'export@test','indonesia-export-regulations-dev','multilingual-e5-large','vectors-1',array[dev_chunk],array['private']);
  set local role regulation_search;
  if exists (select from public.regulation_documents where id=dev_doc)
     or exists (select from public.regulation_source_references where id=dev_ref)
     or exists (select from public.regulation_document_versions where id=dev_ver)
     or exists (select from public.regulation_download_receipts where version_id=dev_ver)
     or exists (select from public.regulation_chunks where id=dev_chunk)
     or exists (select from public.regulation_vector_publications where document_id=dev_doc)
     or exists (select from public.search_regulation_chunks(array['kopi'],null,null,null,null,null,null,null,false,10,'export','test')
       where chunk_id=dev_chunk)
     or exists (select from public.search_regulation_chunks(array['kopi'],null,null,null,null,null,null,null,true,10,'export','test')
       where chunk_id=dev_chunk) then
    raise exception 'Registry evidence visible to the HTTP search role';
  end if;
  if not exists (select from public.search_regulation_chunks(array['kopi'],null,null,null,null,null,null,null,false,10,'export','indonesia-export-regulations-prod')
      where chunk_id=chunk and keyword_score>0) then raise exception 'FTS missing'; end if;
  if not exists (select from public.search_regulation_chunks(array['kepabeanan'],null,null,null,null,null,null,null,false,10,'export','indonesia-export-regulations-prod')
      where chunk_id=chunk) then raise exception 'Subject missing'; end if;
  if not exists (select from public.search_regulation_chunks('{}','permendag','323',2023,'5',null,null,null,false,10,'export','indonesia-export-regulations-prod')
      where chunk_id=chunk and exact_law) then raise exception 'Exact law missing'; end if;
  if not exists (select from public.search_regulation_chunks('{}',null,null,null,null,'090111',null,null,false,10,'export','indonesia-export-regulations-prod')
      where chunk_id=chunk) then raise exception 'Exact HS missing'; end if;
  if exists (select from public.search_regulation_chunks('{}','permendag','323',2023,'8',null,null,null,false,10,'export','indonesia-export-regulations-prod')
      where chunk_id=chunk) then raise exception 'Wrong article surfaced'; end if;
  if has_function_privilege(current_user,'public.admit_regulation_search()','EXECUTE')
     or has_function_privilege(current_user,'public.finish_regulation_answer(text,text,int,int)','EXECUTE')
     or has_function_privilege(current_user,'public.publish_regulation_vectors(uuid,text,text,text,text,uuid[])','EXECUTE')
     or has_table_privilege(current_user,'public.regulation_chunks','INSERT')
     or has_table_privilege(current_user,'public.regulation_vector_cache','SELECT') then
    raise exception 'Search exceeded privilege boundary';
  end if;
  reset role;
  update public.regulation_document_versions set processing_status='needs_review' where id=ver;
  set local role regulation_search;
  if exists (select from public.regulation_document_versions where id=ver)
     or exists (select from public.regulation_download_receipts where version_id=ver)
     or exists (select from public.regulation_chunks where id=chunk) then
    raise exception 'Unreviewed evidence remained visible after publication';
  end if;
  reset role;
  update public.regulation_document_versions set processing_status='succeeded' where id=ver;
  delete from public.regulation_vector_publications where document_id=doc and namespace='indonesia-export-regulations-prod';
  set local role regulation_search;
  if exists (select from public.regulation_chunks where id=chunk)
     or exists (select from public.search_regulation_chunks(array['kopi'],null,null,null,null,null,null,null,false,10,'export','indonesia-export-regulations-prod')
       where chunk_id=chunk) then
    raise exception 'Withdrawn production evidence remains visible';
  end if;
end $$;
rollback;
