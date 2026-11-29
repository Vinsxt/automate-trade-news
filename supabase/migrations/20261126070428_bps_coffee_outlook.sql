alter table public.ai_analyses
  add column bps_release_id text references public.bps_export_releases(id),
  add column bps_coverage text,
  alter column source_snapshot drop not null,
  drop constraint ai_analyses_check,
  add constraint ai_analyses_source_and_period_check check (
    (source_snapshot is not null and bps_release_id is null and bps_coverage is null and period_end = period_start + 3)
    or
    (source_snapshot is null and bps_release_id is not null and bps_coverage is not null and period_end >= period_start)
  );
alter table public.trade_explanation_attempts
  add column bps_release_id text references public.bps_export_releases(id),
  alter column snapshot_id drop not null,
  add constraint trade_explanation_attempts_source_check check (num_nonnulls(snapshot_id, bps_release_id) = 1);

create function public.reserve_bps_coffee_analysis(
  release_id text, provider_model text, generation text, analysis_key text,
  daily_cap integer, allow_generate boolean
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  attempt_id uuid;
  day_pacific date;
begin
  perform pg_catalog.pg_advisory_xact_lock(202611250001);
  if exists (select 1 from public.ai_analyses where cache_key = analysis_key and bps_release_id is not null) then
    return jsonb_build_object('state', 'ready');
  end if;
  if exists (
    select 1 from public.trade_explanation_attempts a
    where a.generation_version = generation and a.status = 'pending' and a.bps_release_id is not null
      and a.evidence_hashes @> array[analysis_key]
      and a.started_at > pg_catalog.clock_timestamp() - interval '90 seconds'
  ) then
    return jsonb_build_object('state', 'running');
  end if;
  if allow_generate is distinct from true or daily_cap is null or daily_cap not between 1 and 20 or
     release_id is distinct from (select id from public.bps_export_releases order by published_at desc, id desc limit 1)
  then
    return jsonb_build_object('state', 'unavailable');
  end if;

  day_pacific := (pg_catalog.clock_timestamp() at time zone 'America/Los_Angeles')::date;
  update public.trade_explanation_attempts a set status = 'provider_error'
    where a.generation_version = generation and a.status = 'pending' and a.bps_release_id is not null
      and a.evidence_hashes @> array[analysis_key]
      and a.started_at <= pg_catalog.clock_timestamp() - interval '90 seconds';
  if (select count(*) from public.trade_explanation_attempts where quota_day = day_pacific) >= daily_cap or
     exists (select 1 from public.trade_explanation_attempts where quota_day = day_pacific
       and evidence_hashes @> array[analysis_key] and status <> 'provider_error') or
     (select count(*) from public.trade_explanation_attempts where quota_day = day_pacific
       and evidence_hashes @> array[analysis_key] and status = 'provider_error') >= 2
  then
    return jsonb_build_object('state', 'unavailable');
  end if;

  insert into public.trade_explanation_attempts(bps_release_id, model, generation_version, evidence_hashes, quota_day)
    values (release_id, provider_model, generation, array[analysis_key], day_pacific)
    returning id into attempt_id;
  return jsonb_build_object('state', 'reserved', 'attemptId', attempt_id);
end;
$$;

revoke all on function public.reserve_bps_coffee_analysis(text,text,text,text,integer,boolean) from public, anon, authenticated;
grant execute on function public.reserve_bps_coffee_analysis(text,text,text,text,integer,boolean) to service_role;
