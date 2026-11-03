-- ============================================================================
-- 0005 WAREHOUSES & INVENTORY ENGINE
-- warehouses, warehouse_locations, inventory_assets, inventory_balances,
-- inventory_movements, inventory_reservations, inventory_allocations,
-- equipment_checkouts, equipment_returns, equipment_inspections,
-- inventory_transfers(+items), equipment_maintenance_records.
--
-- Availability = quantity_total − peak concurrent active commitments in period.
-- Bulk: row lock on inventory_balances serialises competing reservations.
-- Serialized: exclusion constraint forbids overlapping periods per asset.
-- ============================================================================

do $$ begin create type public.asset_status as enum ('IN_STOCK','CHECKED_OUT','IN_MAINTENANCE','DAMAGED','LOST','RETIRED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.asset_condition as enum ('NEW','GOOD','FAIR','POOR','DAMAGED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.movement_type as enum ('RECEIPT','CHECKOUT','RETURN','TRANSFER_OUT','TRANSFER_IN','ADJUSTMENT','WRITE_OFF','MAINTENANCE_OUT','MAINTENANCE_IN'); exception when duplicate_object then null; end $$;
do $$ begin create type public.reservation_status as enum ('HELD','CONFIRMED','FULFILLED','RELEASED','EXPIRED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.reservation_source as enum ('RENTAL_ORDER','EVENT_PROJECT','MAINTENANCE','INTERNAL'); exception when duplicate_object then null; end $$;
do $$ begin create type public.allocation_status as enum ('ALLOCATED','PICKED','CHECKED_OUT','RETURNED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.checkout_status as enum ('DRAFT','PICKING','COMPLETED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.return_status as enum ('OPEN','INSPECTED','CLOSED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.transfer_status as enum ('DRAFT','IN_TRANSIT','RECEIVED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.maintenance_kind as enum ('PREVENTIVE','REPAIR','INSPECTION','CALIBRATION'); exception when duplicate_object then null; end $$;
do $$ begin create type public.maintenance_status as enum ('SCHEDULED','IN_PROGRESS','COMPLETED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.inspection_result as enum ('OK','DAMAGED','MISSING','NEEDS_MAINTENANCE'); exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Permission assertion usable inside SECURITY DEFINER business functions.
-- service_role and direct DB sessions (no JWT) pass; anon never passes.
-- ---------------------------------------------------------------------------
create or replace function app.assert_permission(variadic p_codes text[]) returns void
language plpgsql stable security definer set search_path = public as $$
declare r text := auth.role();
begin
  if r is null or r = 'service_role' then return; end if;
  if r = 'anon' or not app.has_any_permission(variadic p_codes) then
    raise exception using errcode = 'WE006', message = 'Permission denied: requires one of ' || array_to_string(p_codes, ', ');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.warehouses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  address_line1 text, address_line2 text, city text, region text, postal_code text,
  country text not null default 'TN',
  phone text,
  latitude numeric(9,6), longitude numeric(9,6),
  is_default boolean not null default false,
  is_active boolean not null default true,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists warehouses_one_default on public.warehouses (is_default) where is_default;

create table if not exists public.warehouse_locations (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  parent_id uuid references public.warehouse_locations (id) on delete set null,
  code text not null,
  name text,
  kind text not null default 'ZONE' check (kind in ('ZONE','RACK','SHELF','BIN','YARD')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (warehouse_id, code)
);

create table if not exists public.inventory_assets (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  location_id uuid references public.warehouse_locations (id) on delete set null,
  asset_tag text not null unique,
  serial_number text,
  status public.asset_status not null default 'IN_STOCK',
  condition public.asset_condition not null default 'GOOD',
  purchase_date date,
  purchase_price numeric(14,3) check (purchase_price is null or purchase_price >= 0),
  supplier_name text,
  warranty_until date,
  last_inspection_at timestamptz,
  next_maintenance_at date,
  hours_used numeric(10,2) not null default 0,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inventory_assets_equipment_idx on public.inventory_assets (equipment_id, warehouse_id, status);
create index if not exists inventory_assets_serial_idx on public.inventory_assets (serial_number);

create table if not exists public.inventory_balances (
  equipment_id uuid not null references public.equipment (id) on delete cascade,
  warehouse_id uuid not null references public.warehouses (id) on delete cascade,
  quantity_total int not null default 0 check (quantity_total >= 0),
  quantity_on_hand int not null default 0 check (quantity_on_hand >= 0 and quantity_on_hand <= quantity_total),
  updated_at timestamptz not null default now(),
  primary key (equipment_id, warehouse_id)
);
comment on column public.inventory_balances.quantity_total is 'Units owned and homed at this warehouse (in stock + out on jobs + in maintenance).';
comment on column public.inventory_balances.quantity_on_hand is 'Units physically present in the warehouse right now.';

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  asset_id uuid references public.inventory_assets (id) on delete set null,
  movement_type public.movement_type not null,
  quantity int not null,
  counterpart_warehouse_id uuid references public.warehouses (id) on delete set null,
  reference_type text,
  reference_id uuid,
  unit_cost numeric(14,3) check (unit_cost is null or unit_cost >= 0),
  reason text,
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((movement_type = 'ADJUSTMENT' and quantity <> 0) or quantity > 0)
);
create index if not exists inventory_movements_eq_wh_idx on public.inventory_movements (equipment_id, warehouse_id, occurred_at desc);
create index if not exists inventory_movements_ref_idx on public.inventory_movements (reference_type, reference_id);
create index if not exists inventory_movements_asset_idx on public.inventory_movements (asset_id);
create index if not exists inventory_movements_occurred_idx on public.inventory_movements (occurred_at desc);

create table if not exists public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  asset_id uuid references public.inventory_assets (id) on delete restrict,
  quantity int not null check (quantity > 0),
  period tstzrange not null check (lower(period) < upper(period) and lower_inc(period) and not upper_inc(period)),
  status public.reservation_status not null default 'HELD',
  source_type public.reservation_source not null,
  source_id uuid not null,
  source_line_id uuid,
  expires_at timestamptz,
  notes text,
  released_at timestamptz,
  release_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (asset_id is null or quantity = 1),
  check (status <> 'HELD' or expires_at is not null),
  -- A physical asset can never be committed twice for overlapping periods.
  constraint inventory_reservations_asset_no_overlap exclude using gist (asset_id with =, period with &&)
    where (asset_id is not null and status in ('HELD','CONFIRMED','FULFILLED'))
);
create index if not exists inventory_reservations_period_gist on public.inventory_reservations using gist (equipment_id, warehouse_id, period)
  where status in ('HELD','CONFIRMED','FULFILLED');
create index if not exists inventory_reservations_source_idx on public.inventory_reservations (source_type, source_id);
create index if not exists inventory_reservations_source_line_idx on public.inventory_reservations (source_line_id);
create index if not exists inventory_reservations_expiry_idx on public.inventory_reservations (expires_at) where status = 'HELD';
create index if not exists inventory_reservations_asset_idx on public.inventory_reservations (asset_id) where asset_id is not null;

create table if not exists public.equipment_checkouts (
  id uuid primary key default gen_random_uuid(),
  checkout_number text not null unique,
  source_type public.reservation_source not null,
  source_id uuid not null,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  status public.checkout_status not null default 'DRAFT',
  scheduled_at timestamptz,
  checked_out_at timestamptz,
  checked_out_by uuid references public.profiles (id) on delete set null,
  received_by_name text,
  received_by_signature_path text,
  delivery_id uuid,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists equipment_checkouts_source_idx on public.equipment_checkouts (source_type, source_id);

create table if not exists public.equipment_returns (
  id uuid primary key default gen_random_uuid(),
  return_number text not null unique,
  source_type public.reservation_source not null,
  source_id uuid not null,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  status public.return_status not null default 'OPEN',
  returned_at timestamptz not null default now(),
  received_by uuid references public.profiles (id) on delete set null,
  returned_by_name text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists equipment_returns_source_idx on public.equipment_returns (source_type, source_id);

create table if not exists public.inventory_allocations (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.inventory_reservations (id) on delete cascade,
  asset_id uuid references public.inventory_assets (id) on delete restrict,
  quantity int not null check (quantity > 0),
  quantity_returned int not null default 0 check (quantity_returned >= 0 and quantity_returned <= quantity),
  status public.allocation_status not null default 'ALLOCATED',
  checkout_id uuid references public.equipment_checkouts (id) on delete set null,
  return_id uuid references public.equipment_returns (id) on delete set null,
  allocated_by uuid references public.profiles (id) on delete set null,
  allocated_at timestamptz not null default now(),
  checked_out_at timestamptz,
  returned_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inventory_allocations_reservation_idx on public.inventory_allocations (reservation_id);
create index if not exists inventory_allocations_checkout_idx on public.inventory_allocations (checkout_id);
create index if not exists inventory_allocations_return_idx on public.inventory_allocations (return_id);

create table if not exists public.equipment_inspections (
  id uuid primary key default gen_random_uuid(),
  return_id uuid references public.equipment_returns (id) on delete cascade,
  allocation_id uuid references public.inventory_allocations (id) on delete set null,
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  asset_id uuid references public.inventory_assets (id) on delete set null,
  quantity_inspected int not null check (quantity_inspected > 0),
  quantity_ok int not null default 0 check (quantity_ok >= 0),
  quantity_damaged int not null default 0 check (quantity_damaged >= 0),
  quantity_missing int not null default 0 check (quantity_missing >= 0),
  result public.inspection_result not null default 'OK',
  condition public.asset_condition,
  damage_description text,
  repair_cost_estimate numeric(14,3) check (repair_cost_estimate is null or repair_cost_estimate >= 0),
  charge_to_customer boolean not null default false,
  charge_amount numeric(14,3) check (charge_amount is null or charge_amount >= 0),
  photos jsonb not null default '[]'::jsonb,
  inspected_by uuid references public.profiles (id) on delete set null,
  inspected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (quantity_ok + quantity_damaged + quantity_missing = quantity_inspected)
);
create index if not exists equipment_inspections_return_idx on public.equipment_inspections (return_id);

create table if not exists public.inventory_transfers (
  id uuid primary key default gen_random_uuid(),
  transfer_number text not null unique,
  from_warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  to_warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  status public.transfer_status not null default 'DRAFT',
  shipped_at timestamptz,
  received_at timestamptz,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_warehouse_id <> to_warehouse_id)
);
create table if not exists public.inventory_transfer_items (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.inventory_transfers (id) on delete cascade,
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  asset_id uuid references public.inventory_assets (id) on delete restrict,
  quantity int not null check (quantity > 0),
  check (asset_id is null or quantity = 1)
);
create index if not exists inventory_transfer_items_transfer_idx on public.inventory_transfer_items (transfer_id);

create table if not exists public.equipment_maintenance_records (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  asset_id uuid references public.inventory_assets (id) on delete set null,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  quantity int not null default 1 check (quantity > 0),
  kind public.maintenance_kind not null default 'PREVENTIVE',
  status public.maintenance_status not null default 'SCHEDULED',
  scheduled_period tstzrange not null check (lower(scheduled_period) < upper(scheduled_period)),
  started_at timestamptz,
  completed_at timestamptz,
  reservation_id uuid references public.inventory_reservations (id) on delete set null,
  supplier_id uuid,
  cost numeric(14,3) check (cost is null or cost >= 0),
  description text,
  outcome text,
  performed_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (asset_id is null or quantity = 1)
);
create index if not exists maintenance_equipment_idx on public.equipment_maintenance_records (equipment_id, status);
create index if not exists maintenance_period_gist on public.equipment_maintenance_records using gist (scheduled_period);

select app.attach_standard_triggers(t) from unnest(array[
  'public.warehouses','public.warehouse_locations','public.inventory_assets','public.inventory_reservations','public.equipment_checkouts',
  'public.equipment_returns','public.inventory_allocations','public.inventory_transfers','public.equipment_maintenance_records']::regclass[]) t;
select app.attach_audit(t) from unnest(array[
  'public.warehouses','public.inventory_assets','public.inventory_reservations','public.inventory_movements','public.inventory_allocations','public.equipment_maintenance_records']::regclass[]) t;

-- Movements are immutable.
create or replace function app.forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception using errcode = 'WE004', message = format('%s rows are immutable', tg_table_name);
end $$;
drop trigger if exists trg_movements_immutable on public.inventory_movements;
create trigger trg_movements_immutable before update or delete on public.inventory_movements for each row execute function app.forbid_change();

-- ---------------------------------------------------------------------------
-- Balance maintenance from movements
-- ---------------------------------------------------------------------------
create or replace function app.apply_inventory_movement() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  d_total int := 0; d_hand int := 0;
begin
  case new.movement_type
    when 'RECEIPT' then d_total := new.quantity; d_hand := new.quantity;
    when 'TRANSFER_IN' then d_total := new.quantity; d_hand := new.quantity;
    when 'CHECKOUT' then d_hand := -new.quantity;
    when 'MAINTENANCE_OUT' then d_hand := -new.quantity;
    when 'RETURN' then d_hand := new.quantity;
    when 'MAINTENANCE_IN' then d_hand := new.quantity;
    when 'TRANSFER_OUT' then d_total := -new.quantity; d_hand := -new.quantity;
    when 'WRITE_OFF' then d_total := -new.quantity; d_hand := -new.quantity;
    when 'ADJUSTMENT' then d_total := new.quantity; d_hand := new.quantity;
  end case;

  insert into public.inventory_balances (equipment_id, warehouse_id, quantity_total, quantity_on_hand)
  values (new.equipment_id, new.warehouse_id, 0, 0)
  on conflict (equipment_id, warehouse_id) do nothing;

  perform 1 from public.inventory_balances where equipment_id = new.equipment_id and warehouse_id = new.warehouse_id for update;

  update public.inventory_balances
  set quantity_total = quantity_total + d_total, quantity_on_hand = quantity_on_hand + d_hand, updated_at = now()
  where equipment_id = new.equipment_id and warehouse_id = new.warehouse_id;

  -- Asset state follows the movement.
  if new.asset_id is not null then
    update public.inventory_assets set
      status = case new.movement_type
        when 'CHECKOUT' then 'CHECKED_OUT'::public.asset_status
        when 'RETURN' then 'IN_STOCK'
        when 'MAINTENANCE_OUT' then 'IN_MAINTENANCE'
        when 'MAINTENANCE_IN' then 'IN_STOCK'
        when 'WRITE_OFF' then 'RETIRED'
        when 'TRANSFER_OUT' then status
        when 'TRANSFER_IN' then 'IN_STOCK'
        else status end,
      warehouse_id = case when new.movement_type = 'TRANSFER_IN' then new.warehouse_id else warehouse_id end
    where id = new.asset_id;
  end if;
  return new;
exception
  when check_violation then
    raise exception using errcode = 'WE001',
      message = format('Movement %s of %s units would make stock negative for equipment %s in warehouse %s', new.movement_type, new.quantity, new.equipment_id, new.warehouse_id);
end $$;
drop trigger if exists trg_apply_movement on public.inventory_movements;
create trigger trg_apply_movement after insert on public.inventory_movements for each row execute function app.apply_inventory_movement();

-- New serialized assets enter stock through a RECEIPT movement automatically.
create or replace function app.asset_receipt_on_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, unit_cost, reason, created_by)
  values (new.equipment_id, new.warehouse_id, new.id, 'RECEIPT', 1, 'ASSET', new.id, new.purchase_price, 'Asset registered', coalesce(new.created_by, auth.uid()));
  return new;
end $$;
drop trigger if exists trg_asset_receipt on public.inventory_assets;
create trigger trg_asset_receipt after insert on public.inventory_assets for each row execute function app.asset_receipt_on_insert();

-- ---------------------------------------------------------------------------
-- Availability
-- ---------------------------------------------------------------------------
-- Peak number of units committed at any instant of p_period (sweep over interval boundaries).
create or replace function app.peak_committed(p_equipment_id uuid, p_warehouse_id uuid, p_period tstzrange, p_exclude_source_id uuid default null)
returns int
language sql stable as $$
  with commitments as (
    select greatest(lower(r.period), lower(p_period)) as s, least(upper(r.period), upper(p_period)) as e, r.quantity as q
    from public.inventory_reservations r
    where r.equipment_id = p_equipment_id and r.warehouse_id = p_warehouse_id
      and r.status in ('HELD','CONFIRMED','FULFILLED')
      and (r.status <> 'HELD' or r.expires_at > now())
      and r.period && p_period
      and (p_exclude_source_id is null or r.source_id <> p_exclude_source_id)
  ),
  points as (
    select s as t, q as delta from commitments
    union all
    select e as t, -q as delta from commitments
  ),
  running as (
    select sum(delta) over (order by t, delta rows between unbounded preceding and current row) as level from points
  )
  select coalesce(max(level), 0)::int from running
$$;

create or replace function public.check_availability(p_equipment_id uuid, p_warehouse_id uuid, p_period tstzrange, p_exclude_source_id uuid default null)
returns table (equipment_id uuid, warehouse_id uuid, quantity_total int, quantity_on_hand int, peak_committed int, available int)
language sql stable security definer set search_path = public as $$
  select p_equipment_id, p_warehouse_id,
         coalesce(b.quantity_total, 0), coalesce(b.quantity_on_hand, 0),
         app.peak_committed(p_equipment_id, p_warehouse_id, p_period, p_exclude_source_id),
         greatest(0, coalesce(b.quantity_total, 0) - app.peak_committed(p_equipment_id, p_warehouse_id, p_period, p_exclude_source_id))
  from (select 1) x
  left join public.inventory_balances b on b.equipment_id = p_equipment_id and b.warehouse_id = p_warehouse_id
$$;

-- Multi-line check. p_items: [{"equipmentId":..,"warehouseId":..,"quantity":n,"startsAt":iso,"endsAt":iso}]
create or replace function public.check_availability_many(p_items jsonb, p_exclude_source_id uuid default null)
returns table (equipment_id uuid, warehouse_id uuid, requested int, quantity_total int, peak_committed int, available int, is_available boolean)
language sql stable security definer set search_path = public as $$
  select a.equipment_id, a.warehouse_id, i.requested, a.quantity_total, a.peak_committed, a.available, a.available >= i.requested
  from (
    select (x ->> 'equipmentId')::uuid as equipment_id,
           coalesce((x ->> 'warehouseId')::uuid, (select id from public.warehouses where is_default limit 1)) as warehouse_id,
           (x ->> 'quantity')::int as requested,
           tstzrange((x ->> 'startsAt')::timestamptz, (x ->> 'endsAt')::timestamptz, '[)') as period
    from jsonb_array_elements(p_items) x
  ) i
  cross join lateral public.check_availability(i.equipment_id, i.warehouse_id, i.period, p_exclude_source_id) a
$$;

-- Day-by-day availability for calendars.
create or replace function public.availability_calendar(p_equipment_id uuid, p_warehouse_id uuid, p_from date, p_to date)
returns table (day date, quantity_total int, committed int, available int)
language sql stable security definer set search_path = public as $$
  select d::date,
         coalesce(b.quantity_total, 0),
         app.peak_committed(p_equipment_id, p_warehouse_id, tstzrange((d::date::timestamp) at time zone 'Africa/Tunis', ((d::date + 1)::timestamp) at time zone 'Africa/Tunis', '[)')),
         greatest(0, coalesce(b.quantity_total, 0) - app.peak_committed(p_equipment_id, p_warehouse_id, tstzrange((d::date::timestamp) at time zone 'Africa/Tunis', ((d::date + 1)::timestamp) at time zone 'Africa/Tunis', '[)')))
  from generate_series(p_from, least(p_to, p_from + 366), interval '1 day') d
  left join public.inventory_balances b on b.equipment_id = p_equipment_id and b.warehouse_id = p_warehouse_id
$$;

-- ---------------------------------------------------------------------------
-- Reservation operations (atomic, row-locked)
-- ---------------------------------------------------------------------------
create or replace function public.reserve_inventory(
  p_equipment_id uuid,
  p_warehouse_id uuid,
  p_period tstzrange,
  p_quantity int,
  p_source_type public.reservation_source,
  p_source_id uuid,
  p_source_line_id uuid default null,
  p_status public.reservation_status default 'HELD',
  p_hold_minutes int default null,
  p_asset_id uuid default null,
  p_notes text default null
) returns setof public.inventory_reservations
language plpgsql security definer set search_path = public as $$
declare
  v_eq public.equipment;
  v_total int;
  v_peak int;
  v_period tstzrange := tstzrange(lower(p_period), upper(p_period), '[)');
  v_expires timestamptz;
  v_hold int;
  v_row public.inventory_reservations;
  i int;
begin
  perform app.assert_permission('inventory.reservations.write', 'rental.orders.confirm', 'events.projects.write');
  if p_quantity is null or p_quantity <= 0 then raise exception using errcode = '22023', message = 'quantity must be positive'; end if;
  if lower(v_period) >= upper(v_period) then raise exception using errcode = '22023', message = 'period end must be after start'; end if;
  if p_status not in ('HELD','CONFIRMED') then raise exception using errcode = '22023', message = 'new reservations must be HELD or CONFIRMED'; end if;

  select * into v_eq from public.equipment where id = p_equipment_id;
  if v_eq.id is null then perform app.not_found('Equipment', p_equipment_id); end if;
  if not v_eq.is_active then raise exception using errcode = 'WE001', message = format('Equipment %s is inactive', v_eq.name); end if;
  if p_asset_id is not null then
    if v_eq.tracking_type <> 'SERIALIZED' then raise exception using errcode = '22023', message = 'asset_id only applies to serialized equipment'; end if;
    if p_quantity <> 1 then raise exception using errcode = '22023', message = 'asset reservations have quantity 1'; end if;
    perform 1 from public.inventory_assets a where a.id = p_asset_id and a.equipment_id = p_equipment_id and a.warehouse_id = p_warehouse_id and a.status not in ('LOST','RETIRED');
    if not found then raise exception using errcode = 'WE002', message = 'Asset does not belong to this equipment/warehouse or is retired'; end if;
  end if;

  if p_status = 'HELD' then
    v_hold := coalesce(p_hold_minutes, (select (value ->> 'holdMinutes')::int from public.settings where key = 'rental.policy'), 120);
    v_expires := now() + make_interval(mins => v_hold);
  end if;

  -- Serialise competing reservations for this stock line.
  insert into public.inventory_balances (equipment_id, warehouse_id) values (p_equipment_id, p_warehouse_id) on conflict do nothing;
  select quantity_total into v_total from public.inventory_balances
   where equipment_id = p_equipment_id and warehouse_id = p_warehouse_id for update;

  v_peak := app.peak_committed(p_equipment_id, p_warehouse_id, v_period);
  if v_total - v_peak < p_quantity then
    raise exception using errcode = 'WE001',
      message = format('Insufficient stock for %s: requested %s, available %s (owned %s, committed %s)', v_eq.name, p_quantity, greatest(0, v_total - v_peak), v_total, v_peak),
      hint = format('{"equipmentId":"%s","warehouseId":"%s","requested":%s,"available":%s}', p_equipment_id, p_warehouse_id, p_quantity, greatest(0, v_total - v_peak));
  end if;

  if v_eq.tracking_type = 'SERIALIZED' then
    -- One row per unit so each can later be bound to a physical asset.
    for i in 1..p_quantity loop
      begin
        insert into public.inventory_reservations (equipment_id, warehouse_id, asset_id, quantity, period, status, source_type, source_id, source_line_id, expires_at, notes, created_by)
        values (p_equipment_id, p_warehouse_id, p_asset_id, 1, v_period, p_status, p_source_type, p_source_id, p_source_line_id, v_expires, p_notes, auth.uid())
        returning * into v_row;
      exception when exclusion_violation then
        raise exception using errcode = 'WE002', message = format('Asset %s is already committed for an overlapping period', p_asset_id);
      end;
      return next v_row;
    end loop;
  else
    insert into public.inventory_reservations (equipment_id, warehouse_id, quantity, period, status, source_type, source_id, source_line_id, expires_at, notes, created_by)
    values (p_equipment_id, p_warehouse_id, p_quantity, v_period, p_status, p_source_type, p_source_id, p_source_line_id, v_expires, p_notes, auth.uid())
    returning * into v_row;
    return next v_row;
  end if;
  return;
end $$;

create or replace function public.confirm_reservations(p_source_type public.reservation_source, p_source_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform app.assert_permission('inventory.reservations.write', 'rental.orders.confirm', 'events.projects.write');
  update public.inventory_reservations
  set status = 'CONFIRMED', expires_at = null, updated_by = auth.uid()
  where source_type = p_source_type and source_id = p_source_id and status = 'HELD' and expires_at > now();
  get diagnostics n = row_count;
  -- Any expired hold means the stock may be gone: re-check by attempting to re-reserve.
  if exists (select 1 from public.inventory_reservations where source_type = p_source_type and source_id = p_source_id and status = 'HELD') then
    raise exception using errcode = 'WE001', message = 'Some holds expired before confirmation; re-check availability and reserve again';
  end if;
  return n;
end $$;

create or replace function public.release_reservations(p_source_type public.reservation_source, p_source_id uuid, p_reason text default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform app.assert_permission('inventory.reservations.write', 'rental.orders.cancel', 'rental.orders.confirm', 'events.projects.write');
  update public.inventory_reservations
  set status = 'RELEASED', released_at = now(), release_reason = p_reason, updated_by = auth.uid()
  where source_type = p_source_type and source_id = p_source_id and status in ('HELD','CONFIRMED');
  get diagnostics n = row_count;
  update public.inventory_allocations a set status = 'CANCELLED'
  from public.inventory_reservations r
  where a.reservation_id = r.id and r.source_type = p_source_type and r.source_id = p_source_id and a.status in ('ALLOCATED','PICKED');
  return n;
end $$;

create or replace function public.release_reservation(p_reservation_id uuid, p_reason text default null) returns public.inventory_reservations
language plpgsql security definer set search_path = public as $$
declare v public.inventory_reservations;
begin
  perform app.assert_permission('inventory.reservations.write', 'rental.orders.write', 'events.projects.write');
  update public.inventory_reservations
  set status = 'RELEASED', released_at = now(), release_reason = p_reason, updated_by = auth.uid()
  where id = p_reservation_id and status in ('HELD','CONFIRMED')
  returning * into v;
  if v.id is null then raise exception using errcode = 'WE003', message = 'Reservation is not releasable (not found or already fulfilled/released)'; end if;
  update public.inventory_allocations set status = 'CANCELLED' where reservation_id = v.id and status in ('ALLOCATED','PICKED');
  return v;
end $$;

-- Bind a physical asset to a serialized reservation row (pick time). Exclusion constraint guards overlap.
create or replace function public.assign_asset_to_reservation(p_reservation_id uuid, p_asset_id uuid) returns public.inventory_reservations
language plpgsql security definer set search_path = public as $$
declare r public.inventory_reservations; a public.inventory_assets;
begin
  perform app.assert_permission('inventory.reservations.write', 'inventory.checkouts.write', 'rental.orders.dispatch');
  select * into r from public.inventory_reservations where id = p_reservation_id for update;
  if r.id is null then perform app.not_found('Reservation', p_reservation_id); end if;
  if r.status not in ('HELD','CONFIRMED') then raise exception using errcode = 'WE003', message = 'Only HELD/CONFIRMED reservations can be assigned'; end if;
  select * into a from public.inventory_assets where id = p_asset_id;
  if a.id is null then perform app.not_found('Asset', p_asset_id); end if;
  if a.equipment_id <> r.equipment_id or a.warehouse_id <> r.warehouse_id then
    raise exception using errcode = 'WE002', message = 'Asset belongs to a different equipment or warehouse';
  end if;
  if a.status in ('LOST','RETIRED','DAMAGED') then raise exception using errcode = 'WE002', message = format('Asset %s is %s', a.asset_tag, a.status); end if;
  begin
    update public.inventory_reservations set asset_id = p_asset_id, updated_by = auth.uid() where id = p_reservation_id returning * into r;
  exception when exclusion_violation then
    raise exception using errcode = 'WE002', message = format('Asset %s is already committed for an overlapping period', a.asset_tag);
  end;
  return r;
end $$;

-- Expire stale holds (background job).
create or replace function public.expire_held_reservations() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform app.assert_permission('inventory.reservations.write');
  update public.inventory_reservations set status = 'EXPIRED', released_at = now(), release_reason = 'Hold expired'
  where status = 'HELD' and expires_at <= now();
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Physical operations: movements, checkouts, returns
-- ---------------------------------------------------------------------------
create or replace function public.record_inventory_movement(
  p_equipment_id uuid, p_warehouse_id uuid, p_movement_type public.movement_type, p_quantity int,
  p_asset_id uuid default null, p_reference_type text default null, p_reference_id uuid default null,
  p_unit_cost numeric default null, p_reason text default null, p_occurred_at timestamptz default now()
) returns public.inventory_movements
language plpgsql security definer set search_path = public as $$
declare m public.inventory_movements;
begin
  perform app.assert_permission('inventory.stock.write');
  if p_movement_type in ('CHECKOUT','RETURN','TRANSFER_IN','TRANSFER_OUT','MAINTENANCE_IN','MAINTENANCE_OUT') then
    raise exception using errcode = '22023', message = format('%s movements are created by their workflow functions, not directly', p_movement_type);
  end if;
  insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, unit_cost, reason, occurred_at, created_by)
  values (p_equipment_id, p_warehouse_id, p_asset_id, p_movement_type, p_quantity, p_reference_type, p_reference_id, p_unit_cost, p_reason, p_occurred_at, auth.uid())
  returning * into m;
  return m;
end $$;

-- Create (or reuse) a checkout header for a source.
create or replace function public.open_checkout(p_source_type public.reservation_source, p_source_id uuid, p_warehouse_id uuid, p_scheduled_at timestamptz default null, p_notes text default null)
returns public.equipment_checkouts
language plpgsql security definer set search_path = public as $$
declare c public.equipment_checkouts;
begin
  perform app.assert_permission('inventory.checkouts.write', 'rental.orders.dispatch', 'events.execution.write');
  select * into c from public.equipment_checkouts where source_type = p_source_type and source_id = p_source_id and warehouse_id = p_warehouse_id and status in ('DRAFT','PICKING') limit 1;
  if c.id is not null then return c; end if;
  insert into public.equipment_checkouts (checkout_number, source_type, source_id, warehouse_id, status, scheduled_at, notes, created_by)
  values (app.next_document_number('checkout', 'OUT'), p_source_type, p_source_id, p_warehouse_id, 'PICKING', p_scheduled_at, p_notes, auth.uid())
  returning * into c;
  return c;
end $$;

-- Check out units against a reservation: creates allocation + CHECKOUT movement, marks reservation FULFILLED.
create or replace function public.checkout_reservation(p_reservation_id uuid, p_quantity int default null, p_asset_id uuid default null, p_checkout_id uuid default null)
returns public.inventory_allocations
language plpgsql security definer set search_path = public as $$
declare
  r public.inventory_reservations; c public.equipment_checkouts; a public.inventory_allocations;
  v_qty int; v_asset uuid; v_hand int; v_already int;
begin
  perform app.assert_permission('inventory.checkouts.write', 'rental.orders.dispatch', 'events.execution.write');
  select * into r from public.inventory_reservations where id = p_reservation_id for update;
  if r.id is null then perform app.not_found('Reservation', p_reservation_id); end if;
  if r.status not in ('CONFIRMED','FULFILLED') then raise exception using errcode = 'WE003', message = format('Reservation must be CONFIRMED to check out (is %s)', r.status); end if;

  v_asset := coalesce(p_asset_id, r.asset_id);
  if r.asset_id is not null and v_asset <> r.asset_id then raise exception using errcode = 'WE002', message = 'Reservation is bound to a different asset'; end if;
  if v_asset is not null and r.asset_id is null then
    r := public.assign_asset_to_reservation(r.id, v_asset);
  end if;
  select coalesce(sum(quantity), 0) into v_already from public.inventory_allocations where reservation_id = r.id and status in ('ALLOCATED','PICKED','CHECKED_OUT','RETURNED');
  v_qty := coalesce(p_quantity, r.quantity - v_already);
  if v_qty <= 0 or v_already + v_qty > r.quantity then
    raise exception using errcode = 'WE001', message = format('Cannot check out %s units: reservation covers %s and %s are already allocated', v_qty, r.quantity, v_already);
  end if;
  if v_asset is not null then
    perform 1 from public.inventory_assets where id = v_asset and status = 'IN_STOCK';
    if not found then raise exception using errcode = 'WE002', message = 'Asset is not in stock'; end if;
  end if;
  select quantity_on_hand into v_hand from public.inventory_balances where equipment_id = r.equipment_id and warehouse_id = r.warehouse_id for update;
  if coalesce(v_hand, 0) < v_qty then
    raise exception using errcode = 'WE001', message = format('Only %s units physically on hand, cannot check out %s', coalesce(v_hand, 0), v_qty);
  end if;

  if p_checkout_id is not null then
    select * into c from public.equipment_checkouts where id = p_checkout_id;
  else
    c := public.open_checkout(r.source_type, r.source_id, r.warehouse_id);
  end if;

  insert into public.inventory_allocations (reservation_id, asset_id, quantity, status, checkout_id, allocated_by, checked_out_at)
  values (r.id, v_asset, v_qty, 'CHECKED_OUT', c.id, auth.uid(), now())
  returning * into a;

  insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, reason, created_by)
  values (r.equipment_id, r.warehouse_id, v_asset, 'CHECKOUT', v_qty, 'ALLOCATION', a.id, format('%s %s', r.source_type, r.source_id), auth.uid());

  update public.inventory_reservations set status = 'FULFILLED', updated_by = auth.uid() where id = r.id;
  return a;
end $$;

create or replace function public.complete_checkout(p_checkout_id uuid, p_received_by_name text default null, p_notes text default null)
returns public.equipment_checkouts
language plpgsql security definer set search_path = public as $$
declare c public.equipment_checkouts;
begin
  perform app.assert_permission('inventory.checkouts.write', 'rental.orders.dispatch', 'events.execution.write');
  update public.equipment_checkouts
  set status = 'COMPLETED', checked_out_at = coalesce(checked_out_at, now()), checked_out_by = coalesce(checked_out_by, auth.uid()),
      received_by_name = coalesce(p_received_by_name, received_by_name), notes = coalesce(p_notes, notes), updated_by = auth.uid()
  where id = p_checkout_id and status in ('DRAFT','PICKING') returning * into c;
  if c.id is null then raise exception using errcode = 'WE003', message = 'Checkout not found or already completed'; end if;
  return c;
end $$;

create or replace function public.open_return(p_source_type public.reservation_source, p_source_id uuid, p_warehouse_id uuid, p_returned_by_name text default null, p_notes text default null)
returns public.equipment_returns
language plpgsql security definer set search_path = public as $$
declare r public.equipment_returns;
begin
  perform app.assert_permission('inventory.checkouts.write', 'rental.orders.return', 'events.execution.write');
  select * into r from public.equipment_returns where source_type = p_source_type and source_id = p_source_id and warehouse_id = p_warehouse_id and status = 'OPEN' limit 1;
  if r.id is not null then return r; end if;
  insert into public.equipment_returns (return_number, source_type, source_id, warehouse_id, received_by, returned_by_name, notes, created_by)
  values (app.next_document_number('return', 'RET'), p_source_type, p_source_id, p_warehouse_id, auth.uid(), p_returned_by_name, p_notes, auth.uid())
  returning * into r;
  return r;
end $$;

-- Return units from an allocation with an inspection outcome. Damaged/missing units do not go back on hand.
create or replace function public.return_allocation(
  p_allocation_id uuid, p_return_id uuid, p_quantity_ok int, p_quantity_damaged int default 0, p_quantity_missing int default 0,
  p_condition public.asset_condition default null, p_damage_description text default null, p_repair_cost_estimate numeric default null,
  p_charge_to_customer boolean default false, p_charge_amount numeric default null, p_photos jsonb default '[]'::jsonb
) returns public.equipment_inspections
language plpgsql security definer set search_path = public as $$
declare
  a public.inventory_allocations; r public.inventory_reservations; ins public.equipment_inspections;
  v_total int := coalesce(p_quantity_ok,0) + coalesce(p_quantity_damaged,0) + coalesce(p_quantity_missing,0);
  v_result public.inspection_result;
begin
  perform app.assert_permission('inventory.checkouts.write', 'rental.orders.return', 'events.execution.write');
  select * into a from public.inventory_allocations where id = p_allocation_id for update;
  if a.id is null then perform app.not_found('Allocation', p_allocation_id); end if;
  if a.status <> 'CHECKED_OUT' then raise exception using errcode = 'WE003', message = format('Allocation is %s, not CHECKED_OUT', a.status); end if;
  if v_total <= 0 or a.quantity_returned + v_total > a.quantity then
    raise exception using errcode = 'WE001', message = format('Returning %s units but %s of %s remain out', v_total, a.quantity - a.quantity_returned, a.quantity);
  end if;
  select * into r from public.inventory_reservations where id = a.reservation_id;

  v_result := case when p_quantity_missing > 0 then 'MISSING' when p_quantity_damaged > 0 then 'DAMAGED' else 'OK' end;

  insert into public.equipment_inspections (return_id, allocation_id, equipment_id, asset_id, quantity_inspected, quantity_ok, quantity_damaged, quantity_missing, result, condition,
    damage_description, repair_cost_estimate, charge_to_customer, charge_amount, photos, inspected_by)
  values (p_return_id, a.id, r.equipment_id, a.asset_id, v_total, p_quantity_ok, p_quantity_damaged, p_quantity_missing, v_result, p_condition,
    p_damage_description, p_repair_cost_estimate, p_charge_to_customer, p_charge_amount, coalesce(p_photos, '[]'::jsonb), auth.uid())
  returning * into ins;

  -- Good units go back on hand.
  if p_quantity_ok > 0 then
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, reason, created_by)
    values (r.equipment_id, r.warehouse_id, a.asset_id, 'RETURN', p_quantity_ok, 'INSPECTION', ins.id, 'Returned in good condition', auth.uid());
  end if;
  -- Damaged units come back then go straight to maintenance (still owned).
  if p_quantity_damaged > 0 then
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, reason, created_by)
    values (r.equipment_id, r.warehouse_id, null, 'RETURN', p_quantity_damaged, 'INSPECTION', ins.id, 'Returned damaged', auth.uid());
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, reason, created_by)
    values (r.equipment_id, r.warehouse_id, a.asset_id, 'MAINTENANCE_OUT', p_quantity_damaged, 'INSPECTION', ins.id, 'Damaged on return', auth.uid());
    if a.asset_id is not null then
      update public.inventory_assets set status = 'DAMAGED', condition = coalesce(p_condition, 'DAMAGED') where id = a.asset_id;
    end if;
  end if;
  -- Missing units: a RETURN is never recorded; write off ownership.
  if p_quantity_missing > 0 then
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, reason, created_by)
    values (r.equipment_id, r.warehouse_id, a.asset_id, 'RETURN', p_quantity_missing, 'INSPECTION', ins.id, 'Missing on return (write-off follows)', auth.uid());
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, reason, created_by)
    values (r.equipment_id, r.warehouse_id, a.asset_id, 'WRITE_OFF', p_quantity_missing, 'INSPECTION', ins.id, 'Missing on return', auth.uid());
    if a.asset_id is not null then update public.inventory_assets set status = 'LOST' where id = a.asset_id; end if;
  end if;
  if a.asset_id is not null and p_quantity_ok > 0 then
    update public.inventory_assets set condition = coalesce(p_condition, condition), last_inspection_at = now() where id = a.asset_id;
  end if;

  update public.inventory_allocations
  set quantity_returned = quantity_returned + v_total, return_id = p_return_id,
      status = case when quantity_returned + v_total >= quantity then 'RETURNED'::public.allocation_status else status end,
      returned_at = case when quantity_returned + v_total >= quantity then now() else returned_at end
  where id = a.id;
  return ins;
end $$;

create or replace function public.close_return(p_return_id uuid, p_notes text default null) returns public.equipment_returns
language plpgsql security definer set search_path = public as $$
declare r public.equipment_returns;
begin
  perform app.assert_permission('inventory.checkouts.write', 'rental.orders.return', 'events.execution.write');
  update public.equipment_returns set status = 'CLOSED', notes = coalesce(p_notes, notes), updated_by = auth.uid()
  where id = p_return_id and status in ('OPEN','INSPECTED') returning * into r;
  if r.id is null then raise exception using errcode = 'WE003', message = 'Return not found or already closed'; end if;
  return r;
end $$;

-- ---------------------------------------------------------------------------
-- Transfers
-- ---------------------------------------------------------------------------
create or replace function public.ship_transfer(p_transfer_id uuid) returns public.inventory_transfers
language plpgsql security definer set search_path = public as $$
declare t public.inventory_transfers; it record;
begin
  perform app.assert_permission('inventory.stock.write');
  select * into t from public.inventory_transfers where id = p_transfer_id for update;
  if t.id is null then perform app.not_found('Transfer', p_transfer_id); end if;
  if t.status <> 'DRAFT' then raise exception using errcode = 'WE003', message = format('Transfer is %s', t.status); end if;
  for it in select * from public.inventory_transfer_items where transfer_id = t.id loop
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, counterpart_warehouse_id, reference_type, reference_id, created_by)
    values (it.equipment_id, t.from_warehouse_id, it.asset_id, 'TRANSFER_OUT', it.quantity, t.to_warehouse_id, 'TRANSFER', t.id, auth.uid());
  end loop;
  update public.inventory_transfers set status = 'IN_TRANSIT', shipped_at = now(), updated_by = auth.uid() where id = t.id returning * into t;
  return t;
end $$;

create or replace function public.receive_transfer(p_transfer_id uuid) returns public.inventory_transfers
language plpgsql security definer set search_path = public as $$
declare t public.inventory_transfers; it record;
begin
  perform app.assert_permission('inventory.stock.write');
  select * into t from public.inventory_transfers where id = p_transfer_id for update;
  if t.id is null then perform app.not_found('Transfer', p_transfer_id); end if;
  if t.status <> 'IN_TRANSIT' then raise exception using errcode = 'WE003', message = format('Transfer is %s', t.status); end if;
  for it in select * from public.inventory_transfer_items where transfer_id = t.id loop
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, counterpart_warehouse_id, reference_type, reference_id, created_by)
    values (it.equipment_id, t.to_warehouse_id, it.asset_id, 'TRANSFER_IN', it.quantity, t.from_warehouse_id, 'TRANSFER', t.id, auth.uid());
  end loop;
  update public.inventory_transfers set status = 'RECEIVED', received_at = now(), updated_by = auth.uid() where id = t.id returning * into t;
  return t;
end $$;

-- ---------------------------------------------------------------------------
-- Maintenance: blocks availability through a MAINTENANCE reservation.
-- ---------------------------------------------------------------------------
create or replace function public.schedule_maintenance(
  p_equipment_id uuid, p_warehouse_id uuid, p_period tstzrange, p_kind public.maintenance_kind default 'PREVENTIVE',
  p_asset_id uuid default null, p_quantity int default 1, p_description text default null, p_supplier_id uuid default null
) returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare m public.equipment_maintenance_records; r public.inventory_reservations;
begin
  perform app.assert_permission('inventory.maintenance.write');
  insert into public.equipment_maintenance_records (equipment_id, asset_id, warehouse_id, quantity, kind, scheduled_period, description, supplier_id, created_by)
  values (p_equipment_id, p_asset_id, p_warehouse_id, p_quantity, p_kind, tstzrange(lower(p_period), upper(p_period), '[)'), p_description, p_supplier_id, auth.uid())
  returning * into m;
  select * into r from public.reserve_inventory(p_equipment_id, p_warehouse_id, p_period, p_quantity, 'MAINTENANCE', m.id, null, 'CONFIRMED', null, p_asset_id, 'Maintenance block') limit 1;
  update public.equipment_maintenance_records set reservation_id = r.id where id = m.id returning * into m;
  return m;
end $$;

create or replace function public.start_maintenance(p_id uuid) returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare m public.equipment_maintenance_records;
begin
  perform app.assert_permission('inventory.maintenance.write');
  select * into m from public.equipment_maintenance_records where id = p_id for update;
  if m.id is null then perform app.not_found('Maintenance', p_id); end if;
  if m.status <> 'SCHEDULED' then raise exception using errcode = 'WE003', message = format('Maintenance is %s', m.status); end if;
  insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, created_by)
  values (m.equipment_id, m.warehouse_id, m.asset_id, 'MAINTENANCE_OUT', m.quantity, 'MAINTENANCE', m.id, auth.uid());
  update public.equipment_maintenance_records set status = 'IN_PROGRESS', started_at = now(), updated_by = auth.uid() where id = m.id returning * into m;
  return m;
end $$;

create or replace function public.complete_maintenance(p_id uuid, p_outcome text default null, p_cost numeric default null, p_condition public.asset_condition default null)
returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare m public.equipment_maintenance_records;
begin
  perform app.assert_permission('inventory.maintenance.write');
  select * into m from public.equipment_maintenance_records where id = p_id for update;
  if m.id is null then perform app.not_found('Maintenance', p_id); end if;
  if m.status not in ('SCHEDULED','IN_PROGRESS') then raise exception using errcode = 'WE003', message = format('Maintenance is %s', m.status); end if;
  if m.status = 'IN_PROGRESS' then
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, created_by)
    values (m.equipment_id, m.warehouse_id, m.asset_id, 'MAINTENANCE_IN', m.quantity, 'MAINTENANCE', m.id, auth.uid());
  end if;
  if m.asset_id is not null then
    update public.inventory_assets set status = 'IN_STOCK', condition = coalesce(p_condition, condition), last_inspection_at = now() where id = m.asset_id;
  end if;
  update public.equipment_maintenance_records
  set status = 'COMPLETED', completed_at = now(), outcome = p_outcome, cost = coalesce(p_cost, cost), updated_by = auth.uid()
  where id = m.id returning * into m;
  if m.reservation_id is not null then
    update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = 'Maintenance completed' where id = m.reservation_id and status in ('HELD','CONFIRMED');
  end if;
  return m;
end $$;

create or replace function public.cancel_maintenance(p_id uuid) returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare m public.equipment_maintenance_records;
begin
  perform app.assert_permission('inventory.maintenance.write');
  update public.equipment_maintenance_records set status = 'CANCELLED', updated_by = auth.uid() where id = p_id and status = 'SCHEDULED' returning * into m;
  if m.id is null then raise exception using errcode = 'WE003', message = 'Only scheduled maintenance can be cancelled'; end if;
  if m.reservation_id is not null then
    update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = 'Maintenance cancelled' where id = m.reservation_id and status in ('HELD','CONFIRMED');
  end if;
  return m;
end $$;

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------
create or replace view public.equipment_stock_summary with (security_invoker = true) as
select e.id as equipment_id, e.sku, e.name, e.tracking_type, e.category_id,
       coalesce(sum(b.quantity_total), 0)::int as quantity_total,
       coalesce(sum(b.quantity_on_hand), 0)::int as quantity_on_hand,
       coalesce(sum(b.quantity_total) filter (where w.is_default), 0)::int as quantity_total_default_warehouse
from public.equipment e
left join public.inventory_balances b on b.equipment_id = e.id
left join public.warehouses w on w.id = b.warehouse_id
group by e.id;

-- ---------------------------------------------------------------------------
-- RLS & function privileges
-- ---------------------------------------------------------------------------
select app.apply_rls('public.warehouses', 'inventory.warehouses.read', 'inventory.warehouses.write');
select app.apply_rls('public.warehouse_locations', 'inventory.warehouses.read', 'inventory.warehouses.write');
select app.apply_rls('public.inventory_assets', 'inventory.stock.read', 'inventory.stock.write');
select app.apply_rls('public.inventory_balances', 'inventory.stock.read', 'inventory.stock.write');
select app.apply_rls('public.inventory_movements', 'inventory.stock.read', 'inventory.stock.write');
select app.apply_rls('public.inventory_reservations', 'inventory.reservations.read', 'inventory.reservations.write');
select app.apply_rls('public.inventory_allocations', 'inventory.reservations.read', 'inventory.checkouts.write');
select app.apply_rls('public.equipment_checkouts', 'inventory.stock.read', 'inventory.checkouts.write');
select app.apply_rls('public.equipment_returns', 'inventory.stock.read', 'inventory.checkouts.write');
select app.apply_rls('public.equipment_inspections', 'inventory.stock.read', 'inventory.checkouts.write');
select app.apply_rls('public.inventory_transfers', 'inventory.stock.read', 'inventory.stock.write');
select app.apply_rls('public.inventory_transfer_items', 'inventory.stock.read', 'inventory.stock.write');
select app.apply_rls('public.equipment_maintenance_records', 'inventory.maintenance.read', 'inventory.maintenance.write');

-- Everyone with stock/reservation visibility may read warehouses (needed for pickers).
create policy p_select_any_inventory on public.warehouses for select to authenticated
  using (app.has_any_permission('inventory.stock.read','inventory.reservations.read','rental.orders.read','events.projects.read','catalog.equipment.read'));

do $$
declare f text;
begin
  foreach f in array array[
    'public.check_availability(uuid,uuid,tstzrange,uuid)', 'public.check_availability_many(jsonb,uuid)', 'public.availability_calendar(uuid,uuid,date,date)',
    'public.reserve_inventory(uuid,uuid,tstzrange,int,public.reservation_source,uuid,uuid,public.reservation_status,int,uuid,text)',
    'public.confirm_reservations(public.reservation_source,uuid)', 'public.release_reservations(public.reservation_source,uuid,text)',
    'public.release_reservation(uuid,text)', 'public.assign_asset_to_reservation(uuid,uuid)', 'public.expire_held_reservations()',
    'public.record_inventory_movement(uuid,uuid,public.movement_type,int,uuid,text,uuid,numeric,text,timestamptz)',
    'public.open_checkout(public.reservation_source,uuid,uuid,timestamptz,text)', 'public.checkout_reservation(uuid,int,uuid,uuid)', 'public.complete_checkout(uuid,text,text)',
    'public.open_return(public.reservation_source,uuid,uuid,text,text)',
    'public.return_allocation(uuid,uuid,int,int,int,public.asset_condition,text,numeric,boolean,numeric,jsonb)', 'public.close_return(uuid,text)',
    'public.ship_transfer(uuid)', 'public.receive_transfer(uuid)',
    'public.schedule_maintenance(uuid,uuid,tstzrange,public.maintenance_kind,uuid,int,text,uuid)', 'public.start_maintenance(uuid)',
    'public.complete_maintenance(uuid,text,numeric,public.asset_condition)', 'public.cancel_maintenance(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
