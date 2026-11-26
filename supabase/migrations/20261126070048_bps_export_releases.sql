create table public.bps_export_inputs (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  year integer not null check (year >= 2022),
  hs_code text not null check (hs_code ~ '^([0-9]{2}|[0-9]{8})$'),
  retrieved_at timestamptz not null default now(),
  rows jsonb not null check (jsonb_typeof(rows) = 'array')
);
create index bps_export_inputs_latest on public.bps_export_inputs (year, hs_code, retrieved_at desc);

create table public.bps_export_releases (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  published_at timestamptz not null default now(),
  first_period text not null check (first_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  last_period text not null check (last_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' and last_period >= first_period),
  input_ids text[] not null
);
create index bps_export_releases_latest on public.bps_export_releases (published_at desc, id desc);

create table public.bps_export_products (
  release_id text not null references public.bps_export_releases (id),
  hs6 text not null check (hs6 ~ '^[0-9]{6}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key (release_id, hs6)
);

alter table public.bps_export_inputs enable row level security;
alter table public.bps_export_releases enable row level security;
alter table public.bps_export_products enable row level security;

revoke all on public.bps_export_inputs, public.bps_export_releases, public.bps_export_products
  from public, anon, authenticated, service_role;
grant select, insert on public.bps_export_inputs, public.bps_export_releases, public.bps_export_products to service_role;
grant select (id, published_at, first_period, last_period) on public.bps_export_releases to anon, authenticated;
grant select on public.bps_export_products to anon, authenticated;
create policy read_published_bps_releases on public.bps_export_releases for select to anon, authenticated using (true);
create policy read_published_bps_products on public.bps_export_products for select to anon, authenticated using (true);

create function public.publish_bps_export_release(
  release_id text, first_month text, last_month text, inputs text[], products jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if cardinality(inputs) < 1 or exists (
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
  values (release_id, first_month, last_month, inputs)
  on conflict do nothing;
  if not found then return false; end if;

  insert into public.bps_export_products (release_id, hs6, payload)
  select release_id, p.key, p.value from jsonb_each(products) p;
  return true;
end;
$$;

revoke execute on function public.publish_bps_export_release(text,text,text,text[],jsonb)
  from public, anon, authenticated;
grant execute on function public.publish_bps_export_release(text,text,text,text[],jsonb) to service_role;
