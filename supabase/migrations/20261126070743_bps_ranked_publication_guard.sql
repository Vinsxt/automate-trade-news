create or replace function public.publish_bps_export_release(
  release_id text, first_month text, last_month text, inputs text[], products jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  latest record;
  months jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(20261126070048);
  if exists (select 1 from public.bps_export_releases where id = release_id) then
    return false;
  end if;
  if first_month is null or last_month is null or
     first_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or
     last_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or
     first_month < '2022-01' or last_month < first_month then
    raise exception 'Invalid BPS period coverage';
  end if;
  select first_period, last_period into latest from public.bps_export_releases
    order by published_at desc, id desc limit 1;
  if found and (first_month > latest.first_period or last_month < latest.last_period) then
    raise exception 'BPS coverage would regress';
  end if;
  select jsonb_agg(to_char(m.period, 'YYYY-MM') order by m.period) into months
    from generate_series((first_month || '-01')::date, (last_month || '-01')::date, interval '1 month') m(period);
  if exists (select 1 from jsonb_each(products) p where p.value->'periods' is distinct from months) then
    raise exception 'BPS product periods do not match release coverage';
  end if;
  if coalesce(cardinality(inputs), 0) < 1 or exists (
    select 1 from unnest(inputs) as input(id)
    where not exists (select 1 from public.bps_export_inputs i where i.id = input.id)
  ) then
    raise exception 'Missing BPS observations';
  end if;
  if (select array_agg(p.key order by p.key) from jsonb_each(products) p) is distinct from
     array['090111','151110','151190','180400','180500','400122','401110','610910','620342','640399','640411','940360'] then
    raise exception 'Incomplete BPS product catalog';
  end if;

  insert into public.bps_export_releases (id, first_period, last_period, input_ids)
  values (release_id, first_month, last_month, inputs);

  insert into public.bps_export_products (release_id, hs6, payload)
  select release_id, p.key, p.value from jsonb_each(products) p;
  return true;
end;
$$;
