create table public.monthly_subscription_prices (
  pricing_month date primary key check (extract(day from pricing_month) = 1),
  base_price_usd numeric(8,2) not null default 5 check (base_price_usd = 5),
  usd_idr_rate numeric(9,2) not null check (usd_idr_rate between 100 and 999999),
  rate_source text not null default 'Bank Indonesia JISDOR' check (rate_source = 'Bank Indonesia JISDOR'),
  rate_reference_date date not null
    check (rate_reference_date < pricing_month and rate_reference_date >= pricing_month - 14),
  price_idr integer generated always as (round(base_price_usd * usd_idr_rate / 1000)::integer * 1000) stored,
  effective_at timestamptz generated always as (pricing_month::timestamp at time zone 'Asia/Jakarta') stored,
  created_at timestamptz not null default now()
);

alter table public.monthly_subscription_prices enable row level security;
revoke all on public.monthly_subscription_prices from public, anon, authenticated, public_ai_runtime, regulation_search, service_role;
grant select on public.monthly_subscription_prices to anon, authenticated;
grant select, insert on public.monthly_subscription_prices to service_role;

create policy published_monthly_subscription_prices on public.monthly_subscription_prices
  for select to anon, authenticated using (effective_at <= statement_timestamp());
