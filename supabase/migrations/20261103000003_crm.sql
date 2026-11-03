-- ============================================================================
-- 0003 CRM
-- customers, customer_contacts, customer_addresses, customer_documents,
-- customer_notes, leads, lead_activities. Shared by rental and event production.
-- ============================================================================

do $$ begin create type public.customer_type as enum ('INDIVIDUAL','COMPANY','AGENCY','VENUE','GOVERNMENT','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.lead_status as enum ('NEW','CONTACTED','QUALIFIED','PROPOSAL','NEGOTIATION','WON','LOST'); exception when duplicate_object then null; end $$;
do $$ begin create type public.lead_source as enum ('WEBSITE','REFERRAL','SOCIAL','PHONE','EMAIL','EVENT','PARTNER','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.lead_activity_type as enum ('NOTE','CALL','EMAIL','MEETING','STATUS_CHANGE','TASK','SYSTEM'); exception when duplicate_object then null; end $$;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  customer_number text not null unique,
  type public.customer_type not null default 'COMPANY',
  display_name text not null,
  legal_name text,
  tax_id text,
  registration_number text,
  email extensions.citext,
  phone text,
  website text,
  industry text,
  preferred_language text not null default 'fr',
  payment_terms_days int not null default 30 check (payment_terms_days between 0 and 180),
  credit_limit numeric(14,3) check (credit_limit is null or credit_limit >= 0),
  tags text[] not null default '{}',
  notes text,
  is_active boolean not null default true,
  source public.lead_source,
  owner_id uuid references public.profiles (id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customers_display_name_trgm on public.customers using gin (display_name extensions.gin_trgm_ops);
create index if not exists customers_email_idx on public.customers (email);
create index if not exists customers_phone_idx on public.customers (phone);
create index if not exists customers_type_idx on public.customers (type) where is_active;
create index if not exists customers_owner_idx on public.customers (owner_id);
create index if not exists customers_created_idx on public.customers (created_at desc);

create table if not exists public.customer_contacts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  first_name text not null,
  last_name text not null default '',
  job_title text,
  email extensions.citext,
  phone text,
  mobile text,
  is_primary boolean not null default false,
  receives_invoices boolean not null default false,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customer_contacts_customer_idx on public.customer_contacts (customer_id);
create unique index if not exists customer_contacts_one_primary on public.customer_contacts (customer_id) where is_primary;

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  label text,
  line1 text not null,
  line2 text,
  city text not null,
  region text,
  postal_code text,
  country text not null default 'TN' check (char_length(country) = 2),
  latitude numeric(9,6),
  longitude numeric(9,6),
  is_default boolean not null default false,
  is_billing boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customer_addresses_customer_idx on public.customer_addresses (customer_id);
create unique index if not exists customer_addresses_one_default on public.customer_addresses (customer_id) where is_default;

create table if not exists public.customer_documents (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  title text not null,
  kind text not null default 'OTHER',
  storage_bucket text not null default 'customer-files',
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists customer_documents_customer_idx on public.customer_documents (customer_id);

create table if not exists public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  body text not null,
  is_pinned boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customer_notes_customer_idx on public.customer_notes (customer_id, created_at desc);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  lead_number text not null unique,
  division public.business_division not null,
  status public.lead_status not null default 'NEW',
  source public.lead_source not null default 'OTHER',
  title text not null,
  customer_id uuid references public.customers (id) on delete set null,
  contact_name text,
  contact_email extensions.citext,
  contact_phone text,
  company_name text,
  event_date date,
  estimated_value numeric(14,3) check (estimated_value is null or estimated_value >= 0),
  currency text not null default 'TND',
  probability int check (probability is null or probability between 0 and 100),
  description text,
  owner_id uuid references public.profiles (id) on delete set null,
  lost_reason text,
  converted_rental_request_id uuid,
  converted_event_project_id uuid,
  next_action_at timestamptz,
  closed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_status_idx on public.leads (status, division);
create index if not exists leads_owner_idx on public.leads (owner_id);
create index if not exists leads_customer_idx on public.leads (customer_id);
create index if not exists leads_created_idx on public.leads (created_at desc);
create index if not exists leads_title_trgm on public.leads using gin (title extensions.gin_trgm_ops);

create table if not exists public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  type public.lead_activity_type not null default 'NOTE',
  body text,
  from_status public.lead_status,
  to_status public.lead_status,
  occurred_at timestamptz not null default now(),
  due_at timestamptz,
  done_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lead_activities_lead_idx on public.lead_activities (lead_id, occurred_at desc);

-- Triggers
select app.attach_standard_triggers(t) from unnest(array[
  'public.customers','public.customer_contacts','public.customer_addresses','public.customer_notes','public.leads','public.lead_activities']::regclass[]) t;
select app.attach_audit(t) from unnest(array['public.customers','public.customer_contacts','public.leads']::regclass[]) t;

-- Customer / lead numbering
create or replace function app.assign_customer_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.customer_number is null or new.customer_number = '' then
    new.customer_number := app.next_document_number('customer', 'CLI');
  end if;
  return new;
end $$;
drop trigger if exists trg_customer_number on public.customers;
create trigger trg_customer_number before insert on public.customers for each row execute function app.assign_customer_number();

create or replace function app.assign_lead_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lead_number is null or new.lead_number = '' then
    new.lead_number := app.next_document_number('lead', 'LD');
  end if;
  return new;
end $$;
drop trigger if exists trg_lead_number on public.leads;
create trigger trg_lead_number before insert on public.leads for each row execute function app.assign_lead_number();

-- Lead status transitions (mirrors packages/shared enums.ts LEAD_TRANSITIONS)
create or replace function app.check_lead_transition() returns trigger
language plpgsql as $$
declare allowed boolean;
begin
  if new.status = old.status then return new; end if;
  allowed := case old.status
    when 'NEW' then new.status in ('CONTACTED','QUALIFIED','PROPOSAL','LOST')
    when 'CONTACTED' then new.status in ('QUALIFIED','PROPOSAL','LOST')
    when 'QUALIFIED' then new.status in ('PROPOSAL','NEGOTIATION','WON','LOST')
    when 'PROPOSAL' then new.status in ('NEGOTIATION','WON','LOST')
    when 'NEGOTIATION' then new.status in ('WON','LOST')
    when 'WON' then false
    when 'LOST' then new.status = 'NEW'
  end;
  if not allowed then
    raise exception using errcode = 'WE003', message = format('Cannot move lead from %s to %s', old.status, new.status);
  end if;
  if new.status in ('WON','LOST') then new.closed_at := coalesce(new.closed_at, now()); end if;
  insert into public.lead_activities (lead_id, type, from_status, to_status, created_by)
  values (new.id, 'STATUS_CHANGE', old.status, new.status, auth.uid());
  return new;
end $$;
drop trigger if exists trg_lead_transition on public.leads;
create trigger trg_lead_transition before update of status on public.leads for each row execute function app.check_lead_transition();

-- Customer number uniqueness must hold even with the 'customer' numbering kind — nothing else to do.

-- RLS
select app.apply_rls('public.customers', 'crm.customers.read', 'crm.customers.write');
select app.apply_rls('public.customer_contacts', 'crm.customers.read', 'crm.customers.write');
select app.apply_rls('public.customer_addresses', 'crm.customers.read', 'crm.customers.write');
select app.apply_rls('public.customer_documents', 'crm.customers.read', 'crm.customers.write');
select app.apply_rls('public.customer_notes', 'crm.customers.read', 'crm.customers.write');
select app.apply_rls('public.leads', 'crm.leads.read', 'crm.leads.write');
select app.apply_rls('public.lead_activities', 'crm.leads.read', 'crm.leads.write');

-- Search helper used by the admin UI customer picker
create or replace function public.search_customers(p_query text, p_limit int default 10)
returns table (id uuid, customer_number text, display_name text, type public.customer_type, email extensions.citext, phone text)
language sql stable security invoker set search_path = public as $$
  select c.id, c.customer_number, c.display_name, c.type, c.email, c.phone
  from public.customers c
  where c.is_active
    and (p_query is null or p_query = '' or c.display_name ilike '%' || p_query || '%' or c.email::text ilike '%' || p_query || '%' or c.phone ilike '%' || p_query || '%' or c.customer_number ilike '%' || p_query || '%')
  order by extensions.similarity(c.display_name, coalesce(p_query, '')) desc, c.display_name
  limit least(greatest(p_limit, 1), 50)
$$;
grant execute on function public.search_customers(text, int) to authenticated;
