begin;
set local role service_role;
do $$
declare
  instrument uuid;
  ref uuid;
  before_id uuid;
  after_id uuid;
  before_chunk uuid := gen_random_uuid();
  after_chunk uuid := gen_random_uuid();
  extraction uuid;
  clause text := 'Persyaratan ekspor barang.';
  root text := 'https://peraturan.bpk.go.id/Details/vector-' || gen_random_uuid()::text;
begin
  if not public.reserve_regulation_vector_usage('2099-01-01','multilingual-e5-large',8,1,1,10,2,2) or
    public.reserve_regulation_vector_usage('2099-01-01','multilingual-e5-large',3,0,0,10,2,2) then
    raise exception 'Budget reservation exceeds cap';
  end if;
  insert into public.regulation_documents(identity_key,title,category)
  values ('vector:' || gen_random_uuid(), 'Persyaratan Ekspor', 'legislation') returning id into instrument;
  insert into public.regulation_source_references(document_id,source_id,official_url)
  values (instrument,'bpk',root) returning id into ref;
  insert into public.regulation_document_versions(document_id,source_reference_id,content_sha256,mime_type,byte_size)
  values (instrument,ref,repeat('a',64),'application/pdf',100) returning id into before_id;
  insert into public.regulation_download_receipts(source_reference_id,document_id,source_url,version_id,stored_receipt,state)
  values (ref,instrument,root,before_id,'{}','stored');
  extraction := public.finish_regulation_extraction(before_id,'pdf','parser','chunker',clause,clause,'{}',
    jsonb_build_array(jsonb_build_object('id',before_chunk,'sequence_no',0,'original_text',clause,'cleaned_text',clause,
      'embedding_text','passage: ' || clause,'token_count',12)));
  perform * from public.save_regulation_vector_checkpoints(jsonb_build_array(jsonb_build_object('chunk_id',before_chunk,
    'index_key','export','namespace','test','embedding_model','multilingual-e5-large','indexing_version','vectors-1',
    'vector_id','old','revision_key',before_id || ':' || extraction || ':chunker:vectors-1',
    'status','indexed','indexed_at',now(),'updated_at',now())));
  if not exists (select from public.regulation_document_versions where id=before_id and indexing_status='pending') then
    raise exception 'A checkpoint alone changed the parent status';
  end if;
  if not public.publish_regulation_vectors(instrument,'export','test','multilingual-e5-large','vectors-1',array[before_chunk]) then
    raise exception 'Complete revision was not published';
  end if;
  if not exists (select from public.regulation_document_versions where id=before_id and indexing_status='indexed') then
    raise exception 'Published revision did not mark its parent indexed';
  end if;
  if not public.publish_regulation_vectors(instrument,'export','test','multilingual-e5-large','vectors-1',array[before_chunk]) or
      (select count(*) from public.regulation_vector_publications where document_id=instrument) <> 1 then
    raise exception 'Republishing a complete revision was not idempotent';
  end if;

  insert into public.regulation_document_versions(document_id,source_reference_id,content_sha256,mime_type,byte_size)
  values (instrument,ref,repeat('b',64),'application/pdf',100) returning id into after_id;
  update public.regulation_download_receipts set version_id=after_id where source_reference_id=ref;
  if public.publish_regulation_vectors(instrument,'export','test','multilingual-e5-large','vectors-1',array[after_chunk]) then
    raise exception 'Pending revision replaced good vectors';
  end if;
  extraction := public.finish_regulation_extraction(after_id,'pdf','parser','chunker',clause,clause,'{}',
    jsonb_build_array(jsonb_build_object('id',after_chunk,'sequence_no',0,'original_text',clause,'cleaned_text',clause,
      'embedding_text','passage: ' || clause,'token_count',12)));
  perform * from public.save_regulation_vector_checkpoints(jsonb_build_array(jsonb_build_object('chunk_id',after_chunk,
    'index_key','export','namespace','test','embedding_model','multilingual-e5-large','indexing_version','vectors-1',
    'vector_id','new','revision_key',after_id || ':' || extraction || ':chunker:vectors-1',
    'status','failed','updated_at',now())));
  if public.publish_regulation_vectors(instrument,'export','test','multilingual-e5-large','vectors-1',array[after_chunk])
      or not exists (select from public.regulation_vector_publications where document_id=instrument and chunk_ids=array[before_chunk])
      or not exists (select from public.regulation_document_versions where id=after_id and indexing_status='pending') then
    raise exception 'Failed revision displaced the publication';
  end if;
  perform * from public.save_regulation_vector_checkpoints(jsonb_build_array(jsonb_build_object('chunk_id',after_chunk,
    'index_key','export','namespace','test','embedding_model','multilingual-e5-large','indexing_version','vectors-1',
    'vector_id','new','revision_key',after_id || ':' || extraction || ':chunker:vectors-1',
    'status','indexed','indexed_at',now(),'updated_at',now())));
  if not public.publish_regulation_vectors(instrument,'export','test','multilingual-e5-large','vectors-1',array[after_chunk]) then
    raise exception 'Confirmed revision did not publish';
  end if;
  if not exists (select from public.regulation_chunk_embeddings where chunk_id=before_chunk and status='inactive') then
    raise exception 'Confirmed revision did not retire its predecessor';
  end if;
  if not exists (select from public.regulation_document_versions where id=after_id and indexing_status='indexed') then
    raise exception 'Successful retry did not mark the new version indexed';
  end if;
  perform public.finish_regulation_extraction(after_id,'pdf','parser','new-chunker',clause,clause,'{}',
    jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'sequence_no',0,'original_text',clause,'cleaned_text',clause,
      'embedding_text','passage: ' || clause,'token_count',12)),true);
  if not exists (select from public.regulation_document_versions where id=after_id and indexing_status='pending') then
    raise exception 'Changing the active chunk revision did not reset the parent status';
  end if;
end;
$$;
set local role authenticated;
do $$
begin
  if has_table_privilege(current_user, 'public.regulation_vector_cache','SELECT') or
     has_table_privilege(current_user, 'public.regulation_vector_publications','SELECT') or
     has_function_privilege(current_user,'public.save_regulation_vector_checkpoints(jsonb)','EXECUTE') then
    raise exception 'Vector operation granted to client';
  end if;
end;
$$;
rollback;
