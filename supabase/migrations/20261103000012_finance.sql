-- ============================================================================
-- 0012 FINANCE
-- financial_accounts, invoices(+items), payments, payment_allocations,
-- expense_categories, expenses, financial_transactions, project_cost_allocations,
-- credit_notes(+items), deposit_transactions, unified quotations views,
-- invoice issuing (immutable once issued), payments/allocations, profitability.
-- ============================================================================

do $$ begin create type public.invoice_kind as enum ('STANDARD','DEPOSIT','FINAL','PROFORMA'); exception when duplicate_object then null; end $$;
do $$ begin create type public.invoice_status as enum ('DRAFT','ISSUED','PARTIALLY_PAID','PAID','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_direction as enum ('INBOUND','OUTBOUND'); exception when duplicate_object then null; end $$;
do $$ begin create type public.payment_status as enum ('PENDING','CONFIRMED','FAILED','REFUNDED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.expense_status as enum ('DRAFT','SUBMITTED','APPROVED','REJECTED','PAID'); exception when duplicate_object then null; end $$;
do $$ begin create type public.credit_note_status as enum ('DRAFT','ISSUED','APPLIED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.account_type as enum ('BANK','CASH','MOBILE_MONEY','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.transaction_type as enum ('PAYMENT_IN','PAYMENT_OUT','EXPENSE','SUPPLIER_PAYMENT','REFUND','DEPOSIT_IN','DEPOSIT_OUT','TRANSFER','ADJUSTMENT'); exception when duplicate_object then null; end $$;
do $$ begin create type public.cost_source as enum ('EXPENSE','SUPPLIER_BILL','TIMESHEET','INTERNAL_EQUIPMENT','TRANSPORT','STAFF_ASSIGNMENT','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.deposit_transaction_type as enum ('RECEIVED','RETAINED','REFUNDED','WAIVED','APPLIED_TO_INVOICE'); exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
create table if not exists public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  type public.account_type not null default 'BANK',
  currency text not null default 'TND',
  bank_name text,
  iban text,
  bic text,
  opening_balance numeric(14,3) not null default 0,
  is_default boolean not null default false,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists financial_accounts_one_default on public.financial_accounts (is_default) where is_default;

-- ---------------------------------------------------------------------------
-- Invoices
-- ---------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique,
  draft_reference text not null default ('DRAFT-' || substr(gen_random_uuid()::text, 1, 8)),
  kind public.invoice_kind not null default 'STANDARD',
  status public.invoice_status not null default 'DRAFT',
  division public.business_division not null,
  customer_id uuid not null references public.customers (id) on delete restrict,
  contact_id uuid references public.customer_contacts (id) on delete set null,
  rental_order_id uuid references public.rental_orders (id) on delete set null,
  event_project_id uuid references public.event_projects (id) on delete set null,
  currency text not null default 'TND',
  issue_date date,
  due_date date,
  subtotal numeric(14,3) not null default 0,
  discount_total numeric(14,3) not null default 0,
  net_total numeric(14,3) not null default 0,
  tax_total numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  paid_total numeric(14,3) not null default 0,
  credited_total numeric(14,3) not null default 0,
  balance_due numeric(14,3) generated always as (total - paid_total - credited_total) stored,
  payment_terms text,
  notes text,
  internal_notes text,
  billing_address jsonb,
  customer_snapshot jsonb,
  document_id uuid,
  issued_at timestamptz,
  issued_by uuid references public.profiles (id) on delete set null,
  paid_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'DRAFT' or invoice_number is not null)
);
create index if not exists invoices_customer_idx on public.invoices (customer_id, issue_date desc);
create index if not exists invoices_status_idx on public.invoices (status, due_date);
create index if not exists invoices_order_idx on public.invoices (rental_order_id);
create index if not exists invoices_project_idx on public.invoices (event_project_id);
create index if not exists invoices_issue_date_idx on public.invoices (issue_date desc) where status <> 'DRAFT';

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  description text not null,
  equipment_id uuid references public.equipment (id) on delete set null,
  quantity numeric(12,2) not null default 1,
  unit text not null default 'unit',
  unit_price numeric(14,3) not null default 0,
  discount_percent numeric(6,2) not null default 0 check (discount_percent between 0 and 100),
  discount_amount numeric(14,3) not null default 0,
  tax_rate_id uuid references public.tax_rates (id) on delete set null,
  tax_rate_percent numeric(6,3) not null default 0,
  gross numeric(14,3) not null default 0,
  discount numeric(14,3) not null default 0,
  net numeric(14,3) not null default 0,
  tax numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  source_type text,
  source_id uuid,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists invoice_items_invoice_idx on public.invoice_items (invoice_id, sort_order);

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_number text not null unique,
  direction public.payment_direction not null default 'INBOUND',
  status public.payment_status not null default 'CONFIRMED',
  method public.payment_method not null default 'BANK_TRANSFER',
  amount numeric(14,3) not null check (amount > 0),
  currency text not null default 'TND',
  account_id uuid references public.financial_accounts (id) on delete set null,
  customer_id uuid references public.customers (id) on delete set null,
  supplier_id uuid references public.suppliers (id) on delete set null,
  rental_order_id uuid references public.rental_orders (id) on delete set null,
  event_project_id uuid references public.event_projects (id) on delete set null,
  rental_deposit_id uuid references public.rental_deposits (id) on delete set null,
  received_at timestamptz not null default now(),
  reference text,
  provider text not null default 'manual',
  provider_reference text,
  allocated_total numeric(14,3) not null default 0,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (allocated_total <= amount)
);
create index if not exists payments_customer_idx on public.payments (customer_id, received_at desc);
create index if not exists payments_received_idx on public.payments (received_at desc);
create index if not exists payments_order_idx on public.payments (rental_order_id);
create index if not exists payments_project_idx on public.payments (event_project_id);

create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete cascade,
  invoice_id uuid references public.invoices (id) on delete restrict,
  supplier_bill_id uuid references public.supplier_bills (id) on delete restrict,
  amount numeric(14,3) not null check (amount > 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (invoice_id is not null or supplier_bill_id is not null),
  unique (payment_id, invoice_id),
  unique (payment_id, supplier_bill_id)
);
create index if not exists payment_allocations_invoice_idx on public.payment_allocations (invoice_id);

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  parent_id uuid references public.expense_categories (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_number text not null unique,
  status public.expense_status not null default 'DRAFT',
  category_id uuid references public.expense_categories (id) on delete set null,
  description text not null,
  amount numeric(14,3) not null check (amount >= 0),
  tax_amount numeric(14,3) not null default 0 check (tax_amount >= 0),
  total numeric(14,3) generated always as (amount + tax_amount) stored,
  currency text not null default 'TND',
  expense_date date not null default current_date,
  supplier_id uuid references public.suppliers (id) on delete set null,
  event_project_id uuid references public.event_projects (id) on delete set null,
  rental_order_id uuid references public.rental_orders (id) on delete set null,
  budget_item_id uuid references public.event_budget_items (id) on delete set null,
  paid_from_account_id uuid references public.financial_accounts (id) on delete set null,
  payment_id uuid references public.payments (id) on delete set null,
  receipt_path text,
  submitted_by uuid references public.profiles (id) on delete set null,
  submitted_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  rejection_reason text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists expenses_status_idx on public.expenses (status, expense_date desc);
create index if not exists expenses_project_idx on public.expenses (event_project_id);
create index if not exists expenses_order_idx on public.expenses (rental_order_id);

-- ---------------------------------------------------------------------------
-- Ledger-like transaction log and cost allocations
-- ---------------------------------------------------------------------------
create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.financial_accounts (id) on delete set null,
  type public.transaction_type not null,
  amount numeric(14,3) not null,
  currency text not null default 'TND',
  occurred_at timestamptz not null default now(),
  reference_type text,
  reference_id uuid,
  description text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists financial_transactions_account_idx on public.financial_transactions (account_id, occurred_at desc);
create index if not exists financial_transactions_occurred_idx on public.financial_transactions (occurred_at desc);
create unique index if not exists financial_transactions_ref_uidx on public.financial_transactions (reference_type, reference_id, type) where reference_id is not null;

create table if not exists public.project_cost_allocations (
  id uuid primary key default gen_random_uuid(),
  event_project_id uuid references public.event_projects (id) on delete cascade,
  rental_order_id uuid references public.rental_orders (id) on delete cascade,
  budget_item_id uuid references public.event_budget_items (id) on delete set null,
  source_type public.cost_source not null,
  source_id uuid,
  category text,
  description text,
  amount numeric(14,3) not null,
  currency text not null default 'TND',
  occurred_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (event_project_id is not null or rental_order_id is not null)
);
create index if not exists project_cost_allocations_project_idx on public.project_cost_allocations (event_project_id);
create index if not exists project_cost_allocations_order_idx on public.project_cost_allocations (rental_order_id);
create unique index if not exists project_cost_allocations_source_uidx on public.project_cost_allocations (source_type, source_id) where source_id is not null;

-- ---------------------------------------------------------------------------
-- Credit notes & deposits
-- ---------------------------------------------------------------------------
create table if not exists public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  credit_note_number text unique,
  status public.credit_note_status not null default 'DRAFT',
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  customer_id uuid not null references public.customers (id) on delete restrict,
  currency text not null default 'TND',
  issue_date date,
  reason text not null,
  subtotal numeric(14,3) not null default 0,
  discount_total numeric(14,3) not null default 0,
  net_total numeric(14,3) not null default 0,
  tax_total numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  document_id uuid,
  issued_at timestamptz,
  issued_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'DRAFT' or credit_note_number is not null)
);
create index if not exists credit_notes_invoice_idx on public.credit_notes (invoice_id);

create table if not exists public.credit_note_items (
  id uuid primary key default gen_random_uuid(),
  credit_note_id uuid not null references public.credit_notes (id) on delete cascade,
  description text not null,
  quantity numeric(12,2) not null default 1,
  unit_price numeric(14,3) not null default 0,
  discount_percent numeric(6,2) not null default 0,
  discount_amount numeric(14,3) not null default 0,
  tax_rate_id uuid references public.tax_rates (id) on delete set null,
  tax_rate_percent numeric(6,3) not null default 0,
  gross numeric(14,3) not null default 0,
  discount numeric(14,3) not null default 0,
  net numeric(14,3) not null default 0,
  tax numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.deposit_transactions (
  id uuid primary key default gen_random_uuid(),
  rental_deposit_id uuid not null references public.rental_deposits (id) on delete cascade,
  type public.deposit_transaction_type not null,
  amount numeric(14,3) not null check (amount >= 0),
  payment_id uuid references public.payments (id) on delete set null,
  invoice_id uuid references public.invoices (id) on delete set null,
  occurred_at timestamptz not null default now(),
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists deposit_transactions_deposit_idx on public.deposit_transactions (rental_deposit_id);

select app.attach_standard_triggers(t) from unnest(array[
  'public.financial_accounts','public.invoices','public.invoice_items','public.payments','public.expenses','public.project_cost_allocations','public.credit_notes','public.credit_note_items']::regclass[]) t;
select app.attach_audit(t) from unnest(array[
  'public.financial_accounts','public.invoices','public.invoice_items','public.payments','public.payment_allocations','public.expenses','public.credit_notes','public.deposit_transactions','public.financial_transactions']::regclass[]) t;

-- Deferred FKs from earlier domains
alter table public.rental_deposits drop constraint if exists rental_deposits_payment_fk;
alter table public.rental_deposits add constraint rental_deposits_payment_fk foreign key (payment_id) references public.payments (id) on delete set null;
alter table public.rental_deposits drop constraint if exists rental_deposits_refund_fk;
alter table public.rental_deposits add constraint rental_deposits_refund_fk foreign key (refund_payment_id) references public.payments (id) on delete set null;
alter table public.rental_orders drop constraint if exists rental_orders_final_invoice_fk;
alter table public.rental_orders add constraint rental_orders_final_invoice_fk foreign key (final_invoice_id) references public.invoices (id) on delete set null;
alter table public.supplier_payments drop constraint if exists supplier_payments_payment_fk;
alter table public.supplier_payments add constraint supplier_payments_payment_fk foreign key (payment_id) references public.payments (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Numbering (issued documents only)
-- ---------------------------------------------------------------------------
create or replace function app.number_payment() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.payment_number is null or new.payment_number = '' then new.payment_number := app.next_document_number('payment'); end if; return new; end $$;
create or replace function app.number_expense() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.expense_number is null or new.expense_number = '' then new.expense_number := app.next_document_number('expense'); end if; return new; end $$;
drop trigger if exists trg_number on public.payments; create trigger trg_number before insert on public.payments for each row execute function app.number_payment();
drop trigger if exists trg_number on public.expenses; create trigger trg_number before insert on public.expenses for each row execute function app.number_expense();

-- ---------------------------------------------------------------------------
-- Invoice arithmetic & immutability
-- ---------------------------------------------------------------------------
create or replace function app.compute_invoice_line() returns trigger
language plpgsql as $$
declare t app.line_totals;
begin
  if new.tax_rate_id is not null then select rate_percent into new.tax_rate_percent from public.tax_rates where id = new.tax_rate_id; end if;
  -- quantity may be negative for "deposit already invoiced" lines; compute on absolute then sign.
  t := app.compute_line(abs(new.quantity), abs(new.unit_price), new.discount_percent, new.discount_amount, new.tax_rate_percent, 3);
  if sign(new.quantity) * sign(new.unit_price) < 0 then
    new.gross := -t.gross; new.discount := -t.discount; new.net := -t.net; new.tax := -t.tax; new.total := -t.total;
  else
    new.gross := t.gross; new.discount := t.discount; new.net := t.net; new.tax := t.tax; new.total := t.total;
  end if;
  return new;
end $$;

create or replace function app.recompute_invoice_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare iid uuid := coalesce(new.invoice_id, old.invoice_id);
begin
  update public.invoices i set subtotal = s.subtotal, discount_total = s.discount, net_total = s.net, tax_total = s.tax, total = s.total
  from (select coalesce(sum(gross),0) subtotal, coalesce(sum(discount),0) discount, coalesce(sum(net),0) net, coalesce(sum(tax),0) tax, coalesce(sum(total),0) total from public.invoice_items where invoice_id = iid) s
  where i.id = iid;
  return null;
end $$;

create or replace function app.guard_invoice_items() returns trigger
language plpgsql as $$
declare st public.invoice_status;
begin
  select status into st from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  if st <> 'DRAFT' then raise exception using errcode = 'WE004', message = format('Invoice is %s; issued invoices are immutable (use a credit note)', st); end if;
  return coalesce(new, old);
end $$;

-- Header: once issued, monetary & identity columns are frozen; only status/payment tracking fields may move.
create or replace function app.guard_invoice_header() returns trigger
language plpgsql as $$
begin
  if old.status <> 'DRAFT' then
    if new.customer_id <> old.customer_id or new.kind <> old.kind or new.currency <> old.currency or new.issue_date is distinct from old.issue_date
       or new.subtotal <> old.subtotal or new.discount_total <> old.discount_total or new.net_total <> old.net_total or new.tax_total <> old.tax_total or new.total <> old.total
       or new.invoice_number is distinct from old.invoice_number or new.customer_snapshot is distinct from old.customer_snapshot
       or new.rental_order_id is distinct from old.rental_order_id or new.event_project_id is distinct from old.event_project_id then
      raise exception using errcode = 'WE004', message = 'Issued invoices cannot be modified; issue a credit note or cancel';
    end if;
  end if;
  if new.status <> old.status then
    case
      when old.status = 'DRAFT' and new.status in ('ISSUED','CANCELLED') then null;
      when old.status = 'ISSUED' and new.status in ('PARTIALLY_PAID','PAID','CANCELLED') then null;
      when old.status = 'PARTIALLY_PAID' and new.status in ('PAID','ISSUED') then null;
      when old.status = 'PAID' and new.status in ('PARTIALLY_PAID','ISSUED') then null;
      else raise exception using errcode = 'WE003', message = format('Cannot move invoice from %s to %s', old.status, new.status);
    end case;
    if new.status = 'PAID' then new.paid_at := coalesce(new.paid_at, now()); end if;
    if new.status = 'CANCELLED' then new.cancelled_at := coalesce(new.cancelled_at, now()); end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_line on public.invoice_items; create trigger trg_line before insert or update on public.invoice_items for each row execute function app.compute_invoice_line();
drop trigger if exists trg_totals on public.invoice_items; create trigger trg_totals after insert or update or delete on public.invoice_items for each row execute function app.recompute_invoice_totals();
drop trigger if exists trg_guard on public.invoice_items; create trigger trg_guard before insert or update or delete on public.invoice_items for each row execute function app.guard_invoice_items();
drop trigger if exists trg_guard_header on public.invoices; create trigger trg_guard_header before update on public.invoices for each row execute function app.guard_invoice_header();

-- Credit note arithmetic (same engine)
create or replace function app.compute_credit_line() returns trigger
language plpgsql as $$
declare t app.line_totals;
begin
  if new.tax_rate_id is not null then select rate_percent into new.tax_rate_percent from public.tax_rates where id = new.tax_rate_id; end if;
  t := app.compute_line(new.quantity, new.unit_price, new.discount_percent, new.discount_amount, new.tax_rate_percent, 3);
  new.gross := t.gross; new.discount := t.discount; new.net := t.net; new.tax := t.tax; new.total := t.total;
  return new;
end $$;
create or replace function app.recompute_credit_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid := coalesce(new.credit_note_id, old.credit_note_id);
begin
  update public.credit_notes c set subtotal = s.subtotal, discount_total = s.discount, net_total = s.net, tax_total = s.tax, total = s.total
  from (select coalesce(sum(gross),0) subtotal, coalesce(sum(discount),0) discount, coalesce(sum(net),0) net, coalesce(sum(tax),0) tax, coalesce(sum(total),0) total from public.credit_note_items where credit_note_id = cid) s
  where c.id = cid;
  return null;
end $$;
create or replace function app.guard_credit_items() returns trigger
language plpgsql as $$
declare st public.credit_note_status;
begin
  select status into st from public.credit_notes where id = coalesce(new.credit_note_id, old.credit_note_id);
  if st <> 'DRAFT' then raise exception using errcode = 'WE004', message = format('Credit note is %s and immutable', st); end if;
  return coalesce(new, old);
end $$;
drop trigger if exists trg_line on public.credit_note_items; create trigger trg_line before insert or update on public.credit_note_items for each row execute function app.compute_credit_line();
drop trigger if exists trg_totals on public.credit_note_items; create trigger trg_totals after insert or update or delete on public.credit_note_items for each row execute function app.recompute_credit_totals();
drop trigger if exists trg_guard on public.credit_note_items; create trigger trg_guard before insert or update or delete on public.credit_note_items for each row execute function app.guard_credit_items();

-- ---------------------------------------------------------------------------
-- Payments → invoices / bills / ledger
-- ---------------------------------------------------------------------------
create or replace function app.apply_payment_allocation() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.payment_id, old.payment_id); iid uuid := coalesce(new.invoice_id, old.invoice_id); bid uuid := coalesce(new.supplier_bill_id, old.supplier_bill_id);
  p public.payments; inv public.invoices; alloc numeric; paid numeric;
begin
  select * into p from public.payments where id = pid for update;
  select coalesce(sum(amount), 0) into alloc from public.payment_allocations where payment_id = pid;
  if alloc > p.amount then raise exception using errcode = 'WE003', message = format('Allocations (%s) exceed payment amount (%s)', alloc, p.amount); end if;
  update public.payments set allocated_total = alloc where id = pid;
  if iid is not null then
    select * into inv from public.invoices where id = iid for update;
    if inv.status in ('DRAFT','CANCELLED') then raise exception using errcode = 'WE003', message = 'Payments can only be allocated to issued invoices'; end if;
    select coalesce(sum(a.amount), 0) into paid from public.payment_allocations a join public.payments pp on pp.id = a.payment_id where a.invoice_id = iid and pp.status = 'CONFIRMED';
    if paid > inv.total - inv.credited_total + 0.0005 then raise exception using errcode = 'WE003', message = format('Allocated payments (%s) exceed invoice balance (%s)', paid, inv.total - inv.credited_total); end if;
    update public.invoices set paid_total = paid,
      status = (case when paid + credited_total >= total and total > 0 then 'PAID' when paid > 0 then 'PARTIALLY_PAID' else 'ISSUED' end)::public.invoice_status
    where id = iid;
  end if;
  if bid is not null then
    insert into public.supplier_payments (bill_id, payment_id, amount, currency, method, paid_at, reference, created_by)
    values (bid, pid, coalesce(new.amount, 0), p.currency, p.method, p.received_at, p.reference, auth.uid())
    on conflict do nothing;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists trg_apply on public.payment_allocations;
create trigger trg_apply after insert or update or delete on public.payment_allocations for each row execute function app.apply_payment_allocation();

-- Ledger entries for confirmed payments
create or replace function app.payment_ledger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'CONFIRMED' and (tg_op = 'INSERT' or old.status <> 'CONFIRMED') then
    insert into public.financial_transactions (account_id, type, amount, currency, occurred_at, reference_type, reference_id, description, created_by)
    values (new.account_id,
      case when new.direction = 'INBOUND' then (case when new.rental_deposit_id is not null then 'DEPOSIT_IN' else 'PAYMENT_IN' end)::public.transaction_type
           else (case when new.rental_deposit_id is not null then 'DEPOSIT_OUT' when new.supplier_id is not null then 'SUPPLIER_PAYMENT' else 'PAYMENT_OUT' end)::public.transaction_type end,
      case when new.direction = 'INBOUND' then new.amount else -new.amount end, new.currency, new.received_at, 'PAYMENT', new.id, coalesce(new.reference, new.payment_number), auth.uid())
    on conflict do nothing;
  elsif tg_op = 'UPDATE' and old.status = 'CONFIRMED' and new.status in ('CANCELLED','FAILED') then
    delete from public.financial_transactions where reference_type = 'PAYMENT' and reference_id = new.id;
    delete from public.payment_allocations where payment_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_ledger on public.payments;
create trigger trg_ledger after insert or update of status on public.payments for each row execute function app.payment_ledger();

-- ---------------------------------------------------------------------------
-- Cost allocations (actual costs) from bills, expenses, timesheets, equipment, transport
-- ---------------------------------------------------------------------------
create or replace function app.upsert_cost_allocation(p_source public.cost_source, p_source_id uuid, p_project uuid, p_order uuid, p_amount numeric, p_category text, p_description text, p_budget_item uuid default null, p_at timestamptz default now())
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_project is null and p_order is null then
    delete from public.project_cost_allocations where source_type = p_source and source_id = p_source_id;
    return;
  end if;
  insert into public.project_cost_allocations (event_project_id, rental_order_id, budget_item_id, source_type, source_id, category, description, amount, occurred_at, created_by)
  values (p_project, p_order, p_budget_item, p_source, p_source_id, p_category, p_description, round(coalesce(p_amount, 0), 3), p_at, auth.uid())
  on conflict (source_type, source_id) where source_id is not null do update
    set event_project_id = excluded.event_project_id, rental_order_id = excluded.rental_order_id, budget_item_id = coalesce(excluded.budget_item_id, public.project_cost_allocations.budget_item_id),
        amount = excluded.amount, category = excluded.category, description = excluded.description, occurred_at = excluded.occurred_at, updated_at = now();
end $$;

create or replace function app.rollup_actual_costs() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.event_project_id, old.event_project_id); bid uuid := coalesce(new.budget_item_id, old.budget_item_id);
begin
  if pid is not null then
    update public.event_projects set actual_cost = coalesce((select sum(amount) from public.project_cost_allocations where event_project_id = pid), 0) where id = pid;
  end if;
  if bid is not null then
    update public.event_budget_items set actual_cost = coalesce((select sum(amount) from public.project_cost_allocations where budget_item_id = bid), 0) where id = bid;
  end if;
  if tg_op = 'UPDATE' and old.budget_item_id is not null and old.budget_item_id is distinct from new.budget_item_id then
    update public.event_budget_items set actual_cost = coalesce((select sum(amount) from public.project_cost_allocations where budget_item_id = old.budget_item_id), 0) where id = old.budget_item_id;
  end if;
  return null;
end $$;
drop trigger if exists trg_rollup on public.project_cost_allocations;
create trigger trg_rollup after insert or update or delete on public.project_cost_allocations for each row execute function app.rollup_actual_costs();

create or replace function app.cost_from_supplier_bill() returns trigger
language plpgsql security definer set search_path = public as $$
declare bi uuid;
begin
  if new.status in ('APPROVED','PARTIALLY_PAID','PAID') then
    select budget_item_id into bi from public.purchase_order_items where purchase_order_id = new.purchase_order_id and budget_item_id is not null limit 1;
    perform app.upsert_cost_allocation('SUPPLIER_BILL', new.id, new.event_project_id, new.rental_order_id, new.net_total, coalesce(new.category, 'SUPPLIER'), format('Bill %s', new.bill_number), bi, new.bill_date::timestamptz);
  else
    delete from public.project_cost_allocations where source_type = 'SUPPLIER_BILL' and source_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_cost on public.supplier_bills;
create trigger trg_cost after insert or update on public.supplier_bills for each row execute function app.cost_from_supplier_bill();

create or replace function app.cost_from_expense() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('APPROVED','PAID') then
    perform app.upsert_cost_allocation('EXPENSE', new.id, new.event_project_id, new.rental_order_id, new.amount, coalesce((select code from public.expense_categories where id = new.category_id), 'EXPENSE'), new.description, new.budget_item_id, new.expense_date::timestamptz);
  else
    delete from public.project_cost_allocations where source_type = 'EXPENSE' and source_id = new.id;
  end if;
  if new.status = 'PAID' and (tg_op = 'INSERT' or old.status <> 'PAID') then
    insert into public.financial_transactions (account_id, type, amount, currency, occurred_at, reference_type, reference_id, description, created_by)
    values (new.paid_from_account_id, 'EXPENSE', -new.total, new.currency, coalesce(new.paid_at, now()), 'EXPENSE', new.id, new.description, auth.uid()) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists trg_cost on public.expenses;
create trigger trg_cost after insert or update on public.expenses for each row execute function app.cost_from_expense();

create or replace function app.expense_status_timestamps() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and old.status in ('APPROVED','PAID') and new.status in ('APPROVED','PAID') and (new.amount <> old.amount or new.tax_amount <> old.tax_amount) then
    raise exception using errcode = 'WE004', message = 'Approved expenses cannot change amount';
  end if;
  if new.status = 'SUBMITTED' and (tg_op = 'INSERT' or old.status <> 'SUBMITTED') then new.submitted_at := now(); new.submitted_by := coalesce(new.submitted_by, auth.uid()); end if;
  if new.status = 'APPROVED' and (tg_op = 'INSERT' or old.status <> 'APPROVED') then new.approved_at := now(); new.approved_by := coalesce(new.approved_by, auth.uid()); end if;
  if new.status = 'PAID' and (tg_op = 'INSERT' or old.status <> 'PAID') then new.paid_at := coalesce(new.paid_at, now()); end if;
  return new;
end $$;
drop trigger if exists trg_status on public.expenses;
create trigger trg_status before insert or update on public.expenses for each row execute function app.expense_status_timestamps();

create or replace function app.cost_from_timesheet() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid; oid uuid;
begin
  pid := coalesce(new.event_project_id, (select event_project_id from public.staff_assignments where id = new.assignment_id));
  oid := coalesce(new.rental_order_id, (select rental_order_id from public.staff_assignments where id = new.assignment_id));
  if new.status = 'APPROVED' then
    perform app.upsert_cost_allocation('TIMESHEET', new.id, pid, oid, new.cost, 'STAFF', format('%s h on %s', new.hours, new.work_date), null, new.work_date::timestamptz);
  else
    delete from public.project_cost_allocations where source_type = 'TIMESHEET' and source_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_cost on public.staff_timesheets;
create trigger trg_cost after insert or update on public.staff_timesheets for each row execute function app.cost_from_timesheet();

-- Internal equipment use: costed when reserved, never an expense.
create or replace function app.cost_from_equipment_requirement() returns trigger
language plpgsql security definer set search_path = public as $$
declare bi uuid;
begin
  if new.status in ('RESERVED','ALLOCATED','FULFILLED') then
    select id into bi from public.event_budget_items where proposal_item_id = new.proposal_item_id limit 1;
    perform app.upsert_cost_allocation('INTERNAL_EQUIPMENT', new.id, new.project_id, null, new.internal_cost, 'EQUIPMENT',
      format('Internal use: %s × %s', new.quantity, (select name from public.equipment where id = new.equipment_id)), bi, new.starts_at);
  else
    delete from public.project_cost_allocations where source_type = 'INTERNAL_EQUIPMENT' and source_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_cost on public.event_equipment_requirements;
create trigger trg_cost after insert or update on public.event_equipment_requirements for each row execute function app.cost_from_equipment_requirement();

create or replace function app.cost_from_delivery() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.cost > 0 and new.status in ('DELIVERED','RETURNED') then
    perform app.upsert_cost_allocation('TRANSPORT', new.id, new.event_project_id, new.rental_order_id, new.cost, 'TRANSPORT', format('Delivery %s', new.delivery_number), null, coalesce(new.completed_at, now()));
  else
    delete from public.project_cost_allocations where source_type = 'TRANSPORT' and source_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_cost on public.deliveries;
create trigger trg_cost after insert or update on public.deliveries for each row execute function app.cost_from_delivery();

-- ---------------------------------------------------------------------------
-- Workflow functions
-- ---------------------------------------------------------------------------
create or replace function app.customer_snapshot(p_customer_id uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', c.id, 'number', c.customer_number, 'name', coalesce(c.legal_name, c.display_name), 'displayName', c.display_name, 'taxId', c.tax_id,
    'email', c.email, 'phone', c.phone, 'type', c.type,
    'address', (select to_jsonb(a) - 'id' - 'customer_id' - 'created_at' - 'updated_at' from public.customer_addresses a where a.customer_id = c.id order by a.is_billing desc, a.is_default desc limit 1))
  from public.customers c where c.id = p_customer_id
$$;

create or replace function public.create_invoice_from_rental_order(p_order_id uuid, p_kind public.invoice_kind default 'FINAL') returns public.invoices
language plpgsql security definer set search_path = public as $$
declare o public.rental_orders; inv public.invoices; it record; tax public.tax_rates; v_due int; v_sort int := 0; dep_inv public.invoices;
begin
  perform app.assert_permission('finance.invoices.write');
  select * into o from public.rental_orders where id = p_order_id;
  if o.id is null then perform app.not_found('Rental order', p_order_id); end if;
  tax := app.default_tax_rate();
  v_due := coalesce((select (value ->> 'defaultDueDays')::int from public.settings where key = 'finance.payment_terms'), 30);
  insert into public.invoices (kind, division, customer_id, contact_id, rental_order_id, currency, issue_date, due_date, payment_terms, billing_address, notes, created_by)
  values (p_kind, 'RENTAL', o.customer_id, o.contact_id, o.id, o.currency, current_date, current_date + v_due, o.payment_terms, o.delivery_address,
          format('Rental order %s — %s to %s', o.order_number, to_char(o.starts_at at time zone 'Africa/Tunis', 'DD/MM/YYYY'), to_char(o.ends_at at time zone 'Africa/Tunis', 'DD/MM/YYYY')), auth.uid())
  returning * into inv;
  if p_kind = 'DEPOSIT' then
    insert into public.invoice_items (invoice_id, description, quantity, unit_price, tax_rate_id, tax_rate_percent, source_type, source_id, sort_order)
    values (inv.id, format('Acompte — commande de location %s', o.order_number), 1, round(o.net_total * coalesce((select (value ->> 'depositPercent')::numeric from public.settings where key = 'rental.policy'), 30) / 100, 3), tax.id, tax.rate_percent, 'RENTAL_ORDER', o.id, 1);
  else
    for it in select * from public.rental_order_items where order_id = o.id order by sort_order loop
      v_sort := v_sort + 1;
      insert into public.invoice_items (invoice_id, description, equipment_id, quantity, unit, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, source_type, source_id, sort_order)
      values (inv.id, format('%s (%s jour(s))', it.description, it.days), it.equipment_id, it.quantity, 'unit', it.unit_price, it.discount_percent, it.discount_amount, it.tax_rate_id, it.tax_rate_percent, 'RENTAL_ORDER_ITEM', it.id, v_sort);
    end loop;
    for it in select * from public.rental_incidents where order_id = o.id and charge_to_customer and not invoiced and charge_amount > 0 loop
      v_sort := v_sort + 1;
      insert into public.invoice_items (invoice_id, description, quantity, unit_price, tax_rate_id, tax_rate_percent, source_type, source_id, sort_order)
      values (inv.id, format('%s — %s', it.type, it.title), 1, it.charge_amount, tax.id, tax.rate_percent, 'RENTAL_INCIDENT', it.id, v_sort);
      update public.rental_incidents set invoiced = true where id = it.id;
    end loop;
    -- Net off previously issued deposit invoices.
    for dep_inv in select * from public.invoices where rental_order_id = o.id and kind = 'DEPOSIT' and status in ('ISSUED','PARTIALLY_PAID','PAID') loop
      v_sort := v_sort + 1;
      insert into public.invoice_items (invoice_id, description, quantity, unit_price, tax_rate_percent, source_type, source_id, sort_order)
      select inv.id, format('Acompte déjà facturé (%s)', dep_inv.invoice_number), -1, ii.net, ii.tax_rate_percent, 'DEPOSIT_INVOICE', dep_inv.id, v_sort
      from public.invoice_items ii where ii.invoice_id = dep_inv.id;
    end loop;
    if p_kind = 'FINAL' then update public.rental_orders set final_invoice_id = inv.id where id = o.id; end if;
  end if;
  select * into inv from public.invoices where id = inv.id;
  return inv;
end $$;

create or replace function public.create_invoice_from_event_project(p_project_id uuid, p_kind public.invoice_kind default 'FINAL', p_percent numeric default 100) returns public.invoices
language plpgsql security definer set search_path = public as $$
declare p public.event_projects; inv public.invoices; it record; tax public.tax_rates; v_due int; v_sort int := 0; dep_inv public.invoices; v public.event_proposal_versions;
begin
  perform app.assert_permission('finance.invoices.write');
  select * into p from public.event_projects where id = p_project_id;
  if p.id is null then perform app.not_found('Event project', p_project_id); end if;
  if p.approved_version_id is null then raise exception using errcode = 'WE003', message = 'Project has no approved proposal to invoice'; end if;
  select * into v from public.event_proposal_versions where id = p.approved_version_id;
  tax := app.default_tax_rate();
  v_due := coalesce((select (value ->> 'defaultDueDays')::int from public.settings where key = 'finance.payment_terms'), 30);
  insert into public.invoices (kind, division, customer_id, contact_id, event_project_id, currency, issue_date, due_date, billing_address, notes, created_by)
  values (p_kind, 'EVENT_PRODUCTION', p.customer_id, p.contact_id, p.id, p.currency, current_date, current_date + v_due, p.venue_address,
          format('Event project %s — %s', p.project_number, p.title), auth.uid())
  returning * into inv;
  if p_kind = 'DEPOSIT' then
    insert into public.invoice_items (invoice_id, description, quantity, unit_price, tax_rate_id, tax_rate_percent, source_type, source_id, sort_order)
    values (inv.id, format('Acompte %s%% — %s', p_percent, p.title), 1, round(v.net_total * p_percent / 100, 3), tax.id, tax.rate_percent, 'EVENT_PROJECT', p.id, 1);
  else
    for it in select * from public.event_proposal_items where version_id = v.id and not is_optional order by sort_order loop
      v_sort := v_sort + 1;
      insert into public.invoice_items (invoice_id, description, equipment_id, quantity, unit, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, source_type, source_id, sort_order)
      values (inv.id, it.description, it.equipment_id, it.quantity * it.duration, it.unit, it.unit_price, it.discount_percent, it.discount_amount, it.tax_rate_id, it.tax_rate_percent, 'PROPOSAL_ITEM', it.id, v_sort);
    end loop;
    for dep_inv in select * from public.invoices where event_project_id = p.id and kind = 'DEPOSIT' and status in ('ISSUED','PARTIALLY_PAID','PAID') loop
      v_sort := v_sort + 1;
      insert into public.invoice_items (invoice_id, description, quantity, unit_price, tax_rate_percent, source_type, source_id, sort_order)
      select inv.id, format('Acompte déjà facturé (%s)', dep_inv.invoice_number), -1, ii.net, ii.tax_rate_percent, 'DEPOSIT_INVOICE', dep_inv.id, v_sort
      from public.invoice_items ii where ii.invoice_id = dep_inv.id;
    end loop;
  end if;
  select * into inv from public.invoices where id = inv.id;
  return inv;
end $$;

create or replace function public.issue_invoice(p_invoice_id uuid) returns public.invoices
language plpgsql security definer set search_path = public as $$
declare inv public.invoices; v_due int;
begin
  perform app.assert_permission('finance.invoices.issue');
  select * into inv from public.invoices where id = p_invoice_id for update;
  if inv.id is null then perform app.not_found('Invoice', p_invoice_id); end if;
  if inv.status <> 'DRAFT' then raise exception using errcode = 'WE003', message = format('Invoice is already %s', inv.status); end if;
  if not exists (select 1 from public.invoice_items where invoice_id = inv.id) then raise exception using errcode = 'WE003', message = 'Invoice has no lines'; end if;
  v_due := coalesce((select (value ->> 'defaultDueDays')::int from public.settings where key = 'finance.payment_terms'), 30);
  update public.invoices
  set invoice_number = app.next_document_number('invoice'), issue_date = coalesce(issue_date, current_date), due_date = coalesce(due_date, current_date + v_due),
      customer_snapshot = app.customer_snapshot(customer_id), status = 'ISSUED', issued_at = now(), issued_by = auth.uid(), updated_by = auth.uid()
  where id = inv.id returning * into inv;
  return inv;
end $$;

create or replace function public.cancel_invoice(p_invoice_id uuid, p_reason text) returns public.invoices
language plpgsql security definer set search_path = public as $$
declare inv public.invoices;
begin
  perform app.assert_permission('finance.invoices.cancel');
  select * into inv from public.invoices where id = p_invoice_id for update;
  if inv.id is null then perform app.not_found('Invoice', p_invoice_id); end if;
  if inv.paid_total > 0 then raise exception using errcode = 'WE003', message = 'Invoice has payments allocated; refund or reallocate them first'; end if;
  if inv.status = 'CANCELLED' then return inv; end if;
  update public.invoices set status = 'CANCELLED', cancellation_reason = p_reason, updated_by = auth.uid() where id = inv.id returning * into inv;
  return inv;
end $$;

-- Record a payment and allocate it. p_payload:
-- {direction, method, amount, currency, accountId, customerId, supplierId, rentalOrderId, eventProjectId, rentalDepositId,
--  receivedAt, reference, notes, allocations:[{invoiceId|supplierBillId, amount}]}
create or replace function public.record_payment(p_payload jsonb) returns public.payments
language plpgsql security definer set search_path = public as $$
declare p public.payments; a jsonb; acct uuid; dep public.rental_deposits;
begin
  perform app.assert_permission('finance.payments.write', 'rental.deposits.write', 'procurement.bills.write');
  acct := coalesce((p_payload ->> 'accountId')::uuid, (select id from public.financial_accounts where is_default limit 1));
  insert into public.payments (direction, status, method, amount, currency, account_id, customer_id, supplier_id, rental_order_id, event_project_id, rental_deposit_id, received_at, reference, notes, metadata, recorded_by, created_by)
  values (coalesce((p_payload ->> 'direction')::public.payment_direction, 'INBOUND'), coalesce((p_payload ->> 'status')::public.payment_status, 'CONFIRMED'),
    coalesce((p_payload ->> 'method')::public.payment_method, 'BANK_TRANSFER'), (p_payload ->> 'amount')::numeric, coalesce(p_payload ->> 'currency', 'TND'), acct,
    (p_payload ->> 'customerId')::uuid, (p_payload ->> 'supplierId')::uuid, (p_payload ->> 'rentalOrderId')::uuid, (p_payload ->> 'eventProjectId')::uuid, (p_payload ->> 'rentalDepositId')::uuid,
    coalesce((p_payload ->> 'receivedAt')::timestamptz, now()), p_payload ->> 'reference', p_payload ->> 'notes', coalesce(p_payload -> 'metadata', '{}'::jsonb), auth.uid(), auth.uid())
  returning * into p;
  for a in select * from jsonb_array_elements(coalesce(p_payload -> 'allocations', '[]'::jsonb)) loop
    insert into public.payment_allocations (payment_id, invoice_id, supplier_bill_id, amount, created_by)
    values (p.id, (a ->> 'invoiceId')::uuid, (a ->> 'supplierBillId')::uuid, (a ->> 'amount')::numeric, auth.uid());
  end loop;
  if p.rental_deposit_id is not null and p.direction = 'INBOUND' then
    select * into dep from public.rental_deposits where id = p.rental_deposit_id for update;
    insert into public.deposit_transactions (rental_deposit_id, type, amount, payment_id, notes, created_by) values (dep.id, 'RECEIVED', p.amount, p.id, p.notes, auth.uid());
    update public.rental_deposits set status = 'HELD', received_at = p.received_at, payment_id = p.id, method = p.method::text, updated_by = auth.uid() where id = dep.id;
    update public.rental_orders set deposit_status = 'HELD' where id = dep.order_id;
  end if;
  select * into p from public.payments where id = p.id;
  return p;
end $$;

create or replace function public.allocate_payment(p_payment_id uuid, p_invoice_id uuid, p_amount numeric) returns public.payment_allocations
language plpgsql security definer set search_path = public as $$
declare al public.payment_allocations;
begin
  perform app.assert_permission('finance.payments.write');
  insert into public.payment_allocations (payment_id, invoice_id, amount, created_by) values (p_payment_id, p_invoice_id, p_amount, auth.uid())
  on conflict (payment_id, invoice_id) do update set amount = public.payment_allocations.amount + excluded.amount
  returning * into al;
  return al;
end $$;

-- Settle a rental deposit: retain part (as revenue via invoice line elsewhere) and refund the rest (OUTBOUND payment).
create or replace function public.settle_rental_deposit(p_deposit_id uuid, p_retain_amount numeric default 0, p_reason text default null, p_refund_method public.payment_method default 'BANK_TRANSFER', p_account_id uuid default null)
returns public.rental_deposits
language plpgsql security definer set search_path = public as $$
declare dep public.rental_deposits; refund numeric; rp public.payments; o public.rental_orders;
begin
  perform app.assert_permission('rental.deposits.write', 'finance.payments.write');
  select * into dep from public.rental_deposits where id = p_deposit_id for update;
  if dep.id is null then perform app.not_found('Deposit', p_deposit_id); end if;
  if dep.status <> 'HELD' then raise exception using errcode = 'WE003', message = format('Deposit is %s, not HELD', dep.status); end if;
  if p_retain_amount < 0 or p_retain_amount > dep.amount then raise exception using errcode = '22023', message = 'Retained amount must be between 0 and the deposit amount'; end if;
  select * into o from public.rental_orders where id = dep.order_id;
  refund := round(dep.amount - p_retain_amount, 3);
  if p_retain_amount > 0 then
    insert into public.deposit_transactions (rental_deposit_id, type, amount, notes, created_by) values (dep.id, 'RETAINED', p_retain_amount, p_reason, auth.uid());
  end if;
  if refund > 0 then
    insert into public.payments (direction, status, method, amount, currency, account_id, customer_id, rental_order_id, rental_deposit_id, reference, notes, recorded_by, created_by)
    values ('OUTBOUND', 'CONFIRMED', p_refund_method, refund, dep.currency, coalesce(p_account_id, (select id from public.financial_accounts where is_default limit 1)), o.customer_id, o.id, dep.id,
            format('Deposit refund %s', o.order_number), p_reason, auth.uid(), auth.uid())
    returning * into rp;
    insert into public.deposit_transactions (rental_deposit_id, type, amount, payment_id, notes, created_by) values (dep.id, 'REFUNDED', refund, rp.id, p_reason, auth.uid());
  end if;
  update public.rental_deposits
  set status = (case when p_retain_amount = 0 then 'REFUNDED' when refund = 0 then 'RETAINED' else 'PARTIALLY_RETAINED' end)::public.deposit_status,
      retained_amount = p_retain_amount, refunded_amount = refund, refund_payment_id = rp.id, settled_at = now(), reason = p_reason, updated_by = auth.uid()
  where id = dep.id returning * into dep;
  update public.rental_orders set deposit_status = dep.status where id = dep.order_id;
  return dep;
end $$;

create or replace function public.create_credit_note(p_invoice_id uuid, p_reason text, p_items jsonb default null) returns public.credit_notes
language plpgsql security definer set search_path = public as $$
declare inv public.invoices; cn public.credit_notes; it jsonb; v_sort int := 0;
begin
  perform app.assert_permission('finance.invoices.issue');
  select * into inv from public.invoices where id = p_invoice_id;
  if inv.id is null then perform app.not_found('Invoice', p_invoice_id); end if;
  if inv.status not in ('ISSUED','PARTIALLY_PAID','PAID') then raise exception using errcode = 'WE003', message = 'Credit notes apply to issued invoices only'; end if;
  insert into public.credit_notes (invoice_id, customer_id, currency, reason, created_by) values (inv.id, inv.customer_id, inv.currency, p_reason, auth.uid()) returning * into cn;
  if p_items is null then
    insert into public.credit_note_items (credit_note_id, description, quantity, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, sort_order)
    select cn.id, description, quantity, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, sort_order from public.invoice_items where invoice_id = inv.id;
  else
    for it in select * from jsonb_array_elements(p_items) loop
      v_sort := v_sort + 1;
      insert into public.credit_note_items (credit_note_id, description, quantity, unit_price, tax_rate_percent, sort_order)
      values (cn.id, it ->> 'description', coalesce((it ->> 'quantity')::numeric, 1), (it ->> 'unitPrice')::numeric, coalesce((it ->> 'taxRatePercent')::numeric, 0), v_sort);
    end loop;
  end if;
  select * into cn from public.credit_notes where id = cn.id;
  return cn;
end $$;

create or replace function public.issue_credit_note(p_credit_note_id uuid) returns public.credit_notes
language plpgsql security definer set search_path = public as $$
declare cn public.credit_notes; inv public.invoices; credited numeric;
begin
  perform app.assert_permission('finance.invoices.issue');
  select * into cn from public.credit_notes where id = p_credit_note_id for update;
  if cn.id is null then perform app.not_found('Credit note', p_credit_note_id); end if;
  if cn.status <> 'DRAFT' then raise exception using errcode = 'WE003', message = format('Credit note is %s', cn.status); end if;
  select * into inv from public.invoices where id = cn.invoice_id for update;
  select coalesce(sum(total), 0) into credited from public.credit_notes where invoice_id = inv.id and status in ('ISSUED','APPLIED') and id <> cn.id;
  if credited + cn.total > inv.total then raise exception using errcode = 'WE003', message = 'Credit notes exceed invoice total'; end if;
  update public.credit_notes set credit_note_number = app.next_document_number('credit_note'), status = 'APPLIED', issue_date = current_date, issued_at = now(), issued_by = auth.uid(), updated_by = auth.uid()
  where id = cn.id returning * into cn;
  update public.invoices set credited_total = credited + cn.total,
    status = case when paid_total + credited + cn.total >= total then 'PAID'::public.invoice_status when paid_total > 0 then 'PARTIALLY_PAID'::public.invoice_status else status end
  where id = inv.id;
  return cn;
end $$;

create or replace function public.transition_expense(p_id uuid, p_status public.expense_status, p_reason text default null, p_account_id uuid default null) returns public.expenses
language plpgsql security definer set search_path = public as $$
declare e public.expenses;
begin
  if p_status in ('APPROVED','REJECTED','PAID') then perform app.assert_permission('finance.expenses.approve'); else perform app.assert_permission('finance.expenses.write'); end if;
  update public.expenses set status = p_status, rejection_reason = case when p_status = 'REJECTED' then p_reason else rejection_reason end,
    paid_from_account_id = coalesce(p_account_id, paid_from_account_id, (select id from public.financial_accounts where is_default limit 1)), updated_by = auth.uid()
  where id = p_id returning * into e;
  if e.id is null then perform app.not_found('Expense', p_id); end if;
  return e;
end $$;

-- ---------------------------------------------------------------------------
-- Profitability & overview
-- ---------------------------------------------------------------------------
create or replace function public.project_profitability(p_project_id uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'projectId', p.id, 'projectNumber', p.project_number, 'currency', p.currency, 'status', p.status,
    'contractValue', p.contract_value,
    'invoicedNet', coalesce((select sum(net_total) from public.invoices i where i.event_project_id = p.id and i.status in ('ISSUED','PARTIALLY_PAID','PAID')), 0),
    'invoicedTotal', coalesce((select sum(total) from public.invoices i where i.event_project_id = p.id and i.status in ('ISSUED','PARTIALLY_PAID','PAID')), 0),
    'collected', coalesce((select sum(a.amount) from public.payment_allocations a join public.invoices i on i.id = a.invoice_id join public.payments pm on pm.id = a.payment_id where i.event_project_id = p.id and pm.status = 'CONFIRMED'), 0),
    'outstanding', coalesce((select sum(balance_due) from public.invoices i where i.event_project_id = p.id and i.status in ('ISSUED','PARTIALLY_PAID')), 0),
    'estimatedCost', p.estimated_cost,
    'actualCost', p.actual_cost,
    'costBreakdown', coalesce((select jsonb_object_agg(source_type, s) from (select source_type, sum(amount) s from public.project_cost_allocations where event_project_id = p.id group by source_type) x), '{}'::jsonb),
    'expectedProfit', round(p.contract_value - p.estimated_cost, 3),
    'expectedMarginPercent', app.margin_percent(p.contract_value, p.estimated_cost),
    'actualProfit', round(p.contract_value - p.actual_cost, 3),
    'actualMarginPercent', app.margin_percent(p.contract_value, p.actual_cost)
  )
  from public.event_projects p where p.id = p_project_id
$$;

create or replace function public.rental_order_profitability(p_order_id uuid) returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'orderId', o.id, 'orderNumber', o.order_number, 'currency', o.currency, 'status', o.status,
    'orderNet', o.net_total,
    'invoicedNet', coalesce((select sum(net_total) from public.invoices i where i.rental_order_id = o.id and i.status in ('ISSUED','PARTIALLY_PAID','PAID')), 0),
    'collected', coalesce((select sum(a.amount) from public.payment_allocations a join public.invoices i on i.id = a.invoice_id join public.payments pm on pm.id = a.payment_id where i.rental_order_id = o.id and pm.status = 'CONFIRMED'), 0),
    'outstanding', coalesce((select sum(balance_due) from public.invoices i where i.rental_order_id = o.id and i.status in ('ISSUED','PARTIALLY_PAID')), 0),
    'directCost', coalesce((select sum(amount) from public.project_cost_allocations where rental_order_id = o.id), 0),
    'incidentCharges', coalesce((select sum(charge_amount) from public.rental_incidents where order_id = o.id and charge_to_customer), 0),
    'grossProfit', round(o.net_total - coalesce((select sum(amount) from public.project_cost_allocations where rental_order_id = o.id), 0), 3),
    'marginPercent', app.margin_percent(o.net_total, coalesce((select sum(amount) from public.project_cost_allocations where rental_order_id = o.id), 0))
  )
  from public.rental_orders o where o.id = p_order_id
$$;

-- Unified quotations (rental quotations + event proposals) for pipeline views.
create or replace view public.quotations with (security_invoker = true) as
select q.id, 'RENTAL'::public.business_division as division, q.quotation_number as number, q.status, q.customer_id, q.currency, q.net_total, q.tax_total, q.total,
       q.valid_until, q.sent_at, q.accepted_at, q.created_at, q.request_id as source_id, null::uuid as project_id, 'rental_quotation' as kind
from public.rental_quotations q
union all
select p.id, 'EVENT_PRODUCTION', p.proposal_number, p.status, p.customer_id, p.currency, v.net_total, v.tax_total, v.total, p.valid_until, p.sent_at, p.accepted_at, p.created_at, null, p.project_id, 'event_proposal'
from public.event_proposals p left join public.event_proposal_versions v on v.id = p.current_version_id;

create or replace view public.quotation_items with (security_invoker = true) as
select i.id, i.quotation_id, 'rental_quotation' as kind, i.description, i.quantity, i.unit_price, i.net, i.tax, i.total, i.sort_order from public.rental_quotation_items i
union all
select i.id, p.id, 'event_proposal', i.description, i.quantity * i.duration, i.unit_price, i.net, i.tax, i.total, i.sort_order
from public.event_proposal_items i join public.event_proposal_versions v on v.id = i.version_id join public.event_proposals p on p.current_version_id = v.id;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
select app.apply_rls('public.financial_accounts', 'finance.overview.read', 'finance.accounts.write');
select app.apply_rls('public.invoices', 'finance.invoices.read', 'finance.invoices.write');
select app.apply_rls('public.invoice_items', 'finance.invoices.read', 'finance.invoices.write');
select app.apply_rls('public.payments', 'finance.payments.read', 'finance.payments.write');
select app.apply_rls('public.payment_allocations', 'finance.payments.read', 'finance.payments.write');
select app.apply_rls('public.expense_categories', 'finance.expenses.read', 'finance.accounts.write');
select app.apply_rls('public.expenses', 'finance.expenses.read', 'finance.expenses.write');
select app.apply_rls('public.financial_transactions', 'finance.overview.read', 'finance.accounts.write');
select app.apply_rls('public.project_cost_allocations', 'finance.overview.read', 'finance.expenses.write');
select app.apply_rls('public.credit_notes', 'finance.invoices.read', 'finance.invoices.issue');
select app.apply_rls('public.credit_note_items', 'finance.invoices.read', 'finance.invoices.issue');
select app.apply_rls('public.deposit_transactions', 'finance.payments.read', 'rental.deposits.write');
create policy accounts_read_payments on public.financial_accounts for select to authenticated using (app.has_any_permission('finance.payments.write','finance.expenses.write'));
create policy cost_alloc_project_read on public.project_cost_allocations for select to authenticated using (app.has_any_permission('events.budgets.read','rental.orders.read'));
create policy expenses_own on public.expenses for select to authenticated using (created_by = auth.uid() or submitted_by = auth.uid());

insert into public.expense_categories (code, name) values
  ('transport', 'Transport & fuel'), ('catering', 'Catering'), ('venue', 'Venue & permits'), ('subcontracting', 'Subcontracting'), ('consumables', 'Consumables'),
  ('accommodation', 'Travel & accommodation'), ('marketing', 'Marketing'), ('maintenance', 'Equipment maintenance'), ('office', 'Office & admin'), ('other', 'Other')
on conflict (code) do nothing;

insert into public.financial_accounts (code, name, type, is_default) values ('MAIN', 'Main bank account', 'BANK', true), ('CASH', 'Cash box', 'CASH', false)
on conflict (code) do nothing;

do $$
declare f text;
begin
  foreach f in array array[
    'public.create_invoice_from_rental_order(uuid,public.invoice_kind)', 'public.create_invoice_from_event_project(uuid,public.invoice_kind,numeric)', 'public.issue_invoice(uuid)', 'public.cancel_invoice(uuid,text)',
    'public.record_payment(jsonb)', 'public.allocate_payment(uuid,uuid,numeric)', 'public.settle_rental_deposit(uuid,numeric,text,public.payment_method,uuid)',
    'public.create_credit_note(uuid,text,jsonb)', 'public.issue_credit_note(uuid)', 'public.transition_expense(uuid,public.expense_status,text,uuid)',
    'public.project_profitability(uuid)', 'public.rental_order_profitability(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
