begin;

-- The service can finalize a price once. It cannot rewrite or remove a quoted price.
set local role service_role;
insert into public.monthly_subscription_prices(pricing_month, usd_idr_rate, rate_reference_date) values
  ('2024-01-01', 18299.99, '2023-12-29'),
  ('2024-02-01', 18300.00, '2024-01-31'),
  ('2099-01-01', 18400.00, '2098-12-31');
insert into public.monthly_subscription_prices(pricing_month, usd_idr_rate, rate_reference_date)
  values ('2024-02-01', 18000.00, '2024-01-30') on conflict (pricing_month) do nothing;

do $$
begin
  if (select price_idr from public.monthly_subscription_prices where pricing_month = '2024-01-01') <> 91000
    or (select price_idr from public.monthly_subscription_prices where pricing_month = '2024-02-01') <> 92000
    or (select usd_idr_rate from public.monthly_subscription_prices where pricing_month = '2024-02-01') <> 18300.00
    or (select effective_at from public.monthly_subscription_prices where pricing_month = '2024-01-01') <> '2023-12-31 17:00:00+00' then
    raise exception 'monthly pricing was overwritten or calculated incorrectly';
  end if;
  if has_table_privilege(current_user,'public.monthly_subscription_prices','update')
    or has_table_privilege(current_user,'public.monthly_subscription_prices','delete') then
    raise exception 'pricing writer can mutate final prices';
  end if;
  begin
    insert into public.monthly_subscription_prices(pricing_month, usd_idr_rate, rate_reference_date)
      values ('2024-03-01', 18300.00, '2024-03-01');
    raise exception 'fixing from after the cutoff was accepted';
  exception when check_violation then null;
  end;
end $$;

set local role anon;
do $$
begin
  if has_table_privilege(current_user,'public.monthly_subscription_prices','insert')
    or has_table_privilege(current_user,'public.monthly_subscription_prices','update')
    or exists(select from public.monthly_subscription_prices where pricing_month = '2099-01-01')
    or not exists(select from public.monthly_subscription_prices where pricing_month = '2024-01-01') then
    raise exception 'unexpected public read or write access';
  end if;
  begin
    insert into public.monthly_subscription_prices(pricing_month, usd_idr_rate, rate_reference_date)
      values ('2024-03-01', 18300.00, '2024-02-29');
    raise exception 'anonymous price mutation accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
do $$
begin
  if has_table_privilege(current_user,'public.monthly_subscription_prices','insert')
    or has_table_privilege(current_user,'public.monthly_subscription_prices','update')
    or has_table_privilege(current_user,'public.monthly_subscription_prices','delete') then
    raise exception 'authenticated price mutation accepted';
  end if;
end $$;

rollback;
