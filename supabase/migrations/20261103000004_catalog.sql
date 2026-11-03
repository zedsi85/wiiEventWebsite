-- ============================================================================
-- 0004 EQUIPMENT CATALOG
-- equipment_categories, equipment, equipment_images, equipment_attributes,
-- equipment_pricing, equipment_price_rules + pricing function.
-- ============================================================================

do $$ begin create type public.tracking_type as enum ('SERIALIZED','BULK'); exception when duplicate_object then null; end $$;
do $$ begin create type public.price_rule_type as enum ('VOLUME_DISCOUNT','DURATION_DISCOUNT','SEASONAL_ADJUSTMENT','CUSTOMER_TYPE_DISCOUNT'); exception when duplicate_object then null; end $$;

create table if not exists public.equipment_categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.equipment_categories (id) on delete set null,
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  icon text,
  image_path text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  default_internal_cost_percent numeric(5,2) check (default_internal_cost_percent is null or default_internal_cost_percent between 0 and 100),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists equipment_categories_parent_idx on public.equipment_categories (parent_id);

create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  category_id uuid not null references public.equipment_categories (id) on delete restrict,
  short_description text,
  description text,
  brand text,
  model text,
  tracking_type public.tracking_type not null default 'BULK',
  unit text not null default 'piece',
  replacement_value numeric(14,3) not null default 0 check (replacement_value >= 0),
  internal_daily_cost numeric(14,3) check (internal_daily_cost is null or internal_daily_cost >= 0),
  weight_kg numeric(10,3) check (weight_kg is null or weight_kg >= 0),
  dimensions_cm jsonb,
  power_watts int check (power_watts is null or power_watts >= 0),
  specifications jsonb not null default '{}'::jsonb,
  requires_operator boolean not null default false,
  setup_minutes int not null default 0 check (setup_minutes >= 0),
  min_rental_days int not null default 1 check (min_rental_days >= 1),
  is_rentable boolean not null default true,
  is_featured boolean not null default false,
  is_active boolean not null default true,
  tags text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists equipment_category_idx on public.equipment (category_id) where is_active;
create index if not exists equipment_name_trgm on public.equipment using gin (name extensions.gin_trgm_ops);
create index if not exists equipment_tags_idx on public.equipment using gin (tags);
create index if not exists equipment_featured_idx on public.equipment (is_featured) where is_active and is_rentable;

create table if not exists public.equipment_images (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  storage_bucket text not null default 'equipment-images',
  storage_path text not null,
  alt_text text,
  sort_order int not null default 0,
  is_primary boolean not null default false,
  width int, height int, size_bytes bigint, mime_type text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists equipment_images_equipment_idx on public.equipment_images (equipment_id, sort_order);
create unique index if not exists equipment_images_one_primary on public.equipment_images (equipment_id) where is_primary;

create table if not exists public.equipment_attributes (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  name text not null,
  value text not null,
  unit text,
  sort_order int not null default 0,
  unique (equipment_id, name)
);

create table if not exists public.equipment_pricing (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  currency text not null default 'TND' check (char_length(currency) = 3),
  daily_price numeric(14,3) not null check (daily_price >= 0),
  weekend_price numeric(14,3) check (weekend_price is null or weekend_price >= 0),
  weekly_price numeric(14,3) check (weekly_price is null or weekly_price >= 0),
  monthly_price numeric(14,3) check (monthly_price is null or monthly_price >= 0),
  deposit_amount numeric(14,3) not null default 0 check (deposit_amount >= 0),
  valid_from date not null default current_date,
  valid_to date,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_to is null or valid_to >= valid_from)
);
create index if not exists equipment_pricing_equipment_idx on public.equipment_pricing (equipment_id, currency, valid_from desc) where is_active;

create table if not exists public.equipment_price_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rule_type public.price_rule_type not null,
  equipment_id uuid references public.equipment (id) on delete cascade,
  category_id uuid references public.equipment_categories (id) on delete cascade,
  customer_type public.customer_type,
  min_quantity int check (min_quantity is null or min_quantity >= 1),
  min_days int check (min_days is null or min_days >= 1),
  valid_from date,
  valid_to date,
  percent_adjustment numeric(6,2) not null check (percent_adjustment between -100 and 500),
  priority int not null default 100,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index if not exists equipment_price_rules_scope_idx on public.equipment_price_rules (equipment_id, category_id) where is_active;

select app.attach_standard_triggers(t) from unnest(array[
  'public.equipment_categories','public.equipment','public.equipment_pricing','public.equipment_price_rules']::regclass[]) t;
select app.attach_audit(t) from unnest(array['public.equipment','public.equipment_pricing','public.equipment_price_rules']::regclass[]) t;

-- RLS (catalog is readable by every active user; website reads through the service role)
select app.apply_rls('public.equipment_categories', 'catalog.equipment.read', 'catalog.equipment.write');
select app.apply_rls('public.equipment', 'catalog.equipment.read', 'catalog.equipment.write');
select app.apply_rls('public.equipment_images', 'catalog.equipment.read', 'catalog.equipment.write');
select app.apply_rls('public.equipment_attributes', 'catalog.equipment.read', 'catalog.equipment.write');
select app.apply_rls('public.equipment_pricing', 'catalog.equipment.read', 'catalog.pricing.write');
select app.apply_rls('public.equipment_price_rules', 'catalog.equipment.read', 'catalog.pricing.write');

-- ---------------------------------------------------------------------------
-- Pricing
-- ---------------------------------------------------------------------------
-- Number of billable rental days per started Tunis calendar day (mirrors shared/dates.ts rentalDays).
create or replace function app.rental_days(p_period tstzrange) returns int
language plpgsql immutable as $$
declare
  s timestamp := lower(p_period) at time zone 'Africa/Tunis';
  e timestamp := upper(p_period) at time zone 'Africa/Tunis';
  d int;
begin
  if e <= s then raise exception using errcode = '22023', message = 'rental period end must be after start'; end if;
  d := (e::date - s::date);
  if e::time = time '00:00:00' then return greatest(1, d); end if;
  return greatest(1, d + 1);
end $$;

-- Current active price row for an equipment item.
create or replace function app.current_pricing(p_equipment_id uuid, p_on date default current_date, p_currency text default 'TND')
returns public.equipment_pricing
language sql stable as $$
  select * from public.equipment_pricing
  where equipment_id = p_equipment_id and currency = p_currency and is_active
    and valid_from <= p_on and (valid_to is null or valid_to >= p_on)
  order by valid_from desc limit 1
$$;

-- Base price for one unit over a period using the day/weekend/week/month grid.
create or replace function app.base_rental_price(p_pricing public.equipment_pricing, p_period tstzrange) returns numeric
language plpgsql immutable as $$
declare
  days int := app.rental_days(p_period);
  s timestamp := lower(p_period) at time zone 'Africa/Tunis';
  dow int := extract(isodow from s)::int;  -- 1 Mon .. 7 Sun
  total numeric := 0;
  weeks int; rem int; months int;
begin
  if p_pricing.id is null then return 0; end if;
  -- Weekend bundle: starts Friday/Saturday, at most 3 calendar days, covers Sat+Sun.
  if p_pricing.weekend_price is not null and days <= 3 and dow in (5, 6) then
    return least(p_pricing.weekend_price, p_pricing.daily_price * days);
  end if;
  if p_pricing.monthly_price is not null and days >= 28 then
    months := days / 28; rem := days % 28;
    total := months * p_pricing.monthly_price;
    if rem > 0 then
      total := total + least(p_pricing.monthly_price, app.base_rental_price(p_pricing, tstzrange(lower(p_period), lower(p_period) + (rem || ' days')::interval, '[)')));
    end if;
    return total;
  end if;
  if p_pricing.weekly_price is not null and days >= 7 then
    weeks := days / 7; rem := days % 7;
    total := weeks * p_pricing.weekly_price + least(p_pricing.weekly_price, rem * p_pricing.daily_price);
    return total;
  end if;
  return p_pricing.daily_price * days;
end $$;

-- Applicable price-rule adjustment (percent, summed by priority: lowest priority number wins per rule type).
create or replace function app.price_rule_adjustment(p_equipment_id uuid, p_quantity int, p_days int, p_customer_type public.customer_type, p_on date)
returns numeric
language sql stable as $$
  with candidates as (
    select distinct on (r.rule_type) r.percent_adjustment
    from public.equipment_price_rules r
    join public.equipment e on e.id = p_equipment_id
    where r.is_active
      and (r.equipment_id = p_equipment_id or (r.equipment_id is null and (r.category_id is null or r.category_id = e.category_id)))
      and (r.min_quantity is null or p_quantity >= r.min_quantity)
      and (r.min_days is null or p_days >= r.min_days)
      and (r.customer_type is null or r.customer_type = p_customer_type)
      and (r.valid_from is null or r.valid_from <= p_on)
      and (r.valid_to is null or r.valid_to >= p_on)
    order by r.rule_type, r.priority asc, r.equipment_id nulls last, r.category_id nulls last
  )
  select coalesce(sum(percent_adjustment), 0) from candidates
$$;

-- Public pricing API: returns the computed unit price (per unit for the whole period), days and applied adjustment.
create or replace function public.price_rental_line(
  p_equipment_id uuid, p_period tstzrange, p_quantity int default 1, p_customer_type public.customer_type default null, p_currency text default 'TND')
returns table (equipment_id uuid, days int, unit_period_price numeric, base_period_price numeric, adjustment_percent numeric, deposit_per_unit numeric, currency text)
language plpgsql stable security invoker set search_path = public as $$
declare
  pr public.equipment_pricing;
  d int := app.rental_days(p_period);
  base numeric; adj numeric;
begin
  pr := app.current_pricing(p_equipment_id, (lower(p_period) at time zone 'Africa/Tunis')::date, p_currency);
  if pr.id is null then
    raise exception using errcode = 'WE007', message = format('No active %s pricing for equipment %s', p_currency, p_equipment_id);
  end if;
  base := app.base_rental_price(pr, p_period);
  adj := app.price_rule_adjustment(p_equipment_id, p_quantity, d, p_customer_type, (lower(p_period) at time zone 'Africa/Tunis')::date);
  return query select p_equipment_id, d,
    round(base * (1 + adj / 100), 3), round(base, 3), adj, pr.deposit_amount, pr.currency;
end $$;
grant execute on function public.price_rental_line(uuid, tstzrange, int, public.customer_type, text) to authenticated, service_role;
revoke execute on function public.price_rental_line(uuid, tstzrange, int, public.customer_type, text) from anon;

-- tiny accent folding without the unaccent extension (keeps the function immutable)
create or replace function public.unaccent_lite(p text) returns text
language sql immutable as $$
  select translate(p, 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ', 'aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY')
$$;

-- Slug helper
create or replace function app.slugify(p_text text) returns text
language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(public.unaccent_lite(p_text)), '[^a-z0-9]+', '-', 'g'))
$$;
