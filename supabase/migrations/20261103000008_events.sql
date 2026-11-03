-- ============================================================================
-- 0008 EVENT PRODUCTION
-- event_briefs, event_projects, event_project_contacts, event_proposals,
-- event_proposal_versions, event_proposal_sections, event_proposal_items,
-- event_budgets, event_budget_items, event_milestones, event_tasks,
-- event_task_comments, event_project_documents, event_project_activity_logs,
-- plus execution tables (timeline, checklists, incidents) and requirement
-- tables (equipment, staff, suppliers) generated on approval.
-- ============================================================================

do $$ begin create type public.event_brief_status as enum ('NEW','REVIEWING','CONVERTED','DECLINED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.event_type as enum ('CORPORATE','CONCERT','FESTIVAL','WEDDING','CONFERENCE','PRIVATE_PARTY','BRAND_ACTIVATION','PRODUCT_LAUNCH','EXHIBITION','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.event_project_status as enum ('LEAD','BRIEFING','CONCEPT_DEVELOPMENT','PROPOSAL_PREPARATION','NEGOTIATION','APPROVED','PRE_PRODUCTION','PRODUCTION','EVENT_LIVE','DISMANTLING','FINANCIAL_CLOSURE','COMPLETED','CANCELLED','LOST'); exception when duplicate_object then null; end $$;
do $$ begin create type public.proposal_version_status as enum ('DRAFT','ISSUED','SUPERSEDED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.proposal_item_category as enum ('EQUIPMENT','SERVICE','STAFF','SUPPLIER','LOGISTICS','VENUE','CATERING','ENTERTAINMENT','DECORATION','FEE','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.task_status as enum ('TODO','IN_PROGRESS','BLOCKED','DONE','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.task_priority as enum ('LOW','MEDIUM','HIGH','URGENT'); exception when duplicate_object then null; end $$;
do $$ begin create type public.milestone_status as enum ('PENDING','IN_PROGRESS','DONE','SKIPPED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.budget_status as enum ('DRAFT','APPROVED','LOCKED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.requirement_status as enum ('REQUIRED','RESERVED','ORDERED','ALLOCATED','FULFILLED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.timeline_kind as enum ('LOAD_IN','SETUP','REHEARSAL','SOUNDCHECK','DOORS','SHOW','BREAK','SPEECH','DISMANTLE','LOAD_OUT','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.timeline_status as enum ('PLANNED','IN_PROGRESS','DONE','SKIPPED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.checklist_kind as enum ('INSTALLATION','TECHNICAL','SAFETY','DISMANTLING','CUSTOM'); exception when duplicate_object then null; end $$;
do $$ begin create type public.incident_status as enum ('OPEN','IN_PROGRESS','RESOLVED'); exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Briefs
-- ---------------------------------------------------------------------------
create table if not exists public.event_briefs (
  id uuid primary key default gen_random_uuid(),
  brief_number text not null unique,
  status public.event_brief_status not null default 'NEW',
  source public.request_source not null default 'WEBSITE',
  customer_id uuid references public.customers (id) on delete set null,
  lead_id uuid references public.leads (id) on delete set null,
  contact_name text not null,
  contact_email extensions.citext,
  contact_phone text,
  company_name text,
  customer_type public.customer_type,
  title text not null,
  event_type public.event_type not null default 'OTHER',
  event_date date,
  event_end_date date,
  start_time time,
  duration_hours numeric(6,2),
  location_name text,
  location_address jsonb,
  city text,
  venue_needed boolean not null default false,
  expected_attendees int check (expected_attendees is null or expected_attendees >= 0),
  objectives text,
  creative_direction text,
  technical_requirements text,
  sound_requirements text,
  lighting_requirements text,
  led_requirements text,
  stage_requirements text,
  furniture_requirements text,
  catering_requirements text,
  entertainment_requirements text,
  estimated_budget numeric(14,3) check (estimated_budget is null or estimated_budget >= 0),
  currency text not null default 'TND',
  reference_files jsonb not null default '[]'::jsonb,
  notes text,
  internal_notes text,
  assigned_to uuid references public.profiles (id) on delete set null,
  converted_project_id uuid,
  declined_reason text,
  idempotency_key text unique,
  ip_address text,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (contact_email is not null or contact_phone is not null)
);
create index if not exists event_briefs_status_idx on public.event_briefs (status, created_at desc);
create index if not exists event_briefs_customer_idx on public.event_briefs (customer_id);

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table if not exists public.event_projects (
  id uuid primary key default gen_random_uuid(),
  project_number text not null unique,
  status public.event_project_status not null default 'LEAD',
  customer_id uuid not null references public.customers (id) on delete restrict,
  contact_id uuid references public.customer_contacts (id) on delete set null,
  brief_id uuid references public.event_briefs (id) on delete set null,
  lead_id uuid references public.leads (id) on delete set null,
  title text not null,
  event_type public.event_type not null default 'OTHER',
  description text,
  starts_at timestamptz,
  ends_at timestamptz,
  setup_starts_at timestamptz,
  dismantle_ends_at timestamptz,
  venue_name text,
  venue_address jsonb,
  city text,
  expected_attendees int,
  project_manager_id uuid references public.profiles (id) on delete set null,
  sales_owner_id uuid references public.profiles (id) on delete set null,
  warehouse_id uuid references public.warehouses (id) on delete set null,
  currency text not null default 'TND',
  approved_proposal_id uuid,
  approved_version_id uuid,
  contract_value numeric(14,3) not null default 0,
  estimated_cost numeric(14,3) not null default 0,
  actual_cost numeric(14,3) not null default 0,
  internal_notes text,
  risk_notes text,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  closed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  lost_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists event_projects_status_idx on public.event_projects (status, starts_at);
create index if not exists event_projects_customer_idx on public.event_projects (customer_id);
create index if not exists event_projects_pm_idx on public.event_projects (project_manager_id);
create index if not exists event_projects_dates_idx on public.event_projects (starts_at, ends_at);
create index if not exists event_projects_title_trgm on public.event_projects using gin (title extensions.gin_trgm_ops);

create table if not exists public.event_project_contacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  name text not null,
  role text not null default 'CLIENT' check (role in ('CLIENT','VENUE','SUPPLIER','ARTIST','EMERGENCY','SECURITY','INTERNAL','OTHER')),
  phone text,
  email text,
  is_emergency boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_project_contacts_project_idx on public.event_project_contacts (project_id);

create table if not exists public.event_project_activity_logs (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.event_projects (id) on delete cascade,
  type text not null default 'NOTE',
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists event_project_activity_project_idx on public.event_project_activity_logs (project_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Proposals (versioned)
-- ---------------------------------------------------------------------------
create table if not exists public.event_proposals (
  id uuid primary key default gen_random_uuid(),
  proposal_number text not null unique,
  project_id uuid not null references public.event_projects (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  status public.quotation_status not null default 'DRAFT',
  current_version_id uuid,
  title text not null,
  currency text not null default 'TND',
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
  acceptance_notes text,
  rejected_at timestamptz,
  rejection_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_proposals_project_idx on public.event_proposals (project_id);
create index if not exists event_proposals_status_idx on public.event_proposals (status, created_at desc);

create table if not exists public.event_proposal_versions (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.event_proposals (id) on delete cascade,
  version_number int not null check (version_number >= 1),
  status public.proposal_version_status not null default 'DRAFT',
  summary text,
  subtotal numeric(14,3) not null default 0,
  discount_total numeric(14,3) not null default 0,
  net_total numeric(14,3) not null default 0,
  tax_total numeric(14,3) not null default 0,
  total numeric(14,3) not null default 0,
  total_cost numeric(14,3) not null default 0,
  expected_profit numeric(14,3) not null default 0,
  expected_margin_percent numeric(6,2) not null default 0,
  document_id uuid,
  issued_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (proposal_id, version_number)
);
alter table public.event_proposals drop constraint if exists event_proposals_current_version_fk;
alter table public.event_proposals add constraint event_proposals_current_version_fk foreign key (current_version_id) references public.event_proposal_versions (id) on delete set null deferrable initially deferred;

create table if not exists public.event_proposal_sections (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.event_proposal_versions (id) on delete cascade,
  title text not null,
  description text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_proposal_sections_version_idx on public.event_proposal_sections (version_id, sort_order);

create table if not exists public.event_proposal_items (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.event_proposal_versions (id) on delete cascade,
  section_id uuid references public.event_proposal_sections (id) on delete set null,
  category public.proposal_item_category not null default 'OTHER',
  description text not null,
  equipment_id uuid references public.equipment (id) on delete set null,
  supplier_id uuid,
  staff_role text,
  quantity numeric(12,2) not null default 1 check (quantity > 0),
  duration numeric(8,2) not null default 1 check (duration > 0),
  unit text not null default 'unit',
  unit_cost numeric(14,3) not null default 0 check (unit_cost >= 0),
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
  total_cost numeric(14,3) not null default 0,
  margin_percent numeric(6,2) not null default 0,
  is_optional boolean not null default false,
  sort_order int not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_proposal_items_version_idx on public.event_proposal_items (version_id, sort_order);
create index if not exists event_proposal_items_section_idx on public.event_proposal_items (section_id);

-- ---------------------------------------------------------------------------
-- Budgets
-- ---------------------------------------------------------------------------
create table if not exists public.event_budgets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  version int not null default 1,
  status public.budget_status not null default 'DRAFT',
  source_version_id uuid references public.event_proposal_versions (id) on delete set null,
  currency text not null default 'TND',
  total_revenue numeric(14,3) not null default 0,
  total_estimated_cost numeric(14,3) not null default 0,
  total_actual_cost numeric(14,3) not null default 0,
  expected_margin_percent numeric(6,2) not null default 0,
  notes text,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, version)
);

create table if not exists public.event_budget_items (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.event_budgets (id) on delete cascade,
  category public.proposal_item_category not null default 'OTHER',
  description text not null,
  proposal_item_id uuid references public.event_proposal_items (id) on delete set null,
  equipment_id uuid references public.equipment (id) on delete set null,
  supplier_id uuid,
  quantity numeric(12,2) not null default 1,
  unit text not null default 'unit',
  estimated_unit_cost numeric(14,3) not null default 0,
  estimated_cost numeric(14,3) not null default 0,
  actual_cost numeric(14,3) not null default 0,
  revenue numeric(14,3) not null default 0,
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_budget_items_budget_idx on public.event_budget_items (budget_id, sort_order);

-- ---------------------------------------------------------------------------
-- Planning: milestones, tasks, comments, documents
-- ---------------------------------------------------------------------------
create table if not exists public.event_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  kind text not null default 'CUSTOM',
  title text not null,
  description text,
  due_at timestamptz,
  status public.milestone_status not null default 'PENDING',
  sort_order int not null default 0,
  completed_at timestamptz,
  completed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_milestones_project_idx on public.event_milestones (project_id, sort_order);

create table if not exists public.event_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  milestone_id uuid references public.event_milestones (id) on delete set null,
  title text not null,
  description text,
  status public.task_status not null default 'TODO',
  priority public.task_priority not null default 'MEDIUM',
  category text not null default 'PRODUCTION' check (category in ('PRODUCTION','LOGISTICS','PROCUREMENT','TECHNICAL','CREATIVE','ADMIN','FINANCE','EXECUTION')),
  assignee_id uuid references public.profiles (id) on delete set null,
  due_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  estimated_hours numeric(6,2),
  is_event_day boolean not null default false,
  sort_order int not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_tasks_project_idx on public.event_tasks (project_id, status);
create index if not exists event_tasks_assignee_idx on public.event_tasks (assignee_id, status);
create index if not exists event_tasks_due_idx on public.event_tasks (due_at) where status in ('TODO','IN_PROGRESS','BLOCKED');

create table if not exists public.event_task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.event_tasks (id) on delete cascade,
  body text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists event_task_comments_task_idx on public.event_task_comments (task_id, created_at);

create table if not exists public.event_project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  document_id uuid,
  title text not null,
  kind text not null default 'OTHER',
  storage_bucket text not null default 'documents',
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists event_project_documents_project_idx on public.event_project_documents (project_id);

-- ---------------------------------------------------------------------------
-- Requirements generated on approval
-- ---------------------------------------------------------------------------
create table if not exists public.event_equipment_requirements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  proposal_item_id uuid references public.event_proposal_items (id) on delete set null,
  equipment_id uuid not null references public.equipment (id) on delete restrict,
  warehouse_id uuid references public.warehouses (id) on delete set null,
  quantity int not null check (quantity > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.requirement_status not null default 'REQUIRED',
  internal_cost numeric(14,3) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists event_equipment_requirements_project_idx on public.event_equipment_requirements (project_id);

create table if not exists public.event_staff_requirements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  proposal_item_id uuid references public.event_proposal_items (id) on delete set null,
  role_title text not null,
  skill_code text,
  headcount int not null default 1 check (headcount > 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  budgeted_cost numeric(14,3) not null default 0,
  status public.requirement_status not null default 'REQUIRED',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists event_staff_requirements_project_idx on public.event_staff_requirements (project_id);

create table if not exists public.event_supplier_requirements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  proposal_item_id uuid references public.event_proposal_items (id) on delete set null,
  supplier_id uuid,
  category public.proposal_item_category not null default 'SUPPLIER',
  description text not null,
  quantity numeric(12,2) not null default 1,
  estimated_cost numeric(14,3) not null default 0,
  purchase_order_id uuid,
  status public.requirement_status not null default 'REQUIRED',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_supplier_requirements_project_idx on public.event_supplier_requirements (project_id);

-- ---------------------------------------------------------------------------
-- Execution (event day)
-- ---------------------------------------------------------------------------
create table if not exists public.event_timeline_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  kind public.timeline_kind not null default 'OTHER',
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  responsible_id uuid references public.profiles (id) on delete set null,
  status public.timeline_status not null default 'PLANNED',
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_timeline_project_idx on public.event_timeline_entries (project_id, starts_at);

create table if not exists public.event_checklists (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  kind public.checklist_kind not null default 'CUSTOM',
  title text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.event_checklist_items (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.event_checklists (id) on delete cascade,
  label text not null,
  is_done boolean not null default false,
  done_by uuid references public.profiles (id) on delete set null,
  done_at timestamptz,
  notes text,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_checklist_items_checklist_idx on public.event_checklist_items (checklist_id, sort_order);

create table if not exists public.event_incidents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.event_projects (id) on delete cascade,
  severity public.incident_severity not null default 'MEDIUM',
  status public.incident_status not null default 'OPEN',
  title text not null,
  description text,
  occurred_at timestamptz not null default now(),
  reported_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  resolution text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_incidents_project_idx on public.event_incidents (project_id, status);

select app.attach_standard_triggers(t) from unnest(array[
  'public.event_briefs','public.event_projects','public.event_project_contacts','public.event_proposals','public.event_proposal_versions','public.event_proposal_sections','public.event_proposal_items',
  'public.event_budgets','public.event_budget_items','public.event_milestones','public.event_tasks','public.event_equipment_requirements','public.event_staff_requirements','public.event_supplier_requirements',
  'public.event_timeline_entries','public.event_checklists','public.event_checklist_items','public.event_incidents']::regclass[]) t;
select app.attach_audit(t) from unnest(array[
  'public.event_briefs','public.event_projects','public.event_proposals','public.event_proposal_versions','public.event_proposal_items','public.event_budgets']::regclass[]) t;

-- Numbering
create or replace function app.number_event_brief() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.brief_number is null or new.brief_number = '' then new.brief_number := app.next_document_number('event_brief'); end if; return new; end $$;
create or replace function app.number_event_project() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.project_number is null or new.project_number = '' then new.project_number := app.next_document_number('event_project'); end if; return new; end $$;
create or replace function app.number_event_proposal() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.proposal_number is null or new.proposal_number = '' then new.proposal_number := app.next_document_number('proposal'); end if; return new; end $$;
drop trigger if exists trg_number on public.event_briefs; create trigger trg_number before insert on public.event_briefs for each row execute function app.number_event_brief();
drop trigger if exists trg_number on public.event_projects; create trigger trg_number before insert on public.event_projects for each row execute function app.number_event_project();
drop trigger if exists trg_number on public.event_proposals; create trigger trg_number before insert on public.event_proposals for each row execute function app.number_event_proposal();

-- ---------------------------------------------------------------------------
-- Proposal arithmetic
-- ---------------------------------------------------------------------------
create or replace function app.compute_proposal_item() returns trigger
language plpgsql as $$
declare t app.line_totals;
begin
  if new.tax_rate_id is not null then select rate_percent into new.tax_rate_percent from public.tax_rates where id = new.tax_rate_id; end if;
  t := app.compute_line(new.quantity * new.duration, new.unit_price, new.discount_percent, new.discount_amount, new.tax_rate_percent, 3);
  new.gross := t.gross; new.discount := t.discount; new.net := t.net; new.tax := t.tax; new.total := t.total;
  new.total_cost := round(new.quantity * new.duration * new.unit_cost, 3);
  new.margin_percent := app.margin_percent(new.net, new.total_cost);
  return new;
end $$;

create or replace function app.recompute_proposal_version_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare vid uuid := coalesce(new.version_id, old.version_id);
begin
  update public.event_proposal_versions v set
    subtotal = s.subtotal, discount_total = s.discount, net_total = s.net, tax_total = s.tax, total = s.total,
    total_cost = s.cost, expected_profit = round(s.net - s.cost, 3), expected_margin_percent = app.margin_percent(s.net, s.cost)
  from (select coalesce(sum(gross),0) subtotal, coalesce(sum(discount),0) discount, coalesce(sum(net),0) net, coalesce(sum(tax),0) tax, coalesce(sum(total),0) total, coalesce(sum(total_cost),0) cost
        from public.event_proposal_items where version_id = vid and not is_optional) s
  where v.id = vid;
  return null;
end $$;

create or replace function app.guard_proposal_version_items() returns trigger
language plpgsql as $$
declare st public.proposal_version_status;
begin
  select status into st from public.event_proposal_versions where id = coalesce(new.version_id, old.version_id);
  if st <> 'DRAFT' then raise exception using errcode = 'WE004', message = format('Proposal version is %s; create a new version to change it', st); end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_line on public.event_proposal_items;
create trigger trg_line before insert or update on public.event_proposal_items for each row execute function app.compute_proposal_item();
drop trigger if exists trg_totals on public.event_proposal_items;
create trigger trg_totals after insert or update or delete on public.event_proposal_items for each row execute function app.recompute_proposal_version_totals();
drop trigger if exists trg_guard on public.event_proposal_items;
create trigger trg_guard before insert or update or delete on public.event_proposal_items for each row execute function app.guard_proposal_version_items();
drop trigger if exists trg_guard on public.event_proposal_sections;
create trigger trg_guard before insert or update or delete on public.event_proposal_sections for each row execute function app.guard_proposal_version_items();

-- Budget totals
create or replace function app.recompute_budget_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare bid uuid := coalesce(new.budget_id, old.budget_id);
begin
  update public.event_budgets b set
    total_revenue = s.rev, total_estimated_cost = s.est, total_actual_cost = s.act, expected_margin_percent = app.margin_percent(s.rev, s.est)
  from (select coalesce(sum(revenue),0) rev, coalesce(sum(estimated_cost),0) est, coalesce(sum(actual_cost),0) act from public.event_budget_items where budget_id = bid) s
  where b.id = bid;
  return null;
end $$;
drop trigger if exists trg_totals on public.event_budget_items;
create trigger trg_totals after insert or update or delete on public.event_budget_items for each row execute function app.recompute_budget_totals();

-- Project status transitions (mirrors shared EVENT_PROJECT_TRANSITIONS)
create or replace function app.check_event_project_transition() returns trigger
language plpgsql as $$
declare ok boolean;
begin
  if new.status = old.status then return new; end if;
  ok := case old.status
    when 'LEAD' then new.status in ('BRIEFING','LOST','CANCELLED')
    when 'BRIEFING' then new.status in ('CONCEPT_DEVELOPMENT','LOST','CANCELLED')
    when 'CONCEPT_DEVELOPMENT' then new.status in ('PROPOSAL_PREPARATION','LOST','CANCELLED')
    when 'PROPOSAL_PREPARATION' then new.status in ('NEGOTIATION','APPROVED','LOST','CANCELLED')
    when 'NEGOTIATION' then new.status in ('PROPOSAL_PREPARATION','APPROVED','LOST','CANCELLED')
    when 'APPROVED' then new.status in ('PRE_PRODUCTION','CANCELLED')
    when 'PRE_PRODUCTION' then new.status in ('PRODUCTION','CANCELLED')
    when 'PRODUCTION' then new.status in ('EVENT_LIVE','CANCELLED')
    when 'EVENT_LIVE' then new.status in ('DISMANTLING')
    when 'DISMANTLING' then new.status in ('FINANCIAL_CLOSURE')
    when 'FINANCIAL_CLOSURE' then new.status in ('COMPLETED')
    else false end;
  if not ok then raise exception using errcode = 'WE003', message = format('Cannot move event project from %s to %s', old.status, new.status); end if;
  if new.status = 'APPROVED' then new.approved_at := coalesce(new.approved_at, now()); new.approved_by := coalesce(new.approved_by, auth.uid()); end if;
  if new.status in ('COMPLETED') then new.closed_at := coalesce(new.closed_at, now()); end if;
  if new.status in ('CANCELLED','LOST') then new.cancelled_at := coalesce(new.cancelled_at, now()); end if;
  insert into public.event_project_activity_logs (project_id, type, message, metadata, created_by)
  values (new.id, 'STATUS_CHANGE', format('Status changed from %s to %s', old.status, new.status), jsonb_build_object('from', old.status, 'to', new.status), auth.uid());
  return new;
end $$;
drop trigger if exists trg_transition on public.event_projects;
create trigger trg_transition before update of status on public.event_projects for each row execute function app.check_event_project_transition();

-- Task completion timestamps
create or replace function app.task_status_timestamps() returns trigger
language plpgsql as $$
begin
  if new.status = 'IN_PROGRESS' and old.status <> 'IN_PROGRESS' then new.started_at := coalesce(new.started_at, now()); end if;
  if new.status = 'DONE' and old.status <> 'DONE' then new.completed_at := coalesce(new.completed_at, now()); end if;
  if new.status <> 'DONE' then new.completed_at := null; end if;
  return new;
end $$;
drop trigger if exists trg_task_ts on public.event_tasks;
create trigger trg_task_ts before update of status on public.event_tasks for each row execute function app.task_status_timestamps();

-- ---------------------------------------------------------------------------
-- Internal equipment cost policy
-- ---------------------------------------------------------------------------
create or replace function app.internal_equipment_cost(p_equipment_id uuid, p_days numeric, p_quantity numeric default 1) returns numeric
language plpgsql stable as $$
declare e public.equipment; pct numeric; daily numeric;
begin
  select * into e from public.equipment where id = p_equipment_id;
  if e.id is null then return 0; end if;
  if e.internal_daily_cost is not null then return round(e.internal_daily_cost * p_days * p_quantity, 3); end if;
  select daily_price into daily from app.current_pricing(p_equipment_id);
  pct := coalesce((select default_internal_cost_percent from public.equipment_categories where id = e.category_id),
                  (select (value ->> 'percentOfDailyPrice')::numeric from public.settings where key = 'inventory.internal_cost_policy'), 35);
  return round(coalesce(daily, 0) * pct / 100 * p_days * p_quantity, 3);
end $$;

-- ---------------------------------------------------------------------------
-- Workflow functions
-- ---------------------------------------------------------------------------
create or replace function public.submit_event_brief(p_payload jsonb) returns public.event_briefs
language plpgsql security definer set search_path = public as $$
declare b public.event_briefs; v_customer uuid; v_lead uuid;
begin
  perform app.assert_permission('events.briefs.write');
  if p_payload ->> 'idempotencyKey' is not null then
    select * into b from public.event_briefs where idempotency_key = p_payload ->> 'idempotencyKey';
    if b.id is not null then return b; end if;
  end if;
  v_customer := (p_payload ->> 'customerId')::uuid;
  if v_customer is null and p_payload ->> 'contactEmail' is not null then
    select id into v_customer from public.customers where email = (p_payload ->> 'contactEmail')::extensions.citext and is_active limit 1;
  end if;
  insert into public.event_briefs (source, customer_id, contact_name, contact_email, contact_phone, company_name, customer_type, title, event_type, event_date, event_end_date, start_time, duration_hours,
    location_name, location_address, city, venue_needed, expected_attendees, objectives, creative_direction, technical_requirements, sound_requirements, lighting_requirements, led_requirements,
    stage_requirements, furniture_requirements, catering_requirements, entertainment_requirements, estimated_budget, currency, reference_files, notes, idempotency_key, ip_address, user_agent, metadata, created_by)
  values (coalesce((p_payload ->> 'source')::public.request_source, 'WEBSITE'), v_customer, p_payload ->> 'contactName', nullif(p_payload ->> 'contactEmail','')::extensions.citext, nullif(p_payload ->> 'contactPhone',''),
    nullif(p_payload ->> 'companyName',''), nullif(p_payload ->> 'customerType','')::public.customer_type, p_payload ->> 'title', coalesce(nullif(p_payload ->> 'eventType','')::public.event_type, 'OTHER'),
    (p_payload ->> 'eventDate')::date, (p_payload ->> 'eventEndDate')::date, (p_payload ->> 'startTime')::time, (p_payload ->> 'durationHours')::numeric,
    nullif(p_payload ->> 'locationName',''), p_payload -> 'locationAddress', nullif(p_payload ->> 'city',''), coalesce((p_payload ->> 'venueNeeded')::boolean, false), (p_payload ->> 'expectedAttendees')::int,
    nullif(p_payload ->> 'objectives',''), nullif(p_payload ->> 'creativeDirection',''), nullif(p_payload ->> 'technicalRequirements',''), nullif(p_payload ->> 'soundRequirements',''), nullif(p_payload ->> 'lightingRequirements',''),
    nullif(p_payload ->> 'ledRequirements',''), nullif(p_payload ->> 'stageRequirements',''), nullif(p_payload ->> 'furnitureRequirements',''), nullif(p_payload ->> 'cateringRequirements',''), nullif(p_payload ->> 'entertainmentRequirements',''),
    (p_payload ->> 'estimatedBudget')::numeric, coalesce(nullif(p_payload ->> 'currency',''), 'TND'), coalesce(p_payload -> 'referenceFiles', '[]'::jsonb), nullif(p_payload ->> 'notes',''),
    nullif(p_payload ->> 'idempotencyKey',''), p_payload ->> 'ip', p_payload ->> 'userAgent', coalesce(p_payload -> 'metadata', '{}'::jsonb), auth.uid())
  returning * into b;
  insert into public.leads (division, source, title, customer_id, contact_name, contact_email, contact_phone, company_name, event_date, estimated_value, description, created_by)
  values ('EVENT_PRODUCTION', (case b.source when 'WEBSITE' then 'WEBSITE' when 'PHONE' then 'PHONE' when 'EMAIL' then 'EMAIL' else 'OTHER' end)::public.lead_source,
    b.title, v_customer, b.contact_name, b.contact_email, b.contact_phone, b.company_name, b.event_date, b.estimated_budget, b.objectives, auth.uid())
  returning id into v_lead;
  update public.event_briefs set lead_id = v_lead where id = b.id returning * into b;
  return b;
end $$;

create or replace function public.create_project_from_brief(p_brief_id uuid, p_customer_id uuid default null, p_project_manager_id uuid default null, p_sales_owner_id uuid default null)
returns public.event_projects
language plpgsql security definer set search_path = public as $$
declare b public.event_briefs; p public.event_projects; c uuid; wh uuid;
begin
  perform app.assert_permission('events.projects.write');
  select * into b from public.event_briefs where id = p_brief_id for update;
  if b.id is null then perform app.not_found('Event brief', p_brief_id); end if;
  if b.converted_project_id is not null then select * into p from public.event_projects where id = b.converted_project_id; return p; end if;
  c := coalesce(p_customer_id, b.customer_id);
  if c is null then
    insert into public.customers (type, display_name, legal_name, email, phone, source, created_by)
    values (coalesce(b.customer_type, (case when b.company_name is not null then 'COMPANY' else 'INDIVIDUAL' end)::public.customer_type), coalesce(b.company_name, b.contact_name), b.company_name, b.contact_email, b.contact_phone, 'WEBSITE', auth.uid())
    returning id into c;
    insert into public.customer_contacts (customer_id, first_name, last_name, email, phone, is_primary)
    values (c, split_part(b.contact_name, ' ', 1), coalesce(nullif(substr(b.contact_name, length(split_part(b.contact_name, ' ', 1)) + 2), ''), ''), b.contact_email, b.contact_phone, true);
  end if;
  select id into wh from public.warehouses where is_default limit 1;
  insert into public.event_projects (status, customer_id, brief_id, lead_id, title, event_type, description, starts_at, ends_at, venue_name, venue_address, city, expected_attendees,
    project_manager_id, sales_owner_id, warehouse_id, currency, created_by)
  values ('BRIEFING', c, b.id, b.lead_id, b.title, b.event_type, b.objectives,
    case when b.event_date is not null then (b.event_date::timestamp + coalesce(b.start_time, time '09:00')) at time zone 'Africa/Tunis' end,
    case when b.event_date is not null then ((coalesce(b.event_end_date, b.event_date)::timestamp + coalesce(b.start_time, time '09:00')) at time zone 'Africa/Tunis') + make_interval(hours => coalesce(b.duration_hours, 8)::int) end,
    b.location_name, b.location_address, b.city, b.expected_attendees, p_project_manager_id, coalesce(p_sales_owner_id, b.assigned_to, auth.uid()), wh, b.currency, auth.uid())
  returning * into p;
  update public.event_briefs set status = 'CONVERTED', converted_project_id = p.id, customer_id = c, updated_by = auth.uid() where id = b.id;
  update public.leads set customer_id = coalesce(customer_id, c), status = case when status = 'NEW' then 'QUALIFIED' else status end, converted_event_project_id = p.id where id = b.lead_id;
  insert into public.event_project_activity_logs (project_id, type, message, created_by) values (p.id, 'CREATED', format('Project created from brief %s', b.brief_number), auth.uid());
  return p;
end $$;

create or replace function public.create_event_proposal(p_project_id uuid, p_title text default null) returns public.event_proposals
language plpgsql security definer set search_path = public as $$
declare p public.event_projects; pr public.event_proposals; v public.event_proposal_versions; v_validity int; v_terms text;
begin
  perform app.assert_permission('events.proposals.write');
  select * into p from public.event_projects where id = p_project_id;
  if p.id is null then perform app.not_found('Event project', p_project_id); end if;
  v_validity := coalesce((select (value ->> 'proposalValidityDays')::int from public.settings where key = 'documents.terms'), 30);
  v_terms := (select value ->> 'termsAndConditions' from public.settings where key = 'documents.terms');
  insert into public.event_proposals (project_id, customer_id, title, currency, valid_until, terms_and_conditions, created_by)
  values (p.id, p.customer_id, coalesce(p_title, p.title), p.currency, current_date + v_validity, v_terms, auth.uid()) returning * into pr;
  insert into public.event_proposal_versions (proposal_id, version_number, created_by) values (pr.id, 1, auth.uid()) returning * into v;
  update public.event_proposals set current_version_id = v.id where id = pr.id returning * into pr;
  update public.event_projects set status = 'PROPOSAL_PREPARATION' where id = p.id and status = 'CONCEPT_DEVELOPMENT';
  update public.leads set status = 'PROPOSAL' where id = p.lead_id and status in ('NEW','CONTACTED','QUALIFIED');
  return pr;
end $$;

create or replace function public.new_proposal_version(p_proposal_id uuid) returns public.event_proposal_versions
language plpgsql security definer set search_path = public as $$
declare pr public.event_proposals; cur public.event_proposal_versions; v public.event_proposal_versions; s record; new_section uuid;
begin
  perform app.assert_permission('events.proposals.write');
  select * into pr from public.event_proposals where id = p_proposal_id for update;
  if pr.id is null then perform app.not_found('Proposal', p_proposal_id); end if;
  if pr.status in ('ACCEPTED','CANCELLED') then raise exception using errcode = 'WE003', message = format('Proposal is %s', pr.status); end if;
  select * into cur from public.event_proposal_versions where id = pr.current_version_id;
  if cur.status = 'DRAFT' then return cur; end if;
  insert into public.event_proposal_versions (proposal_id, version_number, summary, created_by)
  values (pr.id, cur.version_number + 1, cur.summary, auth.uid()) returning * into v;
  for s in select * from public.event_proposal_sections where version_id = cur.id order by sort_order loop
    insert into public.event_proposal_sections (version_id, title, description, sort_order) values (v.id, s.title, s.description, s.sort_order) returning id into new_section;
    insert into public.event_proposal_items (version_id, section_id, category, description, equipment_id, supplier_id, staff_role, quantity, duration, unit, unit_cost, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, is_optional, sort_order, notes)
    select v.id, new_section, category, description, equipment_id, supplier_id, staff_role, quantity, duration, unit, unit_cost, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, is_optional, sort_order, notes
    from public.event_proposal_items where version_id = cur.id and section_id = s.id;
  end loop;
  insert into public.event_proposal_items (version_id, section_id, category, description, equipment_id, supplier_id, staff_role, quantity, duration, unit, unit_cost, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, is_optional, sort_order, notes)
  select v.id, null, category, description, equipment_id, supplier_id, staff_role, quantity, duration, unit, unit_cost, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, is_optional, sort_order, notes
  from public.event_proposal_items where version_id = cur.id and section_id is null;
  update public.event_proposals set current_version_id = v.id, status = case when status = 'SENT' then 'DRAFT' else status end where id = pr.id;
  select * into v from public.event_proposal_versions where id = v.id;
  return v;
end $$;

-- Issue the current draft version (freezes it) and mark the proposal SENT.
create or replace function public.send_event_proposal(p_proposal_id uuid, p_to_email text default null) returns public.event_proposals
language plpgsql security definer set search_path = public as $$
declare pr public.event_proposals; v public.event_proposal_versions;
begin
  perform app.assert_permission('events.proposals.send');
  select * into pr from public.event_proposals where id = p_proposal_id for update;
  if pr.id is null then perform app.not_found('Proposal', p_proposal_id); end if;
  select * into v from public.event_proposal_versions where id = pr.current_version_id;
  if not exists (select 1 from public.event_proposal_items where version_id = v.id and not is_optional) then
    raise exception using errcode = 'WE003', message = 'Proposal has no billable lines';
  end if;
  if v.status = 'DRAFT' then
    update public.event_proposal_versions set status = 'SUPERSEDED' where proposal_id = pr.id and status = 'ISSUED';
    update public.event_proposal_versions set status = 'ISSUED', issued_at = now(), updated_by = auth.uid() where id = v.id;
  end if;
  update public.event_proposals set status = 'SENT', sent_at = now(), sent_to_email = coalesce(p_to_email, sent_to_email, (select email::text from public.customers where id = pr.customer_id)), updated_by = auth.uid()
  where id = pr.id returning * into pr;
  update public.event_projects set status = 'NEGOTIATION' where id = pr.project_id and status = 'PROPOSAL_PREPARATION';
  insert into public.event_project_activity_logs (project_id, type, message, metadata, created_by)
  values (pr.project_id, 'PROPOSAL_SENT', format('Proposal %s v%s sent', pr.proposal_number, v.version_number), jsonb_build_object('proposalId', pr.id, 'versionId', v.id), auth.uid());
  return pr;
end $$;

-- Record customer approval. Creates budget, milestones, tasks, requirements, checklists, timeline.
create or replace function public.approve_event_proposal(p_proposal_id uuid, p_accepted_by_name text, p_method public.acceptance_method default 'SIGNED_DOCUMENT', p_notes text default null, p_project_manager_id uuid default null)
returns public.event_projects
language plpgsql security definer set search_path = public as $$
declare
  pr public.event_proposals; v public.event_proposal_versions; p public.event_projects; b public.event_budgets; it record;
  v_days numeric; v_cost numeric; ev_start timestamptz; ev_end timestamptz; setup_at timestamptz; dism_at timestamptz; ck uuid;
begin
  perform app.assert_permission('events.proposals.approve');
  select * into pr from public.event_proposals where id = p_proposal_id for update;
  if pr.id is null then perform app.not_found('Proposal', p_proposal_id); end if;
  if pr.status <> 'SENT' then raise exception using errcode = 'WE003', message = format('Only SENT proposals can be approved (is %s)', pr.status); end if;
  select * into v from public.event_proposal_versions where id = pr.current_version_id;
  if v.status <> 'ISSUED' then raise exception using errcode = 'WE003', message = 'Current version must be issued before approval'; end if;
  select * into p from public.event_projects where id = pr.project_id for update;

  update public.event_proposals set status = 'ACCEPTED', accepted_by_name = p_accepted_by_name, acceptance_method = p_method, acceptance_notes = p_notes, acceptance_recorded_by = auth.uid(), updated_by = auth.uid()
  where id = pr.id;
  update public.event_proposals set status = 'SUPERSEDED' where project_id = p.id and id <> pr.id and status in ('DRAFT','SENT');

  ev_start := coalesce(p.starts_at, now() + interval '30 days');
  ev_end := coalesce(p.ends_at, ev_start + interval '8 hours');
  setup_at := coalesce(p.setup_starts_at, ev_start - interval '1 day');
  dism_at := coalesce(p.dismantle_ends_at, ev_end + interval '12 hours');

  update public.event_projects
  set approved_proposal_id = pr.id, approved_version_id = v.id, contract_value = v.net_total, estimated_cost = v.total_cost,
      project_manager_id = coalesce(p_project_manager_id, project_manager_id), setup_starts_at = setup_at, dismantle_ends_at = dism_at,
      starts_at = ev_start, ends_at = ev_end, updated_by = auth.uid()
  where id = p.id;
  -- Walk the status machine up to APPROVED from wherever the project is.
  if p.status = 'LEAD' then update public.event_projects set status = 'BRIEFING' where id = p.id; end if;
  if p.status in ('LEAD','BRIEFING') then update public.event_projects set status = 'CONCEPT_DEVELOPMENT' where id = p.id; end if;
  if p.status in ('LEAD','BRIEFING','CONCEPT_DEVELOPMENT') then update public.event_projects set status = 'PROPOSAL_PREPARATION' where id = p.id; end if;
  update public.event_projects set status = 'APPROVED' where id = p.id and status in ('PROPOSAL_PREPARATION','NEGOTIATION');
  update public.leads set status = 'WON' where id = p.lead_id and status not in ('WON','LOST');

  -- Budget from the approved version
  insert into public.event_budgets (project_id, version, status, source_version_id, currency, approved_at, approved_by, created_by)
  values (p.id, coalesce((select max(version) from public.event_budgets where project_id = p.id), 0) + 1, 'APPROVED', v.id, pr.currency, now(), auth.uid(), auth.uid())
  returning * into b;
  for it in select * from public.event_proposal_items where version_id = v.id and not is_optional order by sort_order loop
    v_days := it.duration;
    v_cost := it.total_cost;
    if it.category = 'EQUIPMENT' and it.equipment_id is not null and it.unit_cost = 0 then
      v_cost := app.internal_equipment_cost(it.equipment_id, v_days, it.quantity);
    end if;
    insert into public.event_budget_items (budget_id, category, description, proposal_item_id, equipment_id, supplier_id, quantity, unit, estimated_unit_cost, estimated_cost, revenue, sort_order)
    values (b.id, it.category, it.description, it.id, it.equipment_id, it.supplier_id, it.quantity * it.duration, it.unit, case when it.quantity * it.duration = 0 then 0 else round(v_cost / (it.quantity * it.duration), 3) end, v_cost, it.net, it.sort_order);

    if it.category = 'EQUIPMENT' and it.equipment_id is not null then
      insert into public.event_equipment_requirements (project_id, proposal_item_id, equipment_id, warehouse_id, quantity, starts_at, ends_at, internal_cost)
      values (p.id, it.id, it.equipment_id, p.warehouse_id, ceil(it.quantity)::int, setup_at, dism_at, v_cost);
    elsif it.category = 'STAFF' then
      insert into public.event_staff_requirements (project_id, proposal_item_id, role_title, headcount, starts_at, ends_at, budgeted_cost)
      values (p.id, it.id, coalesce(it.staff_role, it.description), ceil(it.quantity)::int, setup_at, dism_at, v_cost);
    elsif it.category in ('SUPPLIER','CATERING','ENTERTAINMENT','VENUE','DECORATION','LOGISTICS') then
      insert into public.event_supplier_requirements (project_id, proposal_item_id, supplier_id, category, description, quantity, estimated_cost)
      values (p.id, it.id, it.supplier_id, it.category, it.description, it.quantity, v_cost);
    end if;
  end loop;
  update public.event_projects set estimated_cost = (select total_estimated_cost from public.event_budgets where id = b.id) where id = p.id;

  -- Milestones + tasks
  insert into public.event_milestones (project_id, kind, title, due_at, sort_order) values
    (p.id, 'KICKOFF', 'Kick-off & planning', now() + interval '2 days', 1),
    (p.id, 'SUPPLIERS', 'Suppliers confirmed', ev_start - interval '21 days', 2),
    (p.id, 'EQUIPMENT', 'Equipment allocated', ev_start - interval '14 days', 3),
    (p.id, 'CREW', 'Crew scheduled', ev_start - interval '10 days', 4),
    (p.id, 'LOGISTICS', 'Logistics plan ready', ev_start - interval '7 days', 5),
    (p.id, 'SETUP', 'Setup & installation', setup_at, 6),
    (p.id, 'EVENT', 'Event live', ev_start, 7),
    (p.id, 'DISMANTLING', 'Dismantling & returns', ev_end, 8),
    (p.id, 'CLOSURE', 'Financial closure', ev_end + interval '14 days', 9);

  for it in select id, kind, due_at from public.event_milestones where project_id = p.id loop
    case it.kind
      when 'KICKOFF' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Internal kick-off meeting and production brief', 'PRODUCTION', 'HIGH', it.due_at, p.project_manager_id, auth.uid()),
          (p.id, it.id, 'Confirm venue access, schedule and technical constraints', 'PRODUCTION', 'HIGH', it.due_at + interval '3 days', p.project_manager_id, auth.uid()),
          (p.id, it.id, 'Issue deposit invoice to customer', 'FINANCE', 'HIGH', it.due_at, null, auth.uid());
      when 'SUPPLIERS' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Issue purchase orders to suppliers', 'PROCUREMENT', 'HIGH', it.due_at, p.project_manager_id, auth.uid());
      when 'EQUIPMENT' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Reserve equipment for setup → dismantling window', 'TECHNICAL', 'HIGH', it.due_at, p.project_manager_id, auth.uid()),
          (p.id, it.id, 'Technical drawings and power plan', 'TECHNICAL', 'MEDIUM', it.due_at, null, auth.uid());
      when 'CREW' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Assign crew and freelancers to staff requirements', 'PRODUCTION', 'HIGH', it.due_at, p.project_manager_id, auth.uid());
      when 'LOGISTICS' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Plan deliveries, vehicles and drivers', 'LOGISTICS', 'HIGH', it.due_at, null, auth.uid()),
          (p.id, it.id, 'Prepare pick list and load plan', 'LOGISTICS', 'MEDIUM', it.due_at + interval '3 days', null, auth.uid());
      when 'SETUP' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, is_event_day, assignee_id, created_by) values
          (p.id, it.id, 'Load-in and installation per technical plan', 'EXECUTION', 'URGENT', it.due_at, true, p.project_manager_id, auth.uid()),
          (p.id, it.id, 'Technical checks (sound, lighting, LED, power)', 'EXECUTION', 'URGENT', it.due_at + interval '6 hours', true, null, auth.uid());
      when 'EVENT' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, is_event_day, assignee_id, created_by) values
          (p.id, it.id, 'Run of show and client handover', 'EXECUTION', 'URGENT', it.due_at, true, p.project_manager_id, auth.uid());
      when 'DISMANTLING' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, is_event_day, assignee_id, created_by) values
          (p.id, it.id, 'Dismantle, pack and load-out', 'EXECUTION', 'HIGH', it.due_at, true, null, auth.uid()),
          (p.id, it.id, 'Return equipment to warehouse and inspect', 'LOGISTICS', 'HIGH', it.due_at + interval '1 day', false, null, auth.uid());
      when 'CLOSURE' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Record staff hours, supplier bills and expenses', 'FINANCE', 'HIGH', it.due_at - interval '7 days', null, auth.uid()),
          (p.id, it.id, 'Issue final invoice and close project', 'FINANCE', 'HIGH', it.due_at, null, auth.uid());
      else null;
    end case;
  end loop;

  -- Checklists
  insert into public.event_checklists (project_id, kind, title, sort_order) values (p.id, 'INSTALLATION', 'Installation checklist', 1) returning id into ck;
  insert into public.event_checklist_items (checklist_id, label, sort_order) values
    (ck, 'Venue access confirmed and keys/badges collected', 1), (ck, 'Stage and structures assembled and levelled', 2), (ck, 'Power distribution installed and earthed', 3),
    (ck, 'Furniture and decoration placed per plan', 4), (ck, 'Safety walk-through done', 5);
  insert into public.event_checklists (project_id, kind, title, sort_order) values (p.id, 'TECHNICAL', 'Technical checklist', 2) returning id into ck;
  insert into public.event_checklist_items (checklist_id, label, sort_order) values
    (ck, 'Sound system line-checked and tuned', 1), (ck, 'Lighting rig focused and programmed', 2), (ck, 'LED screens mapped and content tested', 3),
    (ck, 'Microphones and playback tested', 4), (ck, 'Backup power and spares on site', 5);
  insert into public.event_checklists (project_id, kind, title, sort_order) values (p.id, 'DISMANTLING', 'Dismantling checklist', 3) returning id into ck;
  insert into public.event_checklist_items (checklist_id, label, sort_order) values
    (ck, 'Equipment counted and packed', 1), (ck, 'Damages photographed and reported', 2), (ck, 'Venue left clean and handed back', 3), (ck, 'Vehicles loaded and departed', 4);

  -- Timeline skeleton
  insert into public.event_timeline_entries (project_id, kind, title, starts_at, ends_at, sort_order) values
    (p.id, 'LOAD_IN', 'Load-in', setup_at, setup_at + interval '2 hours', 1),
    (p.id, 'SETUP', 'Installation', setup_at + interval '2 hours', ev_start - interval '2 hours', 2),
    (p.id, 'SOUNDCHECK', 'Technical checks', ev_start - interval '2 hours', ev_start - interval '30 minutes', 3),
    (p.id, 'SHOW', 'Event live', ev_start, ev_end, 4),
    (p.id, 'DISMANTLE', 'Dismantling', ev_end, dism_at, 5);

  insert into public.event_project_activity_logs (project_id, type, message, metadata, created_by)
  values (p.id, 'APPROVED', format('Proposal %s v%s approved by %s (%s)', pr.proposal_number, v.version_number, p_accepted_by_name, p_method), jsonb_build_object('proposalId', pr.id, 'versionId', v.id, 'contractValue', v.net_total), auth.uid());

  select * into p from public.event_projects where id = p.id;
  return p;
end $$;

-- Reserve equipment for all (or selected) requirements of a project.
create or replace function public.reserve_project_equipment(p_project_id uuid, p_requirement_ids uuid[] default null) returns int
language plpgsql security definer set search_path = public as $$
declare p public.event_projects; r record; n int := 0; wh uuid;
begin
  perform app.assert_permission('events.projects.write', 'inventory.reservations.write');
  select * into p from public.event_projects where id = p_project_id;
  if p.id is null then perform app.not_found('Event project', p_project_id); end if;
  for r in select * from public.event_equipment_requirements where project_id = p.id and status = 'REQUIRED' and (p_requirement_ids is null or id = any (p_requirement_ids)) loop
    wh := coalesce(r.warehouse_id, p.warehouse_id, (select id from public.warehouses where is_default limit 1));
    perform public.reserve_inventory(r.equipment_id, wh, tstzrange(r.starts_at, r.ends_at, '[)'), r.quantity, 'EVENT_PROJECT', p.id, r.id, 'CONFIRMED', null, null, p.project_number);
    update public.event_equipment_requirements set status = 'RESERVED', warehouse_id = wh where id = r.id;
    n := n + 1;
  end loop;
  insert into public.event_project_activity_logs (project_id, type, message, created_by) values (p.id, 'EQUIPMENT_RESERVED', format('%s equipment requirement(s) reserved', n), auth.uid());
  return n;
end $$;

create or replace function public.transition_event_project(p_project_id uuid, p_status public.event_project_status, p_reason text default null) returns public.event_projects
language plpgsql security definer set search_path = public as $$
declare p public.event_projects;
begin
  perform app.assert_permission('events.projects.write');
  select * into p from public.event_projects where id = p_project_id for update;
  if p.id is null then perform app.not_found('Event project', p_project_id); end if;
  if p_status in ('CANCELLED','LOST') then
    perform public.release_reservations('EVENT_PROJECT', p.id, coalesce(p_reason, p_status::text));
    update public.event_tasks set status = 'CANCELLED' where project_id = p.id and status in ('TODO','IN_PROGRESS','BLOCKED');
    update public.event_equipment_requirements set status = 'CANCELLED' where project_id = p.id and status in ('REQUIRED','RESERVED');
    update public.leads set status = 'LOST', lost_reason = p_reason where id = p.lead_id and status not in ('WON','LOST');
    update public.event_projects set status = p_status, cancellation_reason = case when p_status = 'CANCELLED' then p_reason end, lost_reason = case when p_status = 'LOST' then p_reason end, updated_by = auth.uid()
    where id = p.id returning * into p;
  elsif p_status = 'COMPLETED' then
    perform app.assert_permission('events.projects.close');
    update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = 'Project completed' where source_type = 'EVENT_PROJECT' and source_id = p.id and status in ('HELD','CONFIRMED');
    update public.event_projects set status = 'COMPLETED', updated_by = auth.uid() where id = p.id returning * into p;
  else
    update public.event_projects set status = p_status, updated_by = auth.uid() where id = p.id returning * into p;
  end if;
  return p;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
select app.apply_rls('public.event_briefs', 'events.briefs.read', 'events.briefs.write');
select app.apply_rls('public.event_projects', 'events.projects.read', 'events.projects.write');
select app.apply_rls('public.event_project_contacts', 'events.projects.read', 'events.projects.write');
select app.apply_rls('public.event_project_activity_logs', 'events.projects.read', 'events.projects.read');
select app.apply_rls('public.event_proposals', 'events.proposals.read', 'events.proposals.write');
select app.apply_rls('public.event_proposal_versions', 'events.proposals.read', 'events.proposals.write');
select app.apply_rls('public.event_proposal_sections', 'events.proposals.read', 'events.proposals.write');
select app.apply_rls('public.event_proposal_items', 'events.proposals.read', 'events.proposals.write');
select app.apply_rls('public.event_budgets', 'events.budgets.read', 'events.budgets.write');
select app.apply_rls('public.event_budget_items', 'events.budgets.read', 'events.budgets.write');
select app.apply_rls('public.event_milestones', 'events.tasks.read', 'events.tasks.write');
select app.apply_rls('public.event_tasks', 'events.tasks.read', 'events.tasks.write');
select app.apply_rls('public.event_task_comments', 'events.tasks.read', 'events.tasks.read');
select app.apply_rls('public.event_project_documents', 'events.projects.read', 'events.projects.write');
select app.apply_rls('public.event_equipment_requirements', 'events.projects.read', 'events.projects.write');
select app.apply_rls('public.event_staff_requirements', 'events.projects.read', 'events.projects.write');
select app.apply_rls('public.event_supplier_requirements', 'events.projects.read', 'events.projects.write');
select app.apply_rls('public.event_timeline_entries', 'events.projects.read', 'events.execution.write');
select app.apply_rls('public.event_checklists', 'events.projects.read', 'events.execution.write');
select app.apply_rls('public.event_checklist_items', 'events.projects.read', 'events.execution.write');
select app.apply_rls('public.event_incidents', 'events.projects.read', 'events.execution.write');
-- Assignees may update their own tasks even without the general write permission.
create policy tasks_assignee_update on public.event_tasks for update to authenticated
  using (assignee_id = auth.uid()) with check (assignee_id = auth.uid());
create policy task_comments_insert_own on public.event_task_comments for insert to authenticated
  with check (created_by = auth.uid() and app.has_permission('events.tasks.read'));

do $$
declare f text;
begin
  foreach f in array array[
    'public.submit_event_brief(jsonb)', 'public.create_project_from_brief(uuid,uuid,uuid,uuid)', 'public.create_event_proposal(uuid,text)', 'public.new_proposal_version(uuid)',
    'public.send_event_proposal(uuid,text)', 'public.approve_event_proposal(uuid,text,public.acceptance_method,text,uuid)', 'public.reserve_project_equipment(uuid,uuid[])',
    'public.transition_event_project(uuid,public.event_project_status,text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
