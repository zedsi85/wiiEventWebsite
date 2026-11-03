-- ============================================================================
-- 0007 RENTAL MANAGEMENT
-- rental_requests(+items), rental_quotations(+items), rental_orders(+items),
-- rental_deliveries, rental_returns, rental_deposits, rental_incidents,
-- workflow functions (submit request → quotation → order → confirm/reserve →
-- pick list → dispatch → return → close).
-- ============================================================================

do $$ begin create type public.rental_request_kind as enum ('BOOKING','QUOTATION'); exception when duplicate_object then null; end $$;
do $$ begin create type public.rental_request_status as enum ('NEW','REVIEWING','QUOTED','CONVERTED','DECLINED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.request_source as enum ('WEBSITE','PHONE','EMAIL','WALK_IN','ADMIN','PARTNER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.rental_order_status as enum ('DRAFT','PENDING_APPROVAL','PENDING_PAYMENT','CONFIRMED','PREPARING','DISPATCHED','ACTIVE','RETURN_PENDING','COMPLETED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.rental_incident_type as enum ('DAMAGE','LOSS','LATE_RETURN','MISSING_ITEM','MALFUNCTION','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.incident_severity as enum ('LOW','MEDIUM','HIGH','CRITICAL'); exception when duplicate_object then null; end $$;
do $$ begin create type public.deposit_status as enum ('PENDING','HELD','PARTIALLY_RETAINED','RETAINED','REFUNDED','WAIVED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.rental_delivery_kind as enum ('DELIVERY','CUSTOMER_PICKUP','RETURN_PICKUP','CUSTOMER_RETURN'); exception when duplicate_object then null; end $$;
do $$ begin create type public.rental_return_status as enum ('SCHEDULED','RECEIVED','INSPECTED','CLOSED'); exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Requests (website bookings & quotation requests)
-- ---------------------------------------------------------------------------
create table if not exists public.rental_requests (
  id uuid primary key default gen_random_uuid(),
  request_number text not null unique,
  kind public.rental_request_kind not null default 'BOOKING',
  status public.rental_request_status not null default 'NEW',
  source public.request_source not null default 'WEBSITE',
  customer_id uuid references public.customers (id) on delete set null,
  lead_id uuid references public.leads (id) on delete set null,
  contact_name text not null,
  contact_email extensions.citext,
  contact_phone text,
  company_name text,
  customer_type public.customer_type,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  delivery_required boolean not null default false,
  delivery_address jsonb,
  venue_name text,
  event_type text,
  notes text,
  internal_notes text,
  currency text not null default 'TND',
  estimated_subtotal numeric(14,3) not null default 0,
  estimated_total numeric(14,3) not null default 0,
  assigned_to uuid references public.profiles (id) on delete set null,
  converted_quotation_id uuid,
  converted_order_id uuid,
  declined_reason text,
  idempotency_key text unique,
  ip_address text,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (contact_email is not null or contact_phone is not null)
);
create index if not exists rental_requests_status_idx on public.rental_requests (status, created_at desc);
create index if not exists rental_requests_customer_idx on public.rental_requests (customer_id);
create index if not exists rental_requests_period_idx on public.rental_requests (starts_at, ends_at);

create table if not exists public.rental_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.rental_requests (id) on delete cascade,
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  quantity int not null check (quantity > 0),
  days int not null default 1,
  unit_period_price numeric(14,3) not null default 0,
  line_total numeric(14,3) not null default 0,
  availability_ok boolean,
  notes text,
  sort_order int not null default 0
);
create index if not exists rental_request_items_request_idx on public.rental_request_items (request_id);

-- ---------------------------------------------------------------------------
-- Quotations
-- ---------------------------------------------------------------------------
create table if not exists public.rental_quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_number text not null unique,
  request_id uuid references public.rental_requests (id) on delete set null,
  customer_id uuid not null references public.customers (id) on delete restrict,
  contact_id uuid references public.customer_contacts (id) on delete set null,
  status public.quotation_status not null default 'DRAFT',
  version int not null default 1,
  supersedes_id uuid references public.rental_quotations (id) on delete set null,
  currency text not null default 'TND',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  warehouse_id uuid references public.warehouses (id) on delete set null,
  delivery_required boolean not null default false,
  delivery_address jsonb,
  subtotal numeric(14,3) not null default 0,
  discount_total numeric(14,3) not null default 0,
  net_total numeric(14,3) not null default 0,
  tax_total numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  deposit_amount numeric(14,3) not null default 0 check (deposit_amount >= 0),
  valid_until date,
  payment_terms text,
  terms_and_conditions text,
  notes text,
  internal_notes text,
  sent_at timestamptz,
  sent_to_email text,
  accepted_at timestamptz,
  accepted_by_name text,
  acceptance_method public.acceptance_method,
  acceptance_recorded_by uuid references public.profiles (id) on delete set null,
  rejected_at timestamptz,
  rejection_reason text,
  document_id uuid,
  converted_order_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists rental_quotations_customer_idx on public.rental_quotations (customer_id, created_at desc);
create index if not exists rental_quotations_status_idx on public.rental_quotations (status, created_at desc);

create table if not exists public.rental_quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.rental_quotations (id) on delete cascade,
  equipment_id uuid references public.equipment (id) on delete restrict,
  description text not null,
  quantity numeric(12,2) not null check (quantity > 0),
  days int not null default 1 check (days >= 1),
  daily_rate numeric(14,3),
  unit_price numeric(14,3) not null default 0 check (unit_price >= 0),
  discount_percent numeric(6,2) not null default 0 check (discount_percent between 0 and 100),
  discount_amount numeric(14,3) not null default 0 check (discount_amount >= 0),
  tax_rate_id uuid references public.tax_rates (id) on delete set null,
  tax_rate_percent numeric(6,3) not null default 0,
  gross numeric(14,3) not null default 0,
  discount numeric(14,3) not null default 0,
  net numeric(14,3) not null default 0,
  tax numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  is_optional boolean not null default false,
  sort_order int not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rental_quotation_items_quotation_idx on public.rental_quotation_items (quotation_id, sort_order);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------
create table if not exists public.rental_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  quotation_id uuid references public.rental_quotations (id) on delete set null,
  request_id uuid references public.rental_requests (id) on delete set null,
  customer_id uuid not null references public.customers (id) on delete restrict,
  contact_id uuid references public.customer_contacts (id) on delete set null,
  status public.rental_order_status not null default 'DRAFT',
  currency text not null default 'TND',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  delivery_required boolean not null default false,
  delivery_address jsonb,
  subtotal numeric(14,3) not null default 0,
  discount_total numeric(14,3) not null default 0,
  net_total numeric(14,3) not null default 0,
  tax_total numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  deposit_required numeric(14,3) not null default 0 check (deposit_required >= 0),
  deposit_status public.deposit_status not null default 'PENDING',
  payment_terms text,
  terms_and_conditions text,
  notes text,
  internal_notes text,
  owner_id uuid references public.profiles (id) on delete set null,
  confirmed_at timestamptz,
  confirmed_by uuid references public.profiles (id) on delete set null,
  dispatched_at timestamptz,
  activated_at timestamptz,
  return_due_at timestamptz,
  returned_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  pick_list_document_id uuid,
  final_invoice_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists rental_orders_customer_idx on public.rental_orders (customer_id, created_at desc);
create index if not exists rental_orders_status_idx on public.rental_orders (status, starts_at);
create index if not exists rental_orders_period_idx on public.rental_orders (starts_at, ends_at);
create index if not exists rental_orders_owner_idx on public.rental_orders (owner_id);

create table if not exists public.rental_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.rental_orders (id) on delete cascade,
  quotation_item_id uuid references public.rental_quotation_items (id) on delete set null,
  equipment_id uuid references public.equipment (id) on delete restrict,
  description text not null,
  quantity numeric(12,2) not null check (quantity > 0),
  days int not null default 1 check (days >= 1),
  daily_rate numeric(14,3),
  unit_price numeric(14,3) not null default 0 check (unit_price >= 0),
  discount_percent numeric(6,2) not null default 0 check (discount_percent between 0 and 100),
  discount_amount numeric(14,3) not null default 0 check (discount_amount >= 0),
  tax_rate_id uuid references public.tax_rates (id) on delete set null,
  tax_rate_percent numeric(6,3) not null default 0,
  gross numeric(14,3) not null default 0,
  discount numeric(14,3) not null default 0,
  net numeric(14,3) not null default 0,
  tax numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  reserved_quantity int not null default 0,
  dispatched_quantity int not null default 0,
  returned_quantity int not null default 0,
  sort_order int not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rental_order_items_order_idx on public.rental_order_items (order_id, sort_order);
create index if not exists rental_order_items_equipment_idx on public.rental_order_items (equipment_id);

create table if not exists public.rental_deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.rental_orders (id) on delete cascade,
  kind public.rental_delivery_kind not null default 'DELIVERY',
  delivery_id uuid,
  scheduled_at timestamptz,
  address jsonb,
  contact_name text,
  contact_phone text,
  status text not null default 'PLANNED' check (status in ('PLANNED','IN_PROGRESS','DONE','CANCELLED')),
  completed_at timestamptz,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rental_deliveries_order_idx on public.rental_deliveries (order_id);

create table if not exists public.rental_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.rental_orders (id) on delete cascade,
  equipment_return_id uuid references public.equipment_returns (id) on delete set null,
  status public.rental_return_status not null default 'SCHEDULED',
  scheduled_at timestamptz,
  received_at timestamptz,
  late_days int not null default 0 check (late_days >= 0),
  late_fee numeric(14,3) not null default 0 check (late_fee >= 0),
  damage_charges numeric(14,3) not null default 0 check (damage_charges >= 0),
  missing_charges numeric(14,3) not null default 0 check (missing_charges >= 0),
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rental_returns_order_idx on public.rental_returns (order_id);

create table if not exists public.rental_deposits (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.rental_orders (id) on delete cascade,
  amount numeric(14,3) not null check (amount >= 0),
  currency text not null default 'TND',
  status public.deposit_status not null default 'PENDING',
  method text,
  received_at timestamptz,
  payment_id uuid,
  retained_amount numeric(14,3) not null default 0 check (retained_amount >= 0),
  refunded_amount numeric(14,3) not null default 0 check (refunded_amount >= 0),
  refund_payment_id uuid,
  settled_at timestamptz,
  reason text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (retained_amount + refunded_amount <= amount)
);
create index if not exists rental_deposits_order_idx on public.rental_deposits (order_id);

create table if not exists public.rental_incidents (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.rental_orders (id) on delete cascade,
  order_item_id uuid references public.rental_order_items (id) on delete set null,
  inspection_id uuid references public.equipment_inspections (id) on delete set null,
  type public.rental_incident_type not null,
  severity public.incident_severity not null default 'MEDIUM',
  title text not null,
  description text,
  quantity int check (quantity is null or quantity > 0),
  charge_amount numeric(14,3) not null default 0 check (charge_amount >= 0),
  charge_to_customer boolean not null default false,
  invoiced boolean not null default false,
  resolved_at timestamptz,
  resolution text,
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rental_incidents_order_idx on public.rental_incidents (order_id);

select app.attach_standard_triggers(t) from unnest(array[
  'public.rental_requests','public.rental_quotations','public.rental_quotation_items','public.rental_orders','public.rental_order_items',
  'public.rental_deliveries','public.rental_returns','public.rental_deposits','public.rental_incidents']::regclass[]) t;
select app.attach_audit(t) from unnest(array[
  'public.rental_requests','public.rental_quotations','public.rental_quotation_items','public.rental_orders','public.rental_order_items','public.rental_deposits','public.rental_incidents']::regclass[]) t;

-- ---------------------------------------------------------------------------
-- Numbering
-- ---------------------------------------------------------------------------
create or replace function app.assign_number_generic() returns trigger
language plpgsql security definer set search_path = public as $$
declare col text := tg_argv[0]; kind text := tg_argv[1]; prefix text := tg_argv[2]; cur text;
begin
  execute format('select ($1).%I', col) into cur using new;
  if cur is null or cur = '' then
    new := new #= hstore(col, app.next_document_number(kind, prefix));
  end if;
  return new;
end $$;
-- hstore is not guaranteed; use explicit per-table triggers instead.
drop function if exists app.assign_number_generic();

create or replace function app.number_rental_request() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.request_number is null or new.request_number = '' then new.request_number := app.next_document_number('rental_request'); end if; return new; end $$;
create or replace function app.number_rental_quotation() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.quotation_number is null or new.quotation_number = '' then new.quotation_number := app.next_document_number('quotation'); end if; return new; end $$;
create or replace function app.number_rental_order() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.order_number is null or new.order_number = '' then new.order_number := app.next_document_number('rental_order'); end if; return new; end $$;
drop trigger if exists trg_number on public.rental_requests; create trigger trg_number before insert on public.rental_requests for each row execute function app.number_rental_request();
drop trigger if exists trg_number on public.rental_quotations; create trigger trg_number before insert on public.rental_quotations for each row execute function app.number_rental_quotation();
drop trigger if exists trg_number on public.rental_orders; create trigger trg_number before insert on public.rental_orders for each row execute function app.number_rental_order();

-- ---------------------------------------------------------------------------
-- Line & header totals (trigger-maintained, exact)
-- ---------------------------------------------------------------------------
create or replace function app.compute_rental_line() returns trigger
language plpgsql as $$
declare t app.line_totals; scale int;
begin
  if new.tax_rate_id is not null then
    select rate_percent into new.tax_rate_percent from public.tax_rates where id = new.tax_rate_id;
  end if;
  scale := 3;
  t := app.compute_line(new.quantity, new.unit_price, new.discount_percent, new.discount_amount, new.tax_rate_percent, scale);
  new.gross := t.gross; new.discount := t.discount; new.net := t.net; new.tax := t.tax; new.total := t.total;
  return new;
end $$;

create or replace function app.recompute_rental_quotation_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare qid uuid := coalesce(new.quotation_id, old.quotation_id);
begin
  update public.rental_quotations q set
    subtotal = s.subtotal, discount_total = s.discount, net_total = s.net, tax_total = s.tax, total = s.total
  from (select coalesce(sum(gross),0) subtotal, coalesce(sum(discount),0) discount, coalesce(sum(net),0) net, coalesce(sum(tax),0) tax, coalesce(sum(total),0) total
        from public.rental_quotation_items where quotation_id = qid and not is_optional) s
  where q.id = qid;
  return null;
end $$;

create or replace function app.recompute_rental_order_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare oid uuid := coalesce(new.order_id, old.order_id);
begin
  update public.rental_orders o set
    subtotal = s.subtotal, discount_total = s.discount, net_total = s.net, tax_total = s.tax, total = s.total
  from (select coalesce(sum(gross),0) subtotal, coalesce(sum(discount),0) discount, coalesce(sum(net),0) net, coalesce(sum(tax),0) tax, coalesce(sum(total),0) total
        from public.rental_order_items where order_id = oid) s
  where o.id = oid;
  return null;
end $$;

drop trigger if exists trg_line on public.rental_quotation_items;
create trigger trg_line before insert or update on public.rental_quotation_items for each row execute function app.compute_rental_line();
drop trigger if exists trg_totals on public.rental_quotation_items;
create trigger trg_totals after insert or update or delete on public.rental_quotation_items for each row execute function app.recompute_rental_quotation_totals();
drop trigger if exists trg_line on public.rental_order_items;
create trigger trg_line before insert or update on public.rental_order_items for each row execute function app.compute_rental_line();
drop trigger if exists trg_totals on public.rental_order_items;
create trigger trg_totals after insert or update or delete on public.rental_order_items for each row execute function app.recompute_rental_order_totals();

-- Items of sent/accepted quotations and of confirmed orders are immutable.
create or replace function app.guard_quotation_items() returns trigger
language plpgsql as $$
declare st public.quotation_status;
begin
  select status into st from public.rental_quotations where id = coalesce(new.quotation_id, old.quotation_id);
  if st <> 'DRAFT' then raise exception using errcode = 'WE004', message = format('Quotation is %s; create a new version to change it', st); end if;
  return coalesce(new, old);
end $$;
drop trigger if exists trg_guard on public.rental_quotation_items;
create trigger trg_guard before insert or update or delete on public.rental_quotation_items for each row execute function app.guard_quotation_items();

create or replace function app.guard_order_items() returns trigger
language plpgsql as $$
declare st public.rental_order_status;
begin
  select status into st from public.rental_orders where id = coalesce(new.order_id, old.order_id);
  if st not in ('DRAFT','PENDING_APPROVAL','PENDING_PAYMENT') then
    -- allow workflow functions to update fulfilment counters only
    if tg_op = 'UPDATE' and new.quantity = old.quantity and new.unit_price = old.unit_price and new.discount_percent = old.discount_percent
       and new.discount_amount = old.discount_amount and new.tax_rate_percent = old.tax_rate_percent and new.days = old.days and new.equipment_id is not distinct from old.equipment_id then
      return new;
    end if;
    raise exception using errcode = 'WE004', message = format('Order is %s; its lines can no longer be changed', st);
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists trg_guard on public.rental_order_items;
create trigger trg_guard before insert or update or delete on public.rental_order_items for each row execute function app.guard_order_items();

-- Quotation status transitions
create or replace function app.check_quotation_transition() returns trigger
language plpgsql as $$
declare ok boolean;
begin
  if new.status = old.status then return new; end if;
  ok := case old.status
    when 'DRAFT' then new.status in ('SENT','CANCELLED')
    when 'SENT' then new.status in ('ACCEPTED','REJECTED','EXPIRED','CANCELLED','SUPERSEDED')
    when 'EXPIRED' then new.status in ('SENT')
    else false end;
  if not ok then raise exception using errcode = 'WE003', message = format('Cannot move quotation from %s to %s', old.status, new.status); end if;
  if new.status = 'SENT' then new.sent_at := coalesce(new.sent_at, now()); end if;
  if new.status = 'ACCEPTED' then new.accepted_at := coalesce(new.accepted_at, now()); end if;
  if new.status = 'REJECTED' then new.rejected_at := coalesce(new.rejected_at, now()); end if;
  return new;
end $$;
drop trigger if exists trg_transition on public.rental_quotations;
create trigger trg_transition before update of status on public.rental_quotations for each row execute function app.check_quotation_transition();

-- Rental order transitions (mirrors shared RENTAL_ORDER_TRANSITIONS)
create or replace function app.check_rental_order_transition() returns trigger
language plpgsql as $$
declare ok boolean;
begin
  if new.status = old.status then return new; end if;
  ok := case old.status
    when 'DRAFT' then new.status in ('PENDING_APPROVAL','PENDING_PAYMENT','CONFIRMED','CANCELLED')
    when 'PENDING_APPROVAL' then new.status in ('PENDING_PAYMENT','CONFIRMED','CANCELLED')
    when 'PENDING_PAYMENT' then new.status in ('CONFIRMED','CANCELLED')
    when 'CONFIRMED' then new.status in ('PREPARING','CANCELLED')
    when 'PREPARING' then new.status in ('DISPATCHED','CANCELLED')
    when 'DISPATCHED' then new.status in ('ACTIVE')
    when 'ACTIVE' then new.status in ('RETURN_PENDING')
    when 'RETURN_PENDING' then new.status in ('COMPLETED')
    else false end;
  if not ok then raise exception using errcode = 'WE003', message = format('Cannot move rental order from %s to %s', old.status, new.status); end if;
  case new.status
    when 'CONFIRMED' then new.confirmed_at := coalesce(new.confirmed_at, now()); new.confirmed_by := coalesce(new.confirmed_by, auth.uid());
    when 'DISPATCHED' then new.dispatched_at := coalesce(new.dispatched_at, now());
    when 'ACTIVE' then new.activated_at := coalesce(new.activated_at, now()); new.return_due_at := coalesce(new.return_due_at, new.ends_at);
    when 'RETURN_PENDING' then new.returned_at := coalesce(new.returned_at, now());
    when 'COMPLETED' then new.completed_at := coalesce(new.completed_at, now());
    when 'CANCELLED' then new.cancelled_at := coalesce(new.cancelled_at, now());
    else null;
  end case;
  return new;
end $$;
drop trigger if exists trg_transition on public.rental_orders;
create trigger trg_transition before update of status on public.rental_orders for each row execute function app.check_rental_order_transition();

-- ---------------------------------------------------------------------------
-- Workflow functions
-- ---------------------------------------------------------------------------
-- Website/admin submission. p_payload:
-- {kind, source, contactName, contactEmail, contactPhone, companyName, customerType, startsAt, endsAt,
--  deliveryRequired, deliveryAddress, venueName, eventType, notes, idempotencyKey, ip, userAgent,
--  items:[{equipmentId, quantity, notes}]}
create or replace function public.submit_rental_request(p_payload jsonb) returns public.rental_requests
language plpgsql security definer set search_path = public as $$
declare
  r public.rental_requests; it jsonb; pr record; av record; wh uuid;
  v_period tstzrange; v_sub numeric := 0; v_total numeric := 0; v_rate numeric; v_sort int := 0;
  v_customer uuid; v_lead uuid;
begin
  perform app.assert_permission('rental.requests.write');
  if p_payload ->> 'idempotencyKey' is not null then
    select * into r from public.rental_requests where idempotency_key = p_payload ->> 'idempotencyKey';
    if r.id is not null then return r; end if;
  end if;
  if jsonb_array_length(coalesce(p_payload -> 'items', '[]'::jsonb)) = 0 then
    raise exception using errcode = '22023', message = 'At least one item is required';
  end if;
  v_period := tstzrange((p_payload ->> 'startsAt')::timestamptz, (p_payload ->> 'endsAt')::timestamptz, '[)');
  if lower(v_period) >= upper(v_period) then raise exception using errcode = '22023', message = 'endsAt must be after startsAt'; end if;
  select id into wh from public.warehouses where is_default and is_active limit 1;
  if wh is null then select id into wh from public.warehouses where is_active order by created_at limit 1; end if;

  -- Match an existing customer by email (website) or use the given customerId (admin).
  v_customer := (p_payload ->> 'customerId')::uuid;
  if v_customer is null and p_payload ->> 'contactEmail' is not null then
    select id into v_customer from public.customers where email = (p_payload ->> 'contactEmail')::extensions.citext and is_active limit 1;
  end if;

  insert into public.rental_requests (kind, source, customer_id, contact_name, contact_email, contact_phone, company_name, customer_type,
    starts_at, ends_at, delivery_required, delivery_address, venue_name, event_type, notes, idempotency_key, ip_address, user_agent, metadata, created_by)
  values (coalesce((p_payload ->> 'kind')::public.rental_request_kind, 'BOOKING'), coalesce((p_payload ->> 'source')::public.request_source, 'WEBSITE'), v_customer,
    p_payload ->> 'contactName', nullif(p_payload ->> 'contactEmail', '')::extensions.citext, nullif(p_payload ->> 'contactPhone', ''), nullif(p_payload ->> 'companyName', ''),
    nullif(p_payload ->> 'customerType', '')::public.customer_type, lower(v_period), upper(v_period), coalesce((p_payload ->> 'deliveryRequired')::boolean, false),
    p_payload -> 'deliveryAddress', nullif(p_payload ->> 'venueName', ''), nullif(p_payload ->> 'eventType', ''), nullif(p_payload ->> 'notes', ''),
    nullif(p_payload ->> 'idempotencyKey', ''), p_payload ->> 'ip', p_payload ->> 'userAgent', coalesce(p_payload -> 'metadata', '{}'::jsonb), auth.uid())
  returning * into r;

  for it in select * from jsonb_array_elements(p_payload -> 'items') loop
    v_sort := v_sort + 1;
    select * into pr from public.price_rental_line((it ->> 'equipmentId')::uuid, v_period, (it ->> 'quantity')::int, r.customer_type, 'TND');
    select * into av from public.check_availability((it ->> 'equipmentId')::uuid, wh, v_period);
    insert into public.rental_request_items (request_id, equipment_id, quantity, days, unit_period_price, line_total, availability_ok, notes, sort_order)
    values (r.id, (it ->> 'equipmentId')::uuid, (it ->> 'quantity')::int, pr.days, pr.unit_period_price, round(pr.unit_period_price * (it ->> 'quantity')::int, 3),
            av.available >= (it ->> 'quantity')::int, it ->> 'notes', v_sort);
    v_sub := v_sub + round(pr.unit_period_price * (it ->> 'quantity')::int, 3);
  end loop;
  v_rate := coalesce((select rate_percent from app.default_tax_rate()), 0);
  v_total := round(v_sub * (1 + v_rate / 100), 3);

  -- Every request is also a CRM lead so sales can follow up.
  insert into public.leads (division, source, title, customer_id, contact_name, contact_email, contact_phone, company_name, event_date, estimated_value, description, created_by)
  values ('RENTAL', (case coalesce((p_payload ->> 'source')::public.request_source, 'WEBSITE') when 'WEBSITE' then 'WEBSITE' when 'PHONE' then 'PHONE' when 'EMAIL' then 'EMAIL' else 'OTHER' end)::public.lead_source,
    format('Rental %s — %s', lower(r.kind::text), r.contact_name), v_customer, r.contact_name, r.contact_email, r.contact_phone, r.company_name,
    (lower(v_period) at time zone 'Africa/Tunis')::date, v_total, r.notes, auth.uid())
  returning id into v_lead;

  update public.rental_requests set estimated_subtotal = v_sub, estimated_total = v_total, lead_id = v_lead where id = r.id returning * into r;
  return r;
end $$;

-- Attach/create the customer for a request.
create or replace function public.identify_request_customer(p_request_id uuid, p_customer_id uuid default null) returns public.rental_requests
language plpgsql security definer set search_path = public as $$
declare r public.rental_requests; c uuid;
begin
  perform app.assert_permission('rental.requests.write');
  select * into r from public.rental_requests where id = p_request_id for update;
  if r.id is null then perform app.not_found('Rental request', p_request_id); end if;
  c := coalesce(p_customer_id, r.customer_id);
  if c is null then
    insert into public.customers (type, display_name, legal_name, email, phone, source, created_by)
    values (coalesce(r.customer_type, (case when r.company_name is not null then 'COMPANY' else 'INDIVIDUAL' end)::public.customer_type),
            coalesce(r.company_name, r.contact_name), r.company_name, r.contact_email, r.contact_phone, 'WEBSITE', auth.uid())
    returning id into c;
    insert into public.customer_contacts (customer_id, first_name, last_name, email, phone, is_primary)
    values (c, split_part(r.contact_name, ' ', 1), nullif(substr(r.contact_name, length(split_part(r.contact_name, ' ', 1)) + 2), ''), r.contact_email, r.contact_phone, true);
  end if;
  update public.rental_requests set customer_id = c, status = case when status = 'NEW' then 'REVIEWING' else status end, updated_by = auth.uid()
  where id = r.id returning * into r;
  update public.leads set customer_id = c where id = r.lead_id and customer_id is null;
  return r;
end $$;

-- Draft quotation from a request (prices re-computed from the catalog, never from the request snapshot).
create or replace function public.create_quotation_from_request(p_request_id uuid) returns public.rental_quotations
language plpgsql security definer set search_path = public as $$
declare r public.rental_requests; q public.rental_quotations; it record; pr record; v_tax public.tax_rates; v_sort int := 0; v_dep numeric := 0; wh uuid;
  v_validity int; v_terms text;
begin
  perform app.assert_permission('rental.quotations.write');
  select * into r from public.rental_requests where id = p_request_id for update;
  if r.id is null then perform app.not_found('Rental request', p_request_id); end if;
  if r.customer_id is null then raise exception using errcode = 'WE003', message = 'Identify the customer before quoting (identify_request_customer)'; end if;
  v_tax := app.default_tax_rate();
  select id into wh from public.warehouses where is_default limit 1;
  v_validity := coalesce((select (value ->> 'quotationValidityDays')::int from public.settings where key = 'documents.terms'), 15);
  v_terms := (select value ->> 'termsAndConditions' from public.settings where key = 'documents.terms');
  insert into public.rental_quotations (request_id, customer_id, starts_at, ends_at, warehouse_id, delivery_required, delivery_address, valid_until, terms_and_conditions, notes, created_by)
  values (r.id, r.customer_id, r.starts_at, r.ends_at, wh, r.delivery_required, r.delivery_address, current_date + v_validity, v_terms, r.notes, auth.uid())
  returning * into q;
  for it in select i.*, e.name, e.tracking_type from public.rental_request_items i join public.equipment e on e.id = i.equipment_id where i.request_id = r.id order by i.sort_order loop
    v_sort := v_sort + 1;
    select * into pr from public.price_rental_line(it.equipment_id, tstzrange(r.starts_at, r.ends_at, '[)'), it.quantity, (select type from public.customers where id = r.customer_id), 'TND');
    insert into public.rental_quotation_items (quotation_id, equipment_id, description, quantity, days, daily_rate, unit_price, tax_rate_id, tax_rate_percent, sort_order)
    values (q.id, it.equipment_id, it.name, it.quantity, pr.days, round(pr.unit_period_price / pr.days, 3), pr.unit_period_price, v_tax.id, v_tax.rate_percent, v_sort);
    v_dep := v_dep + pr.deposit_per_unit * it.quantity;
  end loop;
  update public.rental_quotations set deposit_amount = round(v_dep, 3) where id = q.id;
  update public.rental_requests set status = 'QUOTED', converted_quotation_id = q.id, updated_by = auth.uid() where id = r.id;
  update public.leads set status = 'PROPOSAL' where id = r.lead_id and status in ('NEW','CONTACTED','QUALIFIED');
  select * into q from public.rental_quotations where id = q.id;
  return q;
end $$;

-- Re-price a draft quotation line from the catalog (called when dates change).
create or replace function public.reprice_quotation(p_quotation_id uuid) returns public.rental_quotations
language plpgsql security definer set search_path = public as $$
declare q public.rental_quotations; it record; pr record; ctype public.customer_type;
begin
  perform app.assert_permission('rental.quotations.write');
  select * into q from public.rental_quotations where id = p_quotation_id for update;
  if q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  if q.status <> 'DRAFT' then raise exception using errcode = 'WE004', message = 'Only draft quotations can be re-priced'; end if;
  select type into ctype from public.customers where id = q.customer_id;
  for it in select * from public.rental_quotation_items where quotation_id = q.id and equipment_id is not null loop
    select * into pr from public.price_rental_line(it.equipment_id, tstzrange(q.starts_at, q.ends_at, '[)'), it.quantity::int, ctype, q.currency);
    update public.rental_quotation_items set days = pr.days, daily_rate = round(pr.unit_period_price / pr.days, 3), unit_price = pr.unit_period_price where id = it.id;
  end loop;
  select * into q from public.rental_quotations where id = q.id;
  return q;
end $$;

create or replace function public.send_rental_quotation(p_quotation_id uuid, p_to_email text default null) returns public.rental_quotations
language plpgsql security definer set search_path = public as $$
declare q public.rental_quotations;
begin
  perform app.assert_permission('rental.quotations.send');
  select * into q from public.rental_quotations where id = p_quotation_id for update;
  if q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  if not exists (select 1 from public.rental_quotation_items where quotation_id = q.id and not is_optional) then
    raise exception using errcode = 'WE003', message = 'Quotation has no billable lines';
  end if;
  update public.rental_quotations set status = 'SENT', sent_to_email = coalesce(p_to_email, (select email::text from public.customers where id = q.customer_id)), updated_by = auth.uid()
  where id = q.id returning * into q;
  return q;
end $$;

create or replace function public.record_quotation_acceptance(p_quotation_id uuid, p_accepted_by_name text, p_method public.acceptance_method default 'EMAIL', p_notes text default null)
returns public.rental_quotations
language plpgsql security definer set search_path = public as $$
declare q public.rental_quotations;
begin
  perform app.assert_permission('rental.quotations.send');
  update public.rental_quotations
  set status = 'ACCEPTED', accepted_by_name = p_accepted_by_name, acceptance_method = p_method, acceptance_recorded_by = auth.uid(),
      internal_notes = concat_ws(E'\n', internal_notes, p_notes), updated_by = auth.uid()
  where id = p_quotation_id returning * into q;
  if q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  update public.leads l set status = 'WON' from public.rental_requests r where r.id = q.request_id and l.id = r.lead_id and l.status not in ('WON','LOST');
  return q;
end $$;

create or replace function public.reject_quotation(p_quotation_id uuid, p_reason text default null) returns public.rental_quotations
language plpgsql security definer set search_path = public as $$
declare q public.rental_quotations;
begin
  perform app.assert_permission('rental.quotations.send');
  update public.rental_quotations set status = 'REJECTED', rejection_reason = p_reason, updated_by = auth.uid() where id = p_quotation_id returning * into q;
  if q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  return q;
end $$;

-- New version of a quotation: copies lines, marks the old one SUPERSEDED.
create or replace function public.revise_quotation(p_quotation_id uuid) returns public.rental_quotations
language plpgsql security definer set search_path = public as $$
declare old_q public.rental_quotations; q public.rental_quotations;
begin
  perform app.assert_permission('rental.quotations.write');
  select * into old_q from public.rental_quotations where id = p_quotation_id for update;
  if old_q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  if old_q.status not in ('SENT','EXPIRED','REJECTED') then raise exception using errcode = 'WE003', message = 'Only sent/expired/rejected quotations can be revised'; end if;
  insert into public.rental_quotations (request_id, customer_id, contact_id, version, supersedes_id, currency, starts_at, ends_at, warehouse_id, delivery_required, delivery_address,
    deposit_amount, valid_until, payment_terms, terms_and_conditions, notes, internal_notes, created_by)
  values (old_q.request_id, old_q.customer_id, old_q.contact_id, old_q.version + 1, old_q.id, old_q.currency, old_q.starts_at, old_q.ends_at, old_q.warehouse_id, old_q.delivery_required, old_q.delivery_address,
    old_q.deposit_amount, current_date + 15, old_q.payment_terms, old_q.terms_and_conditions, old_q.notes, old_q.internal_notes, auth.uid())
  returning * into q;
  insert into public.rental_quotation_items (quotation_id, equipment_id, description, quantity, days, daily_rate, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, is_optional, sort_order, notes)
  select q.id, equipment_id, description, quantity, days, daily_rate, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, is_optional, sort_order, notes
  from public.rental_quotation_items where quotation_id = old_q.id;
  if old_q.status = 'SENT' then update public.rental_quotations set status = 'SUPERSEDED' where id = old_q.id; end if;
  select * into q from public.rental_quotations where id = q.id;
  return q;
end $$;

-- Order from an accepted quotation.
create or replace function public.create_order_from_quotation(p_quotation_id uuid) returns public.rental_orders
language plpgsql security definer set search_path = public as $$
declare q public.rental_quotations; o public.rental_orders; wh uuid; v_terms text;
begin
  perform app.assert_permission('rental.orders.write');
  select * into q from public.rental_quotations where id = p_quotation_id for update;
  if q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  if q.status <> 'ACCEPTED' then raise exception using errcode = 'WE003', message = format('Quotation must be ACCEPTED (is %s)', q.status); end if;
  if q.converted_order_id is not null then select * into o from public.rental_orders where id = q.converted_order_id; return o; end if;
  wh := coalesce(q.warehouse_id, (select id from public.warehouses where is_default limit 1));
  v_terms := coalesce(q.payment_terms, (select format('Deposit due within %s days, balance within %s days of invoice', value ->> 'depositDueDays', value ->> 'defaultDueDays') from public.settings where key = 'finance.payment_terms'));
  insert into public.rental_orders (quotation_id, request_id, customer_id, contact_id, status, currency, starts_at, ends_at, warehouse_id, delivery_required, delivery_address,
    deposit_required, deposit_status, payment_terms, terms_and_conditions, notes, internal_notes, owner_id, created_by)
  values (q.id, q.request_id, q.customer_id, q.contact_id, (case when q.deposit_amount > 0 then 'PENDING_PAYMENT' else 'DRAFT' end)::public.rental_order_status, q.currency, q.starts_at, q.ends_at, wh, q.delivery_required, q.delivery_address,
    q.deposit_amount, (case when q.deposit_amount > 0 then 'PENDING' else 'WAIVED' end)::public.deposit_status, v_terms, q.terms_and_conditions, q.notes, q.internal_notes, auth.uid(), auth.uid())
  returning * into o;
  insert into public.rental_order_items (order_id, quotation_item_id, equipment_id, description, quantity, days, daily_rate, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, sort_order, notes)
  select o.id, id, equipment_id, description, quantity, days, daily_rate, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, sort_order, notes
  from public.rental_quotation_items where quotation_id = q.id and not is_optional order by sort_order;
  if o.deposit_required > 0 then
    insert into public.rental_deposits (order_id, amount, currency, status, created_by) values (o.id, o.deposit_required, o.currency, 'PENDING', auth.uid());
  end if;
  update public.rental_quotations set converted_order_id = o.id where id = q.id;
  update public.rental_requests set status = 'CONVERTED', converted_order_id = o.id where id = q.request_id;
  select * into o from public.rental_orders where id = o.id;
  return o;
end $$;

-- Confirm: validates and reserves every equipment line atomically.
create or replace function public.confirm_rental_order(p_order_id uuid) returns public.rental_orders
language plpgsql security definer set search_path = public as $$
declare o public.rental_orders; it record; n int;
begin
  perform app.assert_permission('rental.orders.confirm');
  select * into o from public.rental_orders where id = p_order_id for update;
  if o.id is null then perform app.not_found('Rental order', p_order_id); end if;
  if o.status not in ('DRAFT','PENDING_APPROVAL','PENDING_PAYMENT') then raise exception using errcode = 'WE003', message = format('Order is already %s', o.status); end if;
  if not exists (select 1 from public.rental_order_items where order_id = o.id) then raise exception using errcode = 'WE003', message = 'Order has no lines'; end if;
  for it in select * from public.rental_order_items where order_id = o.id and equipment_id is not null loop
    -- Idempotent: skip lines already reserved.
    select count(*) into n from public.inventory_reservations where source_type = 'RENTAL_ORDER' and source_id = o.id and source_line_id = it.id and status in ('HELD','CONFIRMED','FULFILLED');
    if n = 0 then
      perform public.reserve_inventory(it.equipment_id, o.warehouse_id, tstzrange(o.starts_at, o.ends_at, '[)'), it.quantity::int, 'RENTAL_ORDER', o.id, it.id, 'CONFIRMED', null, null, o.order_number);
    end if;
    update public.rental_order_items set reserved_quantity = it.quantity::int where id = it.id;
  end loop;
  perform public.confirm_reservations('RENTAL_ORDER', o.id);
  update public.rental_orders set status = 'CONFIRMED', updated_by = auth.uid() where id = o.id returning * into o;
  return o;
end $$;

-- Generic guarded transition with side effects.
create or replace function public.transition_rental_order(p_order_id uuid, p_status public.rental_order_status, p_reason text default null) returns public.rental_orders
language plpgsql security definer set search_path = public as $$
declare o public.rental_orders; n_out int; n_ret int;
begin
  select * into o from public.rental_orders where id = p_order_id for update;
  if o.id is null then perform app.not_found('Rental order', p_order_id); end if;
  case p_status
    when 'CANCELLED' then
      perform app.assert_permission('rental.orders.cancel');
      perform public.release_reservations('RENTAL_ORDER', o.id, coalesce(p_reason, 'Order cancelled'));
      update public.rental_orders set status = 'CANCELLED', cancellation_reason = p_reason, updated_by = auth.uid() where id = o.id returning * into o;
    when 'CONFIRMED' then
      return public.confirm_rental_order(o.id);
    when 'PREPARING' then
      perform app.assert_permission('rental.orders.dispatch');
      perform public.open_checkout('RENTAL_ORDER', o.id, o.warehouse_id, o.starts_at, o.order_number);
      update public.rental_orders set status = 'PREPARING', updated_by = auth.uid() where id = o.id returning * into o;
    when 'DISPATCHED' then
      perform app.assert_permission('rental.orders.dispatch');
      select coalesce(sum(a.quantity), 0) into n_out from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id
       where r.source_type = 'RENTAL_ORDER' and r.source_id = o.id and a.status in ('CHECKED_OUT','RETURNED');
      if n_out = 0 then raise exception using errcode = 'WE003', message = 'Nothing has been checked out yet'; end if;
      update public.equipment_checkouts set status = 'COMPLETED', checked_out_at = coalesce(checked_out_at, now()), checked_out_by = coalesce(checked_out_by, auth.uid())
       where source_type = 'RENTAL_ORDER' and source_id = o.id and status in ('DRAFT','PICKING');
      update public.rental_order_items i set dispatched_quantity = coalesce((select sum(a.quantity) from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id where r.source_line_id = i.id and a.status in ('CHECKED_OUT','RETURNED')), 0)
       where i.order_id = o.id;
      update public.rental_orders set status = 'DISPATCHED', updated_by = auth.uid() where id = o.id returning * into o;
    when 'ACTIVE' then
      perform app.assert_permission('rental.orders.dispatch', 'rental.orders.write');
      update public.rental_orders set status = 'ACTIVE', updated_by = auth.uid() where id = o.id returning * into o;
    when 'RETURN_PENDING' then
      perform app.assert_permission('rental.orders.return');
      update public.rental_orders set status = 'RETURN_PENDING', updated_by = auth.uid() where id = o.id returning * into o;
    when 'COMPLETED' then
      perform app.assert_permission('rental.orders.return', 'rental.orders.write');
      select count(*) into n_ret from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id
       where r.source_type = 'RENTAL_ORDER' and r.source_id = o.id and a.status = 'CHECKED_OUT';
      if n_ret > 0 then raise exception using errcode = 'WE003', message = format('%s allocation(s) are still checked out', n_ret); end if;
      update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = 'Order completed'
       where source_type = 'RENTAL_ORDER' and source_id = o.id and status in ('HELD','CONFIRMED');
      update public.equipment_returns set status = 'CLOSED' where source_type = 'RENTAL_ORDER' and source_id = o.id and status <> 'CLOSED';
      update public.rental_returns set status = 'CLOSED' where order_id = o.id and status <> 'CLOSED';
      update public.rental_orders set status = 'COMPLETED', updated_by = auth.uid() where id = o.id returning * into o;
    else
      perform app.assert_permission('rental.orders.write');
      update public.rental_orders set status = p_status, updated_by = auth.uid() where id = o.id returning * into o;
  end case;
  return o;
end $$;

-- Pick list for the warehouse: lines, reservations, suggested assets and locations.
create or replace function public.rental_pick_list(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'order', jsonb_build_object('id', o.id, 'number', o.order_number, 'customer', c.display_name, 'startsAt', o.starts_at, 'endsAt', o.ends_at, 'warehouse', w.name, 'status', o.status, 'deliveryRequired', o.delivery_required, 'deliveryAddress', o.delivery_address),
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'lineId', i.id, 'equipmentId', e.id, 'sku', e.sku, 'name', e.name, 'trackingType', e.tracking_type, 'quantity', i.quantity, 'reservedQuantity', i.reserved_quantity,
        'dispatchedQuantity', i.dispatched_quantity, 'returnedQuantity', i.returned_quantity,
        'reservations', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'quantity', r.quantity, 'status', r.status, 'assetId', r.asset_id,
            'assetTag', (select asset_tag from public.inventory_assets where id = r.asset_id),
            'allocated', (select coalesce(sum(a.quantity),0) from public.inventory_allocations a where a.reservation_id = r.id and a.status in ('CHECKED_OUT','RETURNED')))), '[]'::jsonb)
          from public.inventory_reservations r where r.source_line_id = i.id and r.status in ('CONFIRMED','FULFILLED')),
        'availableAssets', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'assetTag', a.asset_tag, 'location', (select code from public.warehouse_locations where id = a.location_id))), '[]'::jsonb)
          from public.inventory_assets a where a.equipment_id = e.id and a.warehouse_id = o.warehouse_id and a.status = 'IN_STOCK'
            and not exists (select 1 from public.inventory_reservations rr where rr.asset_id = a.id and rr.status in ('HELD','CONFIRMED','FULFILLED') and rr.period && tstzrange(o.starts_at, o.ends_at, '[)') and rr.source_id <> o.id)),
        'onHand', (select quantity_on_hand from public.inventory_balances b where b.equipment_id = e.id and b.warehouse_id = o.warehouse_id)
      ) order by i.sort_order)
      from public.rental_order_items i join public.equipment e on e.id = i.equipment_id where i.order_id = o.id), '[]'::jsonb),
    'checkout', (select to_jsonb(ck) from public.equipment_checkouts ck where ck.source_type = 'RENTAL_ORDER' and ck.source_id = o.id order by ck.created_at desc limit 1)
  )
  from public.rental_orders o
  join public.customers c on c.id = o.customer_id
  join public.warehouses w on w.id = o.warehouse_id
  where o.id = p_order_id
$$;

-- Returns: open the inventory return + rental return record, move order to RETURN_PENDING if needed.
create or replace function public.open_rental_return(p_order_id uuid, p_returned_by_name text default null, p_notes text default null) returns public.rental_returns
language plpgsql security definer set search_path = public as $$
declare o public.rental_orders; er public.equipment_returns; rr public.rental_returns; late int;
begin
  perform app.assert_permission('rental.orders.return');
  select * into o from public.rental_orders where id = p_order_id for update;
  if o.id is null then perform app.not_found('Rental order', p_order_id); end if;
  if o.status not in ('DISPATCHED','ACTIVE','RETURN_PENDING') then raise exception using errcode = 'WE003', message = format('Order is %s; nothing to return', o.status); end if;
  if o.status = 'DISPATCHED' then update public.rental_orders set status = 'ACTIVE' where id = o.id; end if;
  er := public.open_return('RENTAL_ORDER', o.id, o.warehouse_id, p_returned_by_name, p_notes);
  select * into rr from public.rental_returns where order_id = o.id and status in ('SCHEDULED','RECEIVED') limit 1;
  late := greatest(0, ((now() at time zone 'Africa/Tunis')::date - (coalesce(o.return_due_at, o.ends_at) at time zone 'Africa/Tunis')::date));
  if rr.id is null then
    insert into public.rental_returns (order_id, equipment_return_id, status, received_at, late_days, notes, created_by)
    values (o.id, er.id, 'RECEIVED', now(), late, p_notes, auth.uid()) returning * into rr;
  else
    update public.rental_returns set equipment_return_id = er.id, status = 'RECEIVED', received_at = coalesce(received_at, now()), late_days = late, updated_by = auth.uid() where id = rr.id returning * into rr;
  end if;
  update public.rental_orders set status = 'RETURN_PENDING' where id = o.id and status = 'ACTIVE';
  return rr;
end $$;

-- After inspections: roll up charges + incidents into the rental return.
create or replace function public.finalize_rental_return(p_return_id uuid) returns public.rental_returns
language plpgsql security definer set search_path = public as $$
declare rr public.rental_returns; o public.rental_orders; ins record; v_dmg numeric := 0; v_miss numeric := 0; v_late numeric := 0; pct numeric; li record;
begin
  perform app.assert_permission('rental.orders.return');
  select * into rr from public.rental_returns where id = p_return_id for update;
  if rr.id is null then perform app.not_found('Rental return', p_return_id); end if;
  select * into o from public.rental_orders where id = rr.order_id;
  for ins in select i.*, r.source_line_id from public.equipment_inspections i join public.inventory_allocations a on a.id = i.allocation_id join public.inventory_reservations r on r.id = a.reservation_id
            where i.return_id = rr.equipment_return_id loop
    if ins.quantity_damaged > 0 then
      v_dmg := v_dmg + coalesce(ins.charge_amount, 0);
      insert into public.rental_incidents (order_id, order_item_id, inspection_id, type, severity, title, description, quantity, charge_amount, charge_to_customer, created_by)
      values (o.id, ins.source_line_id, ins.id, 'DAMAGE', 'MEDIUM', 'Damaged on return', ins.damage_description, ins.quantity_damaged, coalesce(ins.charge_amount, 0), ins.charge_to_customer, auth.uid())
      on conflict do nothing;
    end if;
    if ins.quantity_missing > 0 then
      select e.replacement_value * ins.quantity_missing into pct from public.equipment e where e.id = ins.equipment_id;
      v_miss := v_miss + coalesce(ins.charge_amount, pct, 0);
      insert into public.rental_incidents (order_id, order_item_id, inspection_id, type, severity, title, quantity, charge_amount, charge_to_customer, created_by)
      values (o.id, ins.source_line_id, ins.id, 'MISSING_ITEM', 'HIGH', 'Missing on return', ins.quantity_missing, coalesce(ins.charge_amount, pct, 0), true, auth.uid())
      on conflict do nothing;
    end if;
  end loop;
  if rr.late_days > 0 then
    pct := coalesce((select (value ->> 'lateFeePercentPerDay')::numeric from public.settings where key = 'rental.policy'), 10);
    v_late := round(o.net_total * pct / 100 * rr.late_days, 3);
    insert into public.rental_incidents (order_id, type, severity, title, charge_amount, charge_to_customer, created_by)
    values (o.id, 'LATE_RETURN', 'LOW', format('Late return: %s day(s)', rr.late_days), v_late, true, auth.uid());
  end if;
  for li in select i.id, coalesce((select sum(a.quantity_returned) from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id where r.source_line_id = i.id), 0) as q from public.rental_order_items i where i.order_id = o.id loop
    update public.rental_order_items set returned_quantity = li.q where id = li.id;
  end loop;
  update public.rental_returns set status = 'INSPECTED', damage_charges = v_dmg, missing_charges = v_miss, late_fee = v_late, updated_by = auth.uid() where id = rr.id returning * into rr;
  update public.equipment_returns set status = 'INSPECTED' where id = rr.equipment_return_id and status = 'OPEN';
  return rr;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
select app.apply_rls('public.rental_requests', 'rental.requests.read', 'rental.requests.write');
select app.apply_rls('public.rental_request_items', 'rental.requests.read', 'rental.requests.write');
select app.apply_rls('public.rental_quotations', 'rental.quotations.read', 'rental.quotations.write');
select app.apply_rls('public.rental_quotation_items', 'rental.quotations.read', 'rental.quotations.write');
select app.apply_rls('public.rental_orders', 'rental.orders.read', 'rental.orders.write');
select app.apply_rls('public.rental_order_items', 'rental.orders.read', 'rental.orders.write');
select app.apply_rls('public.rental_deliveries', 'rental.orders.read', 'rental.orders.write');
select app.apply_rls('public.rental_returns', 'rental.orders.read', 'rental.orders.return');
select app.apply_rls('public.rental_deposits', 'rental.orders.read', 'rental.deposits.write');
select app.apply_rls('public.rental_incidents', 'rental.orders.read', 'rental.incidents.write');

do $$
declare f text;
begin
  foreach f in array array[
    'public.submit_rental_request(jsonb)', 'public.identify_request_customer(uuid,uuid)', 'public.create_quotation_from_request(uuid)', 'public.reprice_quotation(uuid)',
    'public.send_rental_quotation(uuid,text)', 'public.record_quotation_acceptance(uuid,text,public.acceptance_method,text)', 'public.reject_quotation(uuid,text)',
    'public.revise_quotation(uuid)', 'public.create_order_from_quotation(uuid)', 'public.confirm_rental_order(uuid)',
    'public.transition_rental_order(uuid,public.rental_order_status,text)', 'public.rental_pick_list(uuid)', 'public.open_rental_return(uuid,text,text)', 'public.finalize_rental_return(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
