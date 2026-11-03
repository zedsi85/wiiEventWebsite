-- ============================================================================
-- 0002 IDENTITY & RBAC
-- profiles, roles, permissions, user_roles, role_permissions, user_activity_logs
-- app.has_permission() used by every RLS policy; app.apply_rls() helper.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email extensions.citext not null unique,
  full_name text not null default '',
  phone text,
  avatar_url text,
  job_title text,
  is_active boolean not null default true,
  locale text not null default 'fr',
  timezone text not null default 'Africa/Tunis',
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'One row per auth user. Mirrors auth.users; holds business profile data.';

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,60}$'),
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = '*' or code ~ '^[a-z_]+\.(\*|[a-z_]+\.[a-z_]+)$'),
  domain text generated always as (split_part(code, '.', 1)) stored,
  description text,
  created_at timestamptz not null default now()
);
comment on table public.permissions is 'Granular permission codes: <domain>.<resource>.<action>, <domain>.* or *.';

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_id uuid not null references public.permissions (id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete cascade,
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role_id)
);
create index if not exists user_roles_role_idx on public.user_roles (role_id);

create table if not exists public.user_activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text,
  user_agent text,
  request_id text,
  created_at timestamptz not null default now()
);
create index if not exists user_activity_logs_user_idx on public.user_activity_logs (user_id, created_at desc);
create index if not exists user_activity_logs_entity_idx on public.user_activity_logs (entity_type, entity_id, created_at desc);
create index if not exists user_activity_logs_created_idx on public.user_activity_logs (created_at desc);

select app.attach_standard_triggers('public.profiles');
select app.attach_standard_triggers('public.roles');
select app.attach_audit('public.profiles');
select app.attach_audit('public.roles');
select app.attach_audit('public.role_permissions');
select app.attach_audit('public.user_roles');

-- ---------------------------------------------------------------------------
-- Auth → profile sync
-- ---------------------------------------------------------------------------
create or replace function app.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), new.phone)
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_auth_user();

create or replace function app.handle_auth_user_email_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function app.handle_auth_user_email_change();

-- ---------------------------------------------------------------------------
-- Permission resolution
-- ---------------------------------------------------------------------------
create or replace function app.user_permissions(p_user uuid) returns setof text
language sql stable security definer set search_path = public as $$
  select distinct p.code
  from public.user_roles ur
  join public.profiles pr on pr.id = ur.user_id and pr.is_active
  join public.role_permissions rp on rp.role_id = ur.role_id
  join public.permissions p on p.id = rp.permission_id
  where ur.user_id = p_user
$$;

create or replace function app.has_permission(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select true
    from public.user_roles ur
    join public.profiles pr on pr.id = ur.user_id and pr.is_active
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    where ur.user_id = auth.uid()
      and (p.code = p_code or p.code = '*' or p.code = split_part(p_code, '.', 1) || '.*')
    limit 1
  ), false)
$$;

create or replace function app.has_any_permission(variadic p_codes text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles pr on pr.id = ur.user_id and pr.is_active
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    join unnest(p_codes) c(code) on (p.code = c.code or p.code = '*' or p.code = split_part(c.code, '.', 1) || '.*')
    where ur.user_id = auth.uid()
  )
$$;

create or replace function app.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active)
$$;

grant execute on function app.user_permissions(uuid), app.has_permission(text), app.has_any_permission(text[]), app.is_active_user() to authenticated, service_role;

-- Generic RLS applier: read/insert/update/delete gated by permission codes.
create or replace function app.apply_rls(p_table regclass, p_read text, p_write text, p_delete text default null) returns void
language plpgsql as $$
declare t text := p_table::text; d text := coalesce(p_delete, p_write);
begin
  execute format('revoke all on %s from anon', t);
  execute format('alter table %s enable row level security', t);
  execute format('alter table %s force row level security', t);
  execute format('drop policy if exists p_select on %s', t);
  execute format('drop policy if exists p_insert on %s', t);
  execute format('drop policy if exists p_update on %s', t);
  execute format('drop policy if exists p_delete on %s', t);
  execute format('create policy p_select on %s for select to authenticated using (app.has_permission(%L))', t, p_read);
  execute format('create policy p_insert on %s for insert to authenticated with check (app.has_permission(%L))', t, p_write);
  execute format('create policy p_update on %s for update to authenticated using (app.has_permission(%L)) with check (app.has_permission(%L))', t, p_write, p_write);
  execute format('create policy p_delete on %s for delete to authenticated using (app.has_permission(%L))', t, d);
end $$;

-- ---------------------------------------------------------------------------
-- RLS for identity tables
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.roles, public.permissions, public.role_permissions, public.user_roles, public.user_activity_logs from anon;

alter table public.profiles enable row level security; alter table public.profiles force row level security;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or app.has_permission('identity.users.read'));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or app.has_permission('identity.users.write'))
  with check (id = auth.uid() or app.has_permission('identity.users.write'));
-- Inserts happen only through the auth trigger (security definer) or service role.

-- Self-updates may not change privileged columns.
create or replace function app.guard_profile_self_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() = old.id and not app.has_permission('identity.users.write') then
    if new.is_active is distinct from old.is_active or new.email is distinct from old.email then
      raise exception using errcode = 'WE006', message = 'You cannot change your own account status or email';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile_self_update on public.profiles;
create trigger trg_guard_profile_self_update before update on public.profiles
  for each row execute function app.guard_profile_self_update();

alter table public.roles enable row level security; alter table public.roles force row level security;
create policy roles_select on public.roles for select to authenticated using (app.is_active_user());
create policy roles_insert on public.roles for insert to authenticated with check (app.has_permission('identity.roles.write'));
create policy roles_update on public.roles for update to authenticated using (app.has_permission('identity.roles.write')) with check (app.has_permission('identity.roles.write'));
create policy roles_delete on public.roles for delete to authenticated using (app.has_permission('identity.roles.write') and not is_system);

alter table public.permissions enable row level security; alter table public.permissions force row level security;
create policy permissions_select on public.permissions for select to authenticated using (app.is_active_user());

alter table public.role_permissions enable row level security; alter table public.role_permissions force row level security;
create policy role_permissions_select on public.role_permissions for select to authenticated using (app.is_active_user());
create policy role_permissions_write on public.role_permissions for all to authenticated
  using (app.has_permission('identity.roles.write')) with check (app.has_permission('identity.roles.write'));

alter table public.user_roles enable row level security; alter table public.user_roles force row level security;
create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = auth.uid() or app.has_permission('identity.users.read'));
create policy user_roles_write on public.user_roles for all to authenticated
  using (app.has_permission('identity.users.write')) with check (app.has_permission('identity.users.write'));

alter table public.user_activity_logs enable row level security; alter table public.user_activity_logs force row level security;
create policy activity_select on public.user_activity_logs for select to authenticated
  using (user_id = auth.uid() or app.has_permission('identity.activity.read'));
create policy activity_insert on public.user_activity_logs for insert to authenticated
  with check (user_id = auth.uid());

-- settings & audit_logs policies (tables created in 0001)
create policy settings_select on public.settings for select to authenticated
  using (is_public or app.has_permission('system.settings.read'));
create policy settings_write on public.settings for all to authenticated
  using (app.has_permission('system.settings.write')) with check (app.has_permission('system.settings.write'));
create policy audit_select on public.audit_logs for select to authenticated
  using (app.has_permission('system.audit.read'));

-- ---------------------------------------------------------------------------
-- RPC: current user's profile with roles + permissions
-- ---------------------------------------------------------------------------
create or replace function public.my_profile() returns jsonb
language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'email', p.email, 'fullName', p.full_name, 'phone', p.phone, 'avatarUrl', p.avatar_url,
    'jobTitle', p.job_title, 'isActive', p.is_active, 'locale', p.locale, 'timezone', p.timezone, 'createdAt', p.created_at,
    'roles', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'code', r.code, 'name', r.name) order by r.name)
                       from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = p.id), '[]'::jsonb),
    'permissions', coalesce((select jsonb_agg(code order by code) from app.user_permissions(p.id) code), '[]'::jsonb)
  )
  from public.profiles p where p.id = auth.uid()
$$;
grant execute on function public.my_profile() to authenticated;

-- ---------------------------------------------------------------------------
-- Permission catalog
-- ---------------------------------------------------------------------------
insert into public.permissions (code, description) values
  ('*', 'Super administrator — every permission'),
  -- identity
  ('identity.users.read', 'View users'), ('identity.users.write', 'Create, edit, deactivate users and assign roles'),
  ('identity.roles.read', 'View roles'), ('identity.roles.write', 'Create and edit roles and their permissions'),
  ('identity.activity.read', 'View all user activity logs'),
  -- system
  ('system.settings.read', 'View settings'), ('system.settings.write', 'Change settings'),
  ('system.audit.read', 'View audit logs'), ('system.documents.read', 'View documents'), ('system.documents.write', 'Upload and generate documents'),
  ('system.notifications.read', 'View notifications'), ('system.notifications.write', 'Manage notification preferences and send notifications'),
  -- crm
  ('crm.customers.read', 'View customers'), ('crm.customers.write', 'Create and edit customers, contacts, addresses'),
  ('crm.leads.read', 'View leads'), ('crm.leads.write', 'Create and edit leads'),
  -- catalog
  ('catalog.equipment.read', 'View equipment catalog'), ('catalog.equipment.write', 'Create and edit equipment and categories'),
  ('catalog.pricing.write', 'Edit rental pricing and price rules'),
  -- inventory
  ('inventory.stock.read', 'View stock, assets and movements'), ('inventory.stock.write', 'Record receipts, adjustments, transfers, write-offs'),
  ('inventory.reservations.read', 'View reservations and availability detail'), ('inventory.reservations.write', 'Create, confirm and release reservations'),
  ('inventory.warehouses.read', 'View warehouses'), ('inventory.warehouses.write', 'Create and edit warehouses and locations'),
  ('inventory.maintenance.read', 'View maintenance'), ('inventory.maintenance.write', 'Schedule and close maintenance'),
  ('inventory.checkouts.write', 'Check equipment out and in, record inspections'),
  -- rental
  ('rental.requests.read', 'View rental requests'), ('rental.requests.write', 'Process rental requests'),
  ('rental.quotations.read', 'View rental quotations'), ('rental.quotations.write', 'Create and edit rental quotations'), ('rental.quotations.send', 'Send quotations and record acceptance'),
  ('rental.orders.read', 'View rental orders'), ('rental.orders.write', 'Create and edit rental orders'), ('rental.orders.confirm', 'Confirm orders and reserve stock'),
  ('rental.orders.dispatch', 'Prepare and dispatch orders'), ('rental.orders.return', 'Record returns and inspections'), ('rental.orders.cancel', 'Cancel orders'),
  ('rental.incidents.write', 'Record rental incidents'), ('rental.deposits.write', 'Record and settle deposits'),
  -- events
  ('events.briefs.read', 'View event briefs'), ('events.briefs.write', 'Create and process event briefs'),
  ('events.projects.read', 'View event projects'), ('events.projects.write', 'Create and edit event projects'), ('events.projects.close', 'Close event projects financially'),
  ('events.proposals.read', 'View proposals'), ('events.proposals.write', 'Build and edit proposals'), ('events.proposals.send', 'Send proposals'), ('events.proposals.approve', 'Record customer approval of proposals'),
  ('events.budgets.read', 'View budgets'), ('events.budgets.write', 'Edit budgets'),
  ('events.tasks.read', 'View tasks and milestones'), ('events.tasks.write', 'Create and edit tasks and milestones'),
  ('events.execution.write', 'Update event-day checklists and incidents'),
  -- procurement
  ('procurement.suppliers.read', 'View suppliers'), ('procurement.suppliers.write', 'Create and edit suppliers'),
  ('procurement.orders.read', 'View purchase orders'), ('procurement.orders.write', 'Create and edit purchase orders'), ('procurement.orders.approve', 'Approve and send purchase orders'),
  ('procurement.bills.read', 'View supplier bills'), ('procurement.bills.write', 'Record supplier bills and payments'),
  -- workforce
  ('workforce.staff.read', 'View employees and freelancers'), ('workforce.staff.write', 'Create and edit staff, skills, rates, availability'),
  ('workforce.assignments.read', 'View assignments'), ('workforce.assignments.write', 'Assign staff to projects and orders'),
  ('workforce.timesheets.read', 'View timesheets'), ('workforce.timesheets.write', 'Submit timesheets'), ('workforce.timesheets.approve', 'Approve timesheets'),
  -- logistics
  ('logistics.deliveries.read', 'View deliveries'), ('logistics.deliveries.write', 'Plan and update deliveries'),
  ('logistics.vehicles.read', 'View vehicles and drivers'), ('logistics.vehicles.write', 'Manage vehicles and drivers'),
  -- finance
  ('finance.overview.read', 'View financial overview and reports'),
  ('finance.invoices.read', 'View invoices'), ('finance.invoices.write', 'Create and edit draft invoices'), ('finance.invoices.issue', 'Issue invoices and credit notes'), ('finance.invoices.cancel', 'Cancel issued invoices'),
  ('finance.payments.read', 'View payments'), ('finance.payments.write', 'Record payments and refunds'),
  ('finance.expenses.read', 'View expenses'), ('finance.expenses.write', 'Record expenses'), ('finance.expenses.approve', 'Approve expenses'),
  ('finance.accounts.write', 'Manage financial accounts and tax rates'),
  -- analytics
  ('analytics.dashboard.read', 'View dashboard KPIs')
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- Default roles
-- ---------------------------------------------------------------------------
insert into public.roles (code, name, description, is_system) values
  ('super_admin', 'Super Admin', 'Full access to everything', true),
  ('general_manager', 'General Manager', 'Runs both divisions; all operational and financial access', true),
  ('rental_manager', 'Rental Manager', 'Owns the rental pipeline from request to return', true),
  ('event_manager', 'Event Manager', 'Owns event production from brief to closure', true),
  ('sales_manager', 'Sales Manager', 'CRM, leads, quotations and proposals', true),
  ('project_manager', 'Project Manager', 'Delivers approved event projects', true),
  ('warehouse_manager', 'Warehouse Manager', 'Stock, pick lists, checkouts, returns', true),
  ('technical_manager', 'Technical Manager', 'Equipment, maintenance and technical delivery', true),
  ('logistics_manager', 'Logistics Manager', 'Vehicles, drivers and deliveries', true),
  ('finance_manager', 'Finance Manager', 'Invoices, payments, expenses, profitability', true),
  ('accountant', 'Accountant', 'Day-to-day bookkeeping', true),
  ('technician', 'Technician', 'Field staff: tasks, checklists, timesheets', true)
on conflict (code) do nothing;

create or replace function app.grant_role_permissions(p_role text, variadic p_codes text[]) returns void
language plpgsql as $$
begin
  insert into public.role_permissions (role_id, permission_id)
  select r.id, p.id from public.roles r, public.permissions p
  where r.code = p_role and p.code = any (p_codes)
  on conflict do nothing;
end $$;

-- Wildcard rows so roles can be granted whole domains.
insert into public.permissions (code, description)
select d || '.*', 'All ' || d || ' permissions'
from unnest(array['identity','system','crm','catalog','inventory','rental','events','procurement','workforce','logistics','finance','analytics']) d
on conflict (code) do nothing;

select app.grant_role_permissions('super_admin', '*');
select app.grant_role_permissions('general_manager',
  'crm.*','catalog.*','inventory.*','rental.*','events.*','procurement.*','workforce.*','logistics.*','finance.*','analytics.*',
  'system.audit.read','system.settings.read','system.settings.write','system.documents.read','system.documents.write','system.notifications.read','system.notifications.write',
  'identity.users.read','identity.roles.read','identity.activity.read');
select app.grant_role_permissions('rental_manager',
  'crm.*','catalog.*','inventory.stock.read','inventory.reservations.read','inventory.reservations.write','inventory.warehouses.read','inventory.maintenance.read','inventory.checkouts.write',
  'rental.*','logistics.deliveries.read','logistics.deliveries.write','logistics.vehicles.read','workforce.staff.read','workforce.assignments.read','workforce.assignments.write',
  'finance.invoices.read','finance.invoices.write','finance.invoices.issue','finance.payments.read','finance.payments.write',
  'analytics.dashboard.read','system.documents.read','system.documents.write','system.notifications.read');
select app.grant_role_permissions('event_manager',
  'crm.*','events.*','catalog.equipment.read','inventory.stock.read','inventory.reservations.read','inventory.reservations.write','inventory.warehouses.read',
  'workforce.staff.read','workforce.assignments.read','workforce.assignments.write','workforce.timesheets.read','workforce.timesheets.approve',
  'procurement.suppliers.read','procurement.suppliers.write','procurement.orders.read','procurement.orders.write','procurement.orders.approve','procurement.bills.read',
  'logistics.deliveries.read','logistics.deliveries.write','logistics.vehicles.read',
  'finance.invoices.read','finance.invoices.write','finance.invoices.issue','finance.payments.read','finance.expenses.read','finance.expenses.write',
  'analytics.dashboard.read','system.documents.read','system.documents.write','system.notifications.read');
select app.grant_role_permissions('sales_manager',
  'crm.*','rental.requests.read','rental.requests.write','rental.quotations.read','rental.quotations.write','rental.quotations.send','rental.orders.read',
  'events.briefs.read','events.briefs.write','events.proposals.read','events.proposals.write','events.proposals.send','events.proposals.approve','events.projects.read','events.projects.write',
  'catalog.equipment.read','inventory.reservations.read','workforce.staff.read','procurement.suppliers.read',
  'analytics.dashboard.read','system.documents.read','system.documents.write','system.notifications.read');
select app.grant_role_permissions('project_manager',
  'crm.customers.read','events.projects.read','events.projects.write','events.tasks.read','events.tasks.write','events.budgets.read','events.budgets.write','events.execution.write','events.proposals.read','events.briefs.read',
  'catalog.equipment.read','inventory.stock.read','inventory.reservations.read','inventory.reservations.write','inventory.warehouses.read',
  'workforce.staff.read','workforce.assignments.read','workforce.assignments.write','workforce.timesheets.read','workforce.timesheets.approve',
  'procurement.suppliers.read','procurement.orders.read','procurement.orders.write','procurement.bills.read',
  'logistics.deliveries.read','logistics.deliveries.write','logistics.vehicles.read',
  'finance.expenses.read','finance.expenses.write','finance.invoices.read',
  'analytics.dashboard.read','system.documents.read','system.documents.write','system.notifications.read');
select app.grant_role_permissions('warehouse_manager',
  'catalog.equipment.read','catalog.equipment.write','inventory.*','rental.orders.read','rental.orders.dispatch','rental.orders.return','rental.incidents.write',
  'events.projects.read','events.tasks.read','logistics.deliveries.read','logistics.deliveries.write','logistics.vehicles.read',
  'system.documents.read','system.documents.write','system.notifications.read');
select app.grant_role_permissions('technical_manager',
  'catalog.*','inventory.stock.read','inventory.reservations.read','inventory.maintenance.read','inventory.maintenance.write','inventory.checkouts.write','inventory.warehouses.read',
  'events.projects.read','events.tasks.read','events.tasks.write','events.execution.write','events.budgets.read','rental.orders.read',
  'workforce.staff.read','workforce.assignments.read','procurement.suppliers.read','logistics.deliveries.read',
  'system.documents.read','system.documents.write','system.notifications.read');
select app.grant_role_permissions('logistics_manager',
  'logistics.*','inventory.stock.read','inventory.warehouses.read','rental.orders.read','events.projects.read','events.tasks.read','workforce.staff.read','workforce.assignments.read','crm.customers.read',
  'system.documents.read','system.notifications.read');
select app.grant_role_permissions('finance_manager',
  'finance.*','crm.customers.read','rental.orders.read','rental.quotations.read','events.projects.read','events.proposals.read','events.budgets.read',
  'procurement.bills.read','procurement.bills.write','procurement.orders.read','procurement.suppliers.read','workforce.timesheets.read','workforce.staff.read',
  'analytics.dashboard.read','system.audit.read','system.settings.read','system.documents.read','system.documents.write','system.notifications.read');
select app.grant_role_permissions('accountant',
  'finance.overview.read','finance.invoices.read','finance.invoices.write','finance.invoices.issue','finance.payments.read','finance.payments.write','finance.expenses.read','finance.expenses.write',
  'procurement.bills.read','procurement.bills.write','procurement.suppliers.read','crm.customers.read','rental.orders.read','events.projects.read',
  'system.documents.read','system.documents.write','system.notifications.read');
select app.grant_role_permissions('technician',
  'events.projects.read','events.tasks.read','events.execution.write','inventory.stock.read','inventory.checkouts.write','rental.orders.read',
  'workforce.assignments.read','workforce.timesheets.write','logistics.deliveries.read','system.documents.read','system.notifications.read');

-- ---------------------------------------------------------------------------
-- Default settings
-- ---------------------------------------------------------------------------
insert into public.settings (key, value, description, is_public) values
  ('company.identity', '{"name":"Wii Event","legalName":"Wii Event SARL","taxId":"","address":"Tunis, Tunisia","phone":"","email":"contact@wiievent.com","website":"https://wiievent.com"}', 'Company identity printed on documents', true),
  ('company.defaults', '{"currency":"TND","timezone":"Africa/Tunis","locale":"fr-TN","country":"TN"}', 'Operating defaults', true),
  ('numbering.invoice', '{"prefix":"FAC"}', 'Invoice number prefix', false),
  ('numbering.credit_note', '{"prefix":"AV"}', 'Credit note number prefix', false),
  ('numbering.quotation', '{"prefix":"DEV"}', 'Rental quotation number prefix', false),
  ('numbering.proposal', '{"prefix":"PROP"}', 'Event proposal number prefix', false),
  ('numbering.rental_order', '{"prefix":"LOC"}', 'Rental order number prefix', false),
  ('numbering.event_project', '{"prefix":"EVT"}', 'Event project number prefix', false),
  ('numbering.purchase_order', '{"prefix":"BC"}', 'Purchase order number prefix', false),
  ('numbering.delivery', '{"prefix":"BL"}', 'Delivery note number prefix', false),
  ('numbering.rental_request', '{"prefix":"REQ"}', 'Rental request number prefix', false),
  ('numbering.event_brief', '{"prefix":"BRF"}', 'Event brief number prefix', false),
  ('numbering.payment', '{"prefix":"PAY"}', 'Payment receipt number prefix', false),
  ('numbering.expense', '{"prefix":"EXP"}', 'Expense number prefix', false),
  ('rental.policy', '{"holdMinutes":120,"depositPercent":30,"weekendDays":[6,0],"minimumDays":1,"lateFeePercentPerDay":10}', 'Rental business policy', false),
  ('inventory.internal_cost_policy', '{"mode":"PERCENT_OF_DAILY_PRICE","percentOfDailyPrice":35}', 'How internal equipment use on event projects is costed', false),
  ('finance.payment_terms', '{"defaultDueDays":30,"depositDueDays":7}', 'Default payment terms', false),
  ('documents.terms', '{"quotationValidityDays":15,"proposalValidityDays":30,"termsAndConditions":"Conditions générales de location et de prestation Wii Event."}', 'Default document terms', false)
on conflict (key) do nothing;
