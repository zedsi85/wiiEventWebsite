-- ============================================================================
-- 0006 FINANCE CORE
-- tax_rates, financial enums and the shared exact line-computation function
-- used by rental quotations/orders, event proposals, invoices and credit notes.
-- ============================================================================

do $$ begin create type public.quotation_status as enum ('DRAFT','SENT','ACCEPTED','REJECTED','EXPIRED','CANCELLED','SUPERSEDED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.acceptance_method as enum ('EMAIL','SIGNED_DOCUMENT','VERBAL','PORTAL','PURCHASE_ORDER','OTHER'); exception when duplicate_object then null; end $$;

create table if not exists public.tax_rates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  rate_percent numeric(6,3) not null check (rate_percent >= 0 and rate_percent <= 100),
  country text not null default 'TN',
  is_default boolean not null default false,
  is_active boolean not null default true,
  valid_from date not null default current_date,
  valid_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists tax_rates_one_default on public.tax_rates (is_default) where is_default and is_active;
select app.attach_standard_triggers('public.tax_rates');
select app.attach_audit('public.tax_rates');
select app.apply_rls('public.tax_rates', 'catalog.equipment.read', 'finance.accounts.write');
create policy tax_rates_read_all on public.tax_rates for select to authenticated using (app.is_active_user());

insert into public.tax_rates (code, name, rate_percent, is_default) values
  ('TVA19', 'TVA 19 %', 19, true),
  ('TVA13', 'TVA 13 %', 13, false),
  ('TVA7', 'TVA 7 %', 7, false),
  ('EXEMPT', 'Exonéré', 0, false)
on conflict (code) do nothing;

create or replace function app.default_tax_rate() returns public.tax_rates
language sql stable as $$ select * from public.tax_rates where is_default and is_active order by valid_from desc limit 1 $$;

-- Exact line arithmetic, identical to packages/shared/src/money.ts computeLine():
-- gross = round(qty*unit) ; discount = round(gross*pct/100) + fixed (capped at gross)
-- net = gross - discount ; tax = round(net*rate) ; total = net + tax
do $$ begin
  create type app.line_totals as (gross numeric, discount numeric, net numeric, tax numeric, total numeric);
exception when duplicate_object then null; end $$;

create or replace function app.compute_line(p_qty numeric, p_unit_price numeric, p_disc_pct numeric default 0, p_disc_amt numeric default 0, p_tax_pct numeric default 0, p_scale int default 3)
returns app.line_totals
language plpgsql immutable as $$
declare gross numeric; disc numeric; net numeric; tax numeric;
begin
  if p_qty < 0 then raise exception using errcode = '22023', message = 'quantity cannot be negative'; end if;
  if coalesce(p_disc_pct, 0) < 0 or coalesce(p_disc_pct, 0) > 100 then raise exception using errcode = '22023', message = 'discount percent must be within 0–100'; end if;
  gross := round(p_qty * p_unit_price, p_scale);
  disc := round(gross * coalesce(p_disc_pct, 0) / 100, p_scale) + round(coalesce(p_disc_amt, 0), p_scale);
  if disc > gross then disc := gross; end if;
  net := round(gross - disc, p_scale);
  tax := round(net * coalesce(p_tax_pct, 0) / 100, p_scale);
  return (gross, disc, net, tax, round(net + tax, p_scale))::app.line_totals;
end $$;

-- Currency scale (TND millimes).
create or replace function app.currency_scale(p_currency text) returns int
language sql immutable as $$ select case upper(coalesce(p_currency, 'TND')) when 'TND' then 3 when 'LYD' then 3 else 2 end $$;

-- Margin % of selling price.
create or replace function app.margin_percent(p_price numeric, p_cost numeric) returns numeric
language sql immutable as $$ select case when coalesce(p_price, 0) = 0 then 0 else round((p_price - coalesce(p_cost, 0)) / p_price * 100, 2) end $$;
