alter table public.regulation_ingestion_runs
  add column crawl_checkpoint jsonb check (crawl_checkpoint is null or jsonb_typeof(crawl_checkpoint) = 'object'),
  add column checkpoint_revision integer not null default 0 check (checkpoint_revision >= 0);
