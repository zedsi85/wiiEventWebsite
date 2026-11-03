-- ============================================================================
-- 0011 LOGISTICS
-- vehicles, drivers, deliveries, delivery_items, delivery_routes,
-- delivery_checklists, delivery_incidents. Vehicle and driver double-booking
-- is prevented with exclusion constraints on the scheduled window.
-- ============================================================================

do $$ begin create type public.delivery_kind as enum ('DELIVERY','PICKUP','TRANSFER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.delivery_status as enum ('PLANNED','LOADING','IN_TRANSIT','DELIVERED','RETURNING','RETURNED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.vehicle_status as enum ('AVAILABLE','IN_USE','MAINTENANCE','RETIRED'); exception when duplicate_object then null; end $$;

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  plate_number text not null unique,
  vehicle_type text not null default 'VAN' check (vehicle_type in ('VAN','TRUCK','CAR','TRAILER','PICKUP')),
  capacity_kg numeric(10,2),
  capacity_m3 numeric(8,2),
  status public.vehicle_status not null default 'AVAILABLE',
  insurance_until date,
  inspection_until date,
  odometer_km int,
  is_active boolean not null default true,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  staff_type public.staff_type not null,
  staff_id uuid not null,
  license_number text,
  license_categories text[] not null default '{}',
  license_until date,
  phone text,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (staff_id)
);
drop trigger if exists trg_staff_exists on public.drivers; create trigger trg_staff_exists before insert or update on public.drivers for each row execute function app.assert_staff_exists();

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  delivery_number text not null unique,
  kind public.delivery_kind not null default 'DELIVERY',
  status public.delivery_status not null default 'PLANNED',
  rental_order_id uuid references public.rental_orders (id) on delete set null,
  event_project_id uuid references public.event_projects (id) on delete set null,
  transfer_id uuid references public.inventory_transfers (id) on delete set null,
  warehouse_id uuid references public.warehouses (id) on delete set null,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  driver_id uuid references public.drivers (id) on delete set null,
  scheduled_window tstzrange not null check (lower(scheduled_window) < upper(scheduled_window)),
  address jsonb,
  contact_name text,
  contact_phone text,
  departed_at timestamptz,
  arrived_at timestamptz,
  completed_at timestamptz,
  signature_path text,
  proof_photos jsonb not null default '[]'::jsonb,
  checkout_id uuid references public.equipment_checkouts (id) on delete set null,
  return_id uuid references public.equipment_returns (id) on delete set null,
  distance_km numeric(8,2),
  cost numeric(14,3) not null default 0,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deliveries_vehicle_no_overlap exclude using gist (vehicle_id with =, scheduled_window with &&) where (vehicle_id is not null and status in ('PLANNED','LOADING','IN_TRANSIT','DELIVERED','RETURNING')),
  constraint deliveries_driver_no_overlap exclude using gist (driver_id with =, scheduled_window with &&) where (driver_id is not null and status in ('PLANNED','LOADING','IN_TRANSIT','DELIVERED','RETURNING'))
);
create index if not exists deliveries_status_idx on public.deliveries (status);
create index if not exists deliveries_window_gist on public.deliveries using gist (scheduled_window);
create index if not exists deliveries_order_idx on public.deliveries (rental_order_id);
create index if not exists deliveries_project_idx on public.deliveries (event_project_id);

create table if not exists public.delivery_items (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries (id) on delete cascade,
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  asset_id uuid references public.inventory_assets (id) on delete set null,
  quantity int not null check (quantity > 0),
  loaded boolean not null default false,
  delivered boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists delivery_items_delivery_idx on public.delivery_items (delivery_id);

create table if not exists public.delivery_routes (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries (id) on delete cascade,
  sequence int not null default 1,
  stop_label text not null,
  address jsonb,
  planned_at timestamptz,
  arrived_at timestamptz,
  departed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (delivery_id, sequence)
);

create table if not exists public.delivery_checklists (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries (id) on delete cascade,
  stage text not null default 'LOADING' check (stage in ('LOADING','DEPARTURE','ARRIVAL','HANDOVER','RETURN')),
  label text not null,
  is_done boolean not null default false,
  done_by uuid references public.profiles (id) on delete set null,
  done_at timestamptz,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists delivery_checklists_delivery_idx on public.delivery_checklists (delivery_id, sort_order);

create table if not exists public.delivery_incidents (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries (id) on delete cascade,
  severity public.incident_severity not null default 'MEDIUM',
  title text not null,
  description text,
  occurred_at timestamptz not null default now(),
  reported_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

select app.attach_standard_triggers(t) from unnest(array[
  'public.vehicles','public.drivers','public.deliveries','public.delivery_items','public.delivery_routes','public.delivery_checklists','public.delivery_incidents']::regclass[]) t;
select app.attach_audit(t) from unnest(array['public.vehicles','public.deliveries']::regclass[]) t;

create or replace function app.number_delivery() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.delivery_number is null or new.delivery_number = '' then new.delivery_number := app.next_document_number('delivery'); end if; return new; end $$;
drop trigger if exists trg_number on public.deliveries; create trigger trg_number before insert on public.deliveries for each row execute function app.number_delivery();

create or replace function app.check_delivery_transition() returns trigger
language plpgsql as $$
declare ok boolean;
begin
  if new.status = old.status then return new; end if;
  ok := case old.status
    when 'PLANNED' then new.status in ('LOADING','CANCELLED')
    when 'LOADING' then new.status in ('IN_TRANSIT','CANCELLED')
    when 'IN_TRANSIT' then new.status in ('DELIVERED','RETURNING')
    when 'DELIVERED' then new.status in ('RETURNING','RETURNED')
    when 'RETURNING' then new.status in ('RETURNED')
    else false end;
  if not ok then raise exception using errcode = 'WE003', message = format('Cannot move delivery from %s to %s', old.status, new.status); end if;
  case new.status
    when 'IN_TRANSIT' then new.departed_at := coalesce(new.departed_at, now());
    when 'DELIVERED' then new.arrived_at := coalesce(new.arrived_at, now());
    when 'RETURNED' then new.completed_at := coalesce(new.completed_at, now());
    else null;
  end case;
  return new;
end $$;
drop trigger if exists trg_transition on public.deliveries;
create trigger trg_transition before update of status on public.deliveries for each row execute function app.check_delivery_transition();

-- Build a delivery (with items + standard checklist) for a rental order or an event project.
create or replace function public.plan_delivery(
  p_kind public.delivery_kind, p_window tstzrange, p_rental_order_id uuid default null, p_event_project_id uuid default null,
  p_vehicle_id uuid default null, p_driver_id uuid default null, p_address jsonb default null, p_contact_name text default null, p_contact_phone text default null, p_notes text default null
) returns public.deliveries
language plpgsql security definer set search_path = public as $$
declare d public.deliveries; wh uuid; o public.rental_orders; p public.event_projects;
begin
  perform app.assert_permission('logistics.deliveries.write');
  if p_rental_order_id is null and p_event_project_id is null then raise exception using errcode = '22023', message = 'A rental order or an event project is required'; end if;
  if p_rental_order_id is not null then select * into o from public.rental_orders where id = p_rental_order_id; wh := o.warehouse_id; end if;
  if p_event_project_id is not null then select * into p from public.event_projects where id = p_event_project_id; wh := coalesce(p.warehouse_id, wh); end if;
  begin
    insert into public.deliveries (kind, rental_order_id, event_project_id, warehouse_id, vehicle_id, driver_id, scheduled_window, address, contact_name, contact_phone, notes, created_by)
    values (p_kind, p_rental_order_id, p_event_project_id, wh, p_vehicle_id, p_driver_id, tstzrange(lower(p_window), upper(p_window), '[)'),
      coalesce(p_address, o.delivery_address, p.venue_address), p_contact_name, p_contact_phone, p_notes, auth.uid())
    returning * into d;
  exception when exclusion_violation then
    raise exception using errcode = 'WE005', message = 'Vehicle or driver is already scheduled for an overlapping window';
  end;
  if p_rental_order_id is not null then
    insert into public.delivery_items (delivery_id, equipment_id, quantity)
    select d.id, equipment_id, ceil(quantity)::int from public.rental_order_items where order_id = p_rental_order_id and equipment_id is not null;
    insert into public.rental_deliveries (order_id, kind, delivery_id, scheduled_at, address, contact_name, contact_phone, created_by)
    values (p_rental_order_id, case p_kind when 'PICKUP' then 'RETURN_PICKUP' else 'DELIVERY' end, d.id, lower(p_window), d.address, p_contact_name, p_contact_phone, auth.uid());
  elsif p_event_project_id is not null then
    insert into public.delivery_items (delivery_id, equipment_id, quantity)
    select d.id, equipment_id, quantity from public.event_equipment_requirements where project_id = p_event_project_id and status <> 'CANCELLED';
  end if;
  insert into public.delivery_checklists (delivery_id, stage, label, sort_order) values
    (d.id, 'LOADING', 'All items counted against the pick list', 1), (d.id, 'LOADING', 'Fragile items secured and padded', 2), (d.id, 'DEPARTURE', 'Delivery note and documents on board', 3),
    (d.id, 'ARRIVAL', 'Items unloaded and counted with the customer', 4), (d.id, 'HANDOVER', 'Delivery note signed / photo proof taken', 5), (d.id, 'RETURN', 'Vehicle unloaded at warehouse', 6);
  return d;
end $$;

create or replace function public.transition_delivery(p_id uuid, p_status public.delivery_status) returns public.deliveries
language plpgsql security definer set search_path = public as $$
declare d public.deliveries;
begin
  perform app.assert_permission('logistics.deliveries.write');
  update public.deliveries set status = p_status, updated_by = auth.uid() where id = p_id returning * into d;
  if d.id is null then perform app.not_found('Delivery', p_id); end if;
  if p_status = 'DELIVERED' and d.rental_order_id is not null then
    update public.rental_deliveries set status = 'DONE', completed_at = now() where delivery_id = d.id;
  end if;
  if p_status = 'CANCELLED' and d.rental_order_id is not null then
    update public.rental_deliveries set status = 'CANCELLED' where delivery_id = d.id;
  end if;
  return d;
end $$;

select app.apply_rls('public.vehicles', 'logistics.vehicles.read', 'logistics.vehicles.write');
select app.apply_rls('public.drivers', 'logistics.vehicles.read', 'logistics.vehicles.write');
select app.apply_rls('public.deliveries', 'logistics.deliveries.read', 'logistics.deliveries.write');
select app.apply_rls('public.delivery_items', 'logistics.deliveries.read', 'logistics.deliveries.write');
select app.apply_rls('public.delivery_routes', 'logistics.deliveries.read', 'logistics.deliveries.write');
select app.apply_rls('public.delivery_checklists', 'logistics.deliveries.read', 'logistics.deliveries.write');
select app.apply_rls('public.delivery_incidents', 'logistics.deliveries.read', 'logistics.deliveries.write');

-- Deferred foreign keys
alter table public.rental_deliveries drop constraint if exists rental_deliveries_delivery_fk;
alter table public.rental_deliveries add constraint rental_deliveries_delivery_fk foreign key (delivery_id) references public.deliveries (id) on delete set null;
alter table public.equipment_checkouts drop constraint if exists equipment_checkouts_delivery_fk;
alter table public.equipment_checkouts add constraint equipment_checkouts_delivery_fk foreign key (delivery_id) references public.deliveries (id) on delete set null;

do $$
declare f text;
begin
  foreach f in array array['public.plan_delivery(public.delivery_kind,tstzrange,uuid,uuid,uuid,uuid,jsonb,text,text,text)', 'public.transition_delivery(uuid,public.delivery_status)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
