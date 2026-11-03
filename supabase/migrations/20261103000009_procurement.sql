-- ============================================================================
-- 0009 SUPPLIERS & PROCUREMENT
-- suppliers, supplier_contacts, supplier_services, supplier_rate_cards,
-- purchase_orders(+items), supplier_bills, supplier_payments.
-- ============================================================================

do $$ begin create type public.purchase_order_status as enum ('DRAFT','SENT','CONFIRMED','PARTIALLY_RECEIVED','RECEIVED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.supplier_bill_status as enum ('DRAFT','RECEIVED','APPROVED','PARTIALLY_PAID','PAID','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_method as enum ('CASH','BANK_TRANSFER','CHEQUE','CARD_TERMINAL','ONLINE'); exception when duplicate_object then null; end $$;

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  supplier_number text not null unique,
  name text not null,
  legal_name text,
  tax_id text,
  category text,
  email extensions.citext,
  phone text,
  website text,
  address jsonb,
  payment_terms_days int not null default 30,
  currency text not null default 'TND',
  rating numeric(3,2) check (rating is null or rating between 0 and 5),
  is_preferred boolean not null default false,
  is_active boolean not null default true,
  notes text,
  tags text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists suppliers_name_trgm on public.suppliers using gin (name extensions.gin_trgm_ops);
create index if not exists suppliers_category_idx on public.suppliers (category) where is_active;

create table if not exists public.supplier_contacts (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  first_name text not null,
  last_name text not null default '',
  job_title text,
  email extensions.citext,
  phone text,
  is_primary boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists supplier_contacts_supplier_idx on public.supplier_contacts (supplier_id);

create table if not exists public.supplier_services (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  category public.proposal_item_category not null default 'SUPPLIER',
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists supplier_services_supplier_idx on public.supplier_services (supplier_id);

create table if not exists public.supplier_rate_cards (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  service_id uuid references public.supplier_services (id) on delete cascade,
  name text not null,
  unit text not null default 'unit',
  unit_cost numeric(14,3) not null check (unit_cost >= 0),
  currency text not null default 'TND',
  min_quantity numeric(12,2),
  valid_from date not null default current_date,
  valid_to date,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists supplier_rate_cards_supplier_idx on public.supplier_rate_cards (supplier_id) where is_active;

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_number text not null unique,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  status public.purchase_order_status not null default 'DRAFT',
  event_project_id uuid references public.event_projects (id) on delete set null,
  rental_order_id uuid references public.rental_orders (id) on delete set null,
  supplier_requirement_id uuid references public.event_supplier_requirements (id) on delete set null,
  currency text not null default 'TND',
  subtotal numeric(14,3) not null default 0,
  discount_total numeric(14,3) not null default 0,
  net_total numeric(14,3) not null default 0,
  tax_total numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  expected_delivery_at timestamptz,
  delivery_address jsonb,
  payment_terms text,
  notes text,
  internal_notes text,
  sent_at timestamptz,
  confirmed_at timestamptz,
  received_at timestamptz,
  cancelled_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  document_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists purchase_orders_supplier_idx on public.purchase_orders (supplier_id, created_at desc);
create index if not exists purchase_orders_project_idx on public.purchase_orders (event_project_id);
create index if not exists purchase_orders_status_idx on public.purchase_orders (status);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  rate_card_id uuid references public.supplier_rate_cards (id) on delete set null,
  description text not null,
  category public.proposal_item_category not null default 'SUPPLIER',
  quantity numeric(12,2) not null check (quantity > 0),
  unit text not null default 'unit',
  unit_cost numeric(14,3) not null check (unit_cost >= 0),
  discount_percent numeric(6,2) not null default 0 check (discount_percent between 0 and 100),
  discount_amount numeric(14,3) not null default 0,
  tax_rate_id uuid references public.tax_rates (id) on delete set null,
  tax_rate_percent numeric(6,3) not null default 0,
  gross numeric(14,3) not null default 0,
  discount numeric(14,3) not null default 0,
  net numeric(14,3) not null default 0,
  tax numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  received_quantity numeric(12,2) not null default 0,
  budget_item_id uuid references public.event_budget_items (id) on delete set null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists purchase_order_items_po_idx on public.purchase_order_items (purchase_order_id, sort_order);

create table if not exists public.supplier_bills (
  id uuid primary key default gen_random_uuid(),
  bill_number text not null,
  supplier_id uuid not null references public.suppliers (id) on delete restrict,
  purchase_order_id uuid references public.purchase_orders (id) on delete set null,
  event_project_id uuid references public.event_projects (id) on delete set null,
  rental_order_id uuid references public.rental_orders (id) on delete set null,
  status public.supplier_bill_status not null default 'RECEIVED',
  currency text not null default 'TND',
  bill_date date not null default current_date,
  due_date date,
  net_total numeric(14,3) not null default 0 check (net_total >= 0),
  tax_total numeric(14,3) not null default 0 check (tax_total >= 0),
  total numeric(14,3) not null default 0 check (total >= 0),
  paid_total numeric(14,3) not null default 0 check (paid_total >= 0),
  category text,
  description text,
  storage_path text,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supplier_id, bill_number)
);
create index if not exists supplier_bills_status_idx on public.supplier_bills (status, due_date);
create index if not exists supplier_bills_project_idx on public.supplier_bills (event_project_id);
create index if not exists supplier_bills_rental_idx on public.supplier_bills (rental_order_id);

create table if not exists public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.supplier_bills (id) on delete restrict,
  payment_id uuid,
  amount numeric(14,3) not null check (amount > 0),
  currency text not null default 'TND',
  method public.payment_method not null default 'BANK_TRANSFER',
  paid_at timestamptz not null default now(),
  reference text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists supplier_payments_bill_idx on public.supplier_payments (bill_id);

select app.attach_standard_triggers(t) from unnest(array[
  'public.suppliers','public.supplier_contacts','public.supplier_services','public.supplier_rate_cards','public.purchase_orders','public.purchase_order_items','public.supplier_bills']::regclass[]) t;
select app.attach_audit(t) from unnest(array['public.suppliers','public.purchase_orders','public.purchase_order_items','public.supplier_bills','public.supplier_payments']::regclass[]) t;

create or replace function app.number_supplier() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.supplier_number is null or new.supplier_number = '' then new.supplier_number := app.next_document_number('supplier', 'FRS'); end if; return new; end $$;
create or replace function app.number_purchase_order() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.po_number is null or new.po_number = '' then new.po_number := app.next_document_number('purchase_order'); end if; return new; end $$;
drop trigger if exists trg_number on public.suppliers; create trigger trg_number before insert on public.suppliers for each row execute function app.number_supplier();
drop trigger if exists trg_number on public.purchase_orders; create trigger trg_number before insert on public.purchase_orders for each row execute function app.number_purchase_order();

-- PO line + totals
create or replace function app.compute_po_line() returns trigger
language plpgsql as $$
declare t app.line_totals;
begin
  if new.tax_rate_id is not null then select rate_percent into new.tax_rate_percent from public.tax_rates where id = new.tax_rate_id; end if;
  t := app.compute_line(new.quantity, new.unit_cost, new.discount_percent, new.discount_amount, new.tax_rate_percent, 3);
  new.gross := t.gross; new.discount := t.discount; new.net := t.net; new.tax := t.tax; new.total := t.total;
  return new;
end $$;
create or replace function app.recompute_po_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.purchase_order_id, old.purchase_order_id);
begin
  update public.purchase_orders p set subtotal = s.subtotal, discount_total = s.discount, net_total = s.net, tax_total = s.tax, total = s.total
  from (select coalesce(sum(gross),0) subtotal, coalesce(sum(discount),0) discount, coalesce(sum(net),0) net, coalesce(sum(tax),0) tax, coalesce(sum(total),0) total from public.purchase_order_items where purchase_order_id = pid) s
  where p.id = pid;
  return null;
end $$;
create or replace function app.guard_po_items() returns trigger
language plpgsql as $$
declare st public.purchase_order_status;
begin
  select status into st from public.purchase_orders where id = coalesce(new.purchase_order_id, old.purchase_order_id);
  if st not in ('DRAFT') then
    if tg_op = 'UPDATE' and new.received_quantity <> old.received_quantity and new.quantity = old.quantity and new.unit_cost = old.unit_cost then return new; end if;
    raise exception using errcode = 'WE004', message = format('Purchase order is %s; lines are frozen', st);
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists trg_line on public.purchase_order_items; create trigger trg_line before insert or update on public.purchase_order_items for each row execute function app.compute_po_line();
drop trigger if exists trg_totals on public.purchase_order_items; create trigger trg_totals after insert or update or delete on public.purchase_order_items for each row execute function app.recompute_po_totals();
drop trigger if exists trg_guard on public.purchase_order_items; create trigger trg_guard before insert or update or delete on public.purchase_order_items for each row execute function app.guard_po_items();

create or replace function app.check_po_transition() returns trigger
language plpgsql as $$
declare ok boolean;
begin
  if new.status = old.status then return new; end if;
  ok := case old.status
    when 'DRAFT' then new.status in ('SENT','CANCELLED')
    when 'SENT' then new.status in ('CONFIRMED','CANCELLED')
    when 'CONFIRMED' then new.status in ('PARTIALLY_RECEIVED','RECEIVED','CANCELLED')
    when 'PARTIALLY_RECEIVED' then new.status in ('RECEIVED')
    else false end;
  if not ok then raise exception using errcode = 'WE003', message = format('Cannot move purchase order from %s to %s', old.status, new.status); end if;
  case new.status
    when 'SENT' then new.sent_at := coalesce(new.sent_at, now());
    when 'CONFIRMED' then new.confirmed_at := coalesce(new.confirmed_at, now());
    when 'RECEIVED' then new.received_at := coalesce(new.received_at, now());
    when 'CANCELLED' then new.cancelled_at := coalesce(new.cancelled_at, now());
    else null;
  end case;
  return new;
end $$;
drop trigger if exists trg_transition on public.purchase_orders;
create trigger trg_transition before update of status on public.purchase_orders for each row execute function app.check_po_transition();

-- Bill paid_total + status from supplier payments
create or replace function app.apply_supplier_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare b public.supplier_bills; paid numeric;
begin
  select * into b from public.supplier_bills where id = coalesce(new.bill_id, old.bill_id) for update;
  select coalesce(sum(amount), 0) into paid from public.supplier_payments where bill_id = b.id;
  if paid > b.total then raise exception using errcode = 'WE003', message = format('Payments (%s) exceed bill total (%s)', paid, b.total); end if;
  update public.supplier_bills set paid_total = paid,
    status = case when paid >= total and total > 0 then 'PAID'::public.supplier_bill_status when paid > 0 then 'PARTIALLY_PAID'::public.supplier_bill_status when status in ('PAID','PARTIALLY_PAID') then 'APPROVED'::public.supplier_bill_status else status end
  where id = b.id;
  return coalesce(new, old);
end $$;
drop trigger if exists trg_apply on public.supplier_payments;
create trigger trg_apply after insert or update or delete on public.supplier_payments for each row execute function app.apply_supplier_payment();

-- Create a PO from an event supplier requirement.
create or replace function public.create_purchase_order_from_requirement(p_requirement_id uuid, p_supplier_id uuid default null) returns public.purchase_orders
language plpgsql security definer set search_path = public as $$
declare r public.event_supplier_requirements; po public.purchase_orders; p public.event_projects; tax public.tax_rates; sup uuid; bi uuid;
begin
  perform app.assert_permission('procurement.orders.write');
  select * into r from public.event_supplier_requirements where id = p_requirement_id for update;
  if r.id is null then perform app.not_found('Supplier requirement', p_requirement_id); end if;
  if r.purchase_order_id is not null then select * into po from public.purchase_orders where id = r.purchase_order_id; return po; end if;
  sup := coalesce(p_supplier_id, r.supplier_id);
  if sup is null then raise exception using errcode = '22023', message = 'A supplier must be chosen'; end if;
  select * into p from public.event_projects where id = r.project_id;
  tax := app.default_tax_rate();
  insert into public.purchase_orders (supplier_id, event_project_id, supplier_requirement_id, currency, expected_delivery_at, delivery_address, created_by)
  values (sup, r.project_id, r.id, p.currency, p.setup_starts_at, p.venue_address, auth.uid()) returning * into po;
  select id into bi from public.event_budget_items where proposal_item_id = r.proposal_item_id limit 1;
  insert into public.purchase_order_items (purchase_order_id, description, category, quantity, unit_cost, tax_rate_id, tax_rate_percent, budget_item_id)
  values (po.id, r.description, r.category, greatest(r.quantity, 1), case when r.quantity = 0 then r.estimated_cost else round(r.estimated_cost / r.quantity, 3) end, tax.id, tax.rate_percent, bi);
  update public.event_supplier_requirements set supplier_id = sup, purchase_order_id = po.id, status = 'ORDERED' where id = r.id;
  select * into po from public.purchase_orders where id = po.id;
  return po;
end $$;

create or replace function public.transition_purchase_order(p_id uuid, p_status public.purchase_order_status) returns public.purchase_orders
language plpgsql security definer set search_path = public as $$
declare po public.purchase_orders;
begin
  if p_status in ('SENT','CONFIRMED','CANCELLED') then perform app.assert_permission('procurement.orders.approve'); else perform app.assert_permission('procurement.orders.write'); end if;
  update public.purchase_orders set status = p_status, approved_by = case when p_status = 'SENT' then auth.uid() else approved_by end, updated_by = auth.uid() where id = p_id returning * into po;
  if po.id is null then perform app.not_found('Purchase order', p_id); end if;
  if p_status = 'RECEIVED' then
    update public.purchase_order_items set received_quantity = quantity where purchase_order_id = po.id;
    update public.event_supplier_requirements set status = 'FULFILLED' where purchase_order_id = po.id;
  end if;
  return po;
end $$;

select app.apply_rls('public.suppliers', 'procurement.suppliers.read', 'procurement.suppliers.write');
select app.apply_rls('public.supplier_contacts', 'procurement.suppliers.read', 'procurement.suppliers.write');
select app.apply_rls('public.supplier_services', 'procurement.suppliers.read', 'procurement.suppliers.write');
select app.apply_rls('public.supplier_rate_cards', 'procurement.suppliers.read', 'procurement.suppliers.write');
select app.apply_rls('public.purchase_orders', 'procurement.orders.read', 'procurement.orders.write');
select app.apply_rls('public.purchase_order_items', 'procurement.orders.read', 'procurement.orders.write');
select app.apply_rls('public.supplier_bills', 'procurement.bills.read', 'procurement.bills.write');
select app.apply_rls('public.supplier_payments', 'procurement.bills.read', 'procurement.bills.write');

-- Deferred foreign keys from earlier domains
alter table public.equipment_maintenance_records drop constraint if exists equipment_maintenance_records_supplier_fk;
alter table public.equipment_maintenance_records add constraint equipment_maintenance_records_supplier_fk foreign key (supplier_id) references public.suppliers (id) on delete set null;
alter table public.event_proposal_items drop constraint if exists event_proposal_items_supplier_fk;
alter table public.event_proposal_items add constraint event_proposal_items_supplier_fk foreign key (supplier_id) references public.suppliers (id) on delete set null;
alter table public.event_budget_items drop constraint if exists event_budget_items_supplier_fk;
alter table public.event_budget_items add constraint event_budget_items_supplier_fk foreign key (supplier_id) references public.suppliers (id) on delete set null;
alter table public.event_supplier_requirements drop constraint if exists event_supplier_requirements_supplier_fk;
alter table public.event_supplier_requirements add constraint event_supplier_requirements_supplier_fk foreign key (supplier_id) references public.suppliers (id) on delete set null;
alter table public.event_supplier_requirements drop constraint if exists event_supplier_requirements_po_fk;
alter table public.event_supplier_requirements add constraint event_supplier_requirements_po_fk foreign key (purchase_order_id) references public.purchase_orders (id) on delete set null;

do $$
declare f text;
begin
  foreach f in array array['public.create_purchase_order_from_requirement(uuid,uuid)', 'public.transition_purchase_order(uuid,public.purchase_order_status)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
