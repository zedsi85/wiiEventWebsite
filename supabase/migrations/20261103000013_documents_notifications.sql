-- ============================================================================
-- 0013 DOCUMENTS & NOTIFICATIONS
-- documents, document_templates, document_versions, notifications,
-- notification_preferences, email_logs + notification fan-out helpers and
-- business-event triggers.
-- ============================================================================

do $$ begin create type public.document_kind as enum ('PROPOSAL','QUOTATION','INVOICE','CREDIT_NOTE','CONTRACT','PICK_LIST','DELIVERY_NOTE','RETURN_NOTE','PURCHASE_ORDER','RECEIPT','OTHER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.notification_channel as enum ('IN_APP','EMAIL'); exception when duplicate_object then null; end $$;
do $$ begin create type public.notification_type as enum ('RENTAL_REQUEST_NEW','EVENT_INQUIRY_NEW','QUOTATION_SENT','QUOTATION_ACCEPTED','ORDER_CONFIRMED','DELIVERY_UPCOMING','EQUIPMENT_RETURN','EVENT_UPCOMING','TASK_DEADLINE','PAYMENT_RECEIVED','OUTSTANDING_BALANCE','MAINTENANCE_ALERT','SYSTEM'); exception when duplicate_object then null; end $$;
do $$ begin create type public.email_status as enum ('QUEUED','SENT','FAILED','SKIPPED_NO_PROVIDER'); exception when duplicate_object then null; end $$;

create table if not exists public.document_templates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind public.document_kind not null,
  name text not null,
  description text,
  engine text not null default 'REACT_PDF',
  config jsonb not null default '{}'::jsonb,
  version int not null default 1,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  kind public.document_kind not null default 'OTHER',
  title text not null,
  number text,
  entity_type text,
  entity_id uuid,
  customer_id uuid references public.customers (id) on delete set null,
  storage_bucket text not null default 'documents',
  storage_path text not null,
  mime_type text not null default 'application/pdf',
  size_bytes bigint,
  checksum text,
  current_version int not null default 1,
  template_id uuid references public.document_templates (id) on delete set null,
  is_confidential boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  generated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_entity_idx on public.documents (entity_type, entity_id);
create index if not exists documents_customer_idx on public.documents (customer_id);
create index if not exists documents_kind_idx on public.documents (kind, created_at desc);

create table if not exists public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  version int not null,
  storage_path text not null,
  size_bytes bigint,
  checksum text,
  notes text,
  generated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, version)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  type public.notification_type not null default 'SYSTEM',
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text,
  entity_type text,
  entity_id uuid,
  url text,
  dedupe_key text,
  is_read boolean not null default false,
  read_at timestamptz,
  email_requested boolean not null default false,
  email_log_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists notifications_recipient_idx on public.notifications (recipient_id, is_read, created_at desc);
create unique index if not exists notifications_dedupe_uidx on public.notifications (recipient_id, dedupe_key) where dedupe_key is not null;

create table if not exists public.notification_preferences (
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  in_app boolean not null default true,
  email boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, type)
);

create table if not exists public.email_logs (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  cc text[],
  subject text not null,
  template text,
  status public.email_status not null default 'QUEUED',
  provider text,
  provider_message_id text,
  error text,
  payload jsonb not null default '{}'::jsonb,
  entity_type text,
  entity_id uuid,
  notification_id uuid references public.notifications (id) on delete set null,
  attempts int not null default 0,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists email_logs_status_idx on public.email_logs (status, created_at);
create index if not exists email_logs_entity_idx on public.email_logs (entity_type, entity_id);

select app.attach_standard_triggers(t) from unnest(array['public.document_templates','public.documents','public.notification_preferences','public.email_logs']::regclass[]) t;
select app.attach_audit(t) from unnest(array['public.documents']::regclass[]) t;

-- Deferred document FKs
alter table public.rental_quotations drop constraint if exists rental_quotations_document_fk;
alter table public.rental_quotations add constraint rental_quotations_document_fk foreign key (document_id) references public.documents (id) on delete set null;
alter table public.rental_orders drop constraint if exists rental_orders_pick_list_document_fk;
alter table public.rental_orders add constraint rental_orders_pick_list_document_fk foreign key (pick_list_document_id) references public.documents (id) on delete set null;
alter table public.event_proposal_versions drop constraint if exists event_proposal_versions_document_fk;
alter table public.event_proposal_versions add constraint event_proposal_versions_document_fk foreign key (document_id) references public.documents (id) on delete set null;
alter table public.event_project_documents drop constraint if exists event_project_documents_document_fk;
alter table public.event_project_documents add constraint event_project_documents_document_fk foreign key (document_id) references public.documents (id) on delete set null;
alter table public.purchase_orders drop constraint if exists purchase_orders_document_fk;
alter table public.purchase_orders add constraint purchase_orders_document_fk foreign key (document_id) references public.documents (id) on delete set null;
alter table public.invoices drop constraint if exists invoices_document_fk;
alter table public.invoices add constraint invoices_document_fk foreign key (document_id) references public.documents (id) on delete set null;
alter table public.credit_notes drop constraint if exists credit_notes_document_fk;
alter table public.credit_notes add constraint credit_notes_document_fk foreign key (document_id) references public.documents (id) on delete set null;

-- Register a generated document (new version if one exists for the entity+kind).
create or replace function public.register_document(p_kind public.document_kind, p_title text, p_entity_type text, p_entity_id uuid, p_storage_path text, p_size bigint default null, p_checksum text default null, p_number text default null, p_customer_id uuid default null, p_mime text default 'application/pdf', p_metadata jsonb default '{}'::jsonb)
returns public.documents
language plpgsql security definer set search_path = public as $$
declare d public.documents;
begin
  perform app.assert_permission('system.documents.write');
  select * into d from public.documents where kind = p_kind and entity_type = p_entity_type and entity_id = p_entity_id for update;
  if d.id is null then
    insert into public.documents (kind, title, number, entity_type, entity_id, customer_id, storage_path, mime_type, size_bytes, checksum, metadata, generated_by)
    values (p_kind, p_title, p_number, p_entity_type, p_entity_id, p_customer_id, p_storage_path, p_mime, p_size, p_checksum, coalesce(p_metadata, '{}'::jsonb), auth.uid()) returning * into d;
    insert into public.document_versions (document_id, version, storage_path, size_bytes, checksum, generated_by) values (d.id, 1, p_storage_path, p_size, p_checksum, auth.uid());
  else
    update public.documents set current_version = current_version + 1, storage_path = p_storage_path, size_bytes = p_size, checksum = p_checksum, title = p_title, number = coalesce(p_number, number), metadata = coalesce(p_metadata, metadata)
    where id = d.id returning * into d;
    insert into public.document_versions (document_id, version, storage_path, size_bytes, checksum, generated_by) values (d.id, d.current_version, p_storage_path, p_size, p_checksum, auth.uid());
  end if;
  return d;
end $$;

-- ---------------------------------------------------------------------------
-- Notification fan-out
-- ---------------------------------------------------------------------------
create or replace function app.notify_users(p_type public.notification_type, p_recipients uuid[], p_title text, p_body text, p_entity_type text default null, p_entity_id uuid default null, p_url text default null, p_dedupe_key text default null)
returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r uuid; pref record;
begin
  foreach r in array coalesce(p_recipients, '{}') loop
    select * into pref from public.notification_preferences where user_id = r and type = p_type;
    if pref.user_id is not null and not pref.in_app and not pref.email then continue; end if;
    insert into public.notifications (type, recipient_id, title, body, entity_type, entity_id, url, dedupe_key, email_requested)
    values (p_type, r, p_title, p_body, p_entity_type, p_entity_id, p_url, p_dedupe_key, coalesce(pref.email, true))
    on conflict (recipient_id, dedupe_key) where dedupe_key is not null do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Everyone holding a permission (active users).
create or replace function app.users_with_permission(p_code text) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct ur.user_id), '{}')
  from public.user_roles ur
  join public.profiles pr on pr.id = ur.user_id and pr.is_active
  join public.role_permissions rp on rp.role_id = ur.role_id
  join public.permissions p on p.id = rp.permission_id
  where p.code = p_code or p.code = '*' or p.code = split_part(p_code, '.', 1) || '.*'
$$;

create or replace function app.notify_permission(p_type public.notification_type, p_permission text, p_title text, p_body text, p_entity_type text default null, p_entity_id uuid default null, p_url text default null, p_dedupe_key text default null)
returns int
language sql security definer set search_path = public as $$
  select app.notify_users(p_type, app.users_with_permission(p_permission), p_title, p_body, p_entity_type, p_entity_id, p_url, p_dedupe_key)
$$;

-- Business-event triggers
create or replace function app.notify_rental_request() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform app.notify_permission('RENTAL_REQUEST_NEW', 'rental.requests.read', format('New rental %s %s', lower(new.kind::text), new.request_number),
    format('%s — %s to %s', new.contact_name, to_char(new.starts_at at time zone 'Africa/Tunis', 'DD/MM'), to_char(new.ends_at at time zone 'Africa/Tunis', 'DD/MM/YYYY')),
    'rental_request', new.id, '/rental/requests/' || new.id, 'rental_request_new:' || new.id);
  return new;
end $$;
drop trigger if exists trg_notify on public.rental_requests; create trigger trg_notify after insert on public.rental_requests for each row execute function app.notify_rental_request();

create or replace function app.notify_event_brief() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform app.notify_permission('EVENT_INQUIRY_NEW', 'events.briefs.read', format('New event inquiry %s', new.brief_number), format('%s — %s', new.contact_name, new.title),
    'event_brief', new.id, '/events/briefs/' || new.id, 'event_brief_new:' || new.id);
  return new;
end $$;
drop trigger if exists trg_notify on public.event_briefs; create trigger trg_notify after insert on public.event_briefs for each row execute function app.notify_event_brief();

create or replace function app.notify_rental_quotation() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'SENT' and old.status <> 'SENT' then
    perform app.notify_users('QUOTATION_SENT', array_remove(array[new.created_by, (select owner_id from public.customers where id = new.customer_id)], null), format('Quotation %s sent', new.quotation_number), null, 'rental_quotation', new.id, '/rental/quotations/' || new.id, 'quotation_sent:' || new.id);
  elsif new.status = 'ACCEPTED' and old.status <> 'ACCEPTED' then
    perform app.notify_permission('QUOTATION_ACCEPTED', 'rental.orders.write', format('Quotation %s accepted', new.quotation_number), format('Total %s %s', new.total, new.currency), 'rental_quotation', new.id, '/rental/quotations/' || new.id, 'quotation_accepted:' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify on public.rental_quotations; create trigger trg_notify after update of status on public.rental_quotations for each row execute function app.notify_rental_quotation();

create or replace function app.notify_event_proposal() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'SENT' and old.status <> 'SENT' then
    perform app.notify_users('QUOTATION_SENT', array_remove(array[new.created_by], null), format('Proposal %s sent', new.proposal_number), null, 'event_proposal', new.id, '/events/proposals/' || new.id, 'proposal_sent:' || new.id);
  elsif new.status = 'ACCEPTED' and old.status <> 'ACCEPTED' then
    perform app.notify_permission('QUOTATION_ACCEPTED', 'events.projects.write', format('Proposal %s approved', new.proposal_number), null, 'event_proposal', new.id, '/events/proposals/' || new.id, 'proposal_accepted:' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify on public.event_proposals; create trigger trg_notify after update of status on public.event_proposals for each row execute function app.notify_event_proposal();

create or replace function app.notify_order_confirmed() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'CONFIRMED' and old.status <> 'CONFIRMED' then
    perform app.notify_permission('ORDER_CONFIRMED', 'rental.orders.dispatch', format('Rental order %s confirmed', new.order_number),
      format('Prepare for %s', to_char(new.starts_at at time zone 'Africa/Tunis', 'DD/MM/YYYY HH24:MI')), 'rental_order', new.id, '/rental/orders/' || new.id, 'order_confirmed:' || new.id);
  elsif new.status = 'RETURN_PENDING' and old.status <> 'RETURN_PENDING' then
    perform app.notify_permission('EQUIPMENT_RETURN', 'rental.orders.return', format('Return in progress for %s', new.order_number), null, 'rental_order', new.id, '/rental/orders/' || new.id, 'order_return:' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify on public.rental_orders; create trigger trg_notify after update of status on public.rental_orders for each row execute function app.notify_order_confirmed();

create or replace function app.notify_payment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.direction = 'INBOUND' and new.status = 'CONFIRMED' then
    perform app.notify_permission('PAYMENT_RECEIVED', 'finance.payments.read', format('Payment %s received', new.payment_number), format('%s %s via %s', new.amount, new.currency, new.method), 'payment', new.id, '/finance/payments/' || new.id, 'payment:' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists trg_notify on public.payments; create trigger trg_notify after insert on public.payments for each row execute function app.notify_payment();

-- Scheduled notifications (called by the daily job). Dedupe keys keep them idempotent.
create or replace function public.run_scheduled_notifications() returns jsonb
language plpgsql security definer set search_path = public as $$
declare n_del int := 0; n_ev int := 0; n_task int := 0; n_bal int := 0; n_mnt int := 0; r record;
begin
  perform app.assert_permission('system.notifications.write');
  for r in select d.*, coalesce(o.order_number, p.project_number) as ref from public.deliveries d left join public.rental_orders o on o.id = d.rental_order_id left join public.event_projects p on p.id = d.event_project_id
           where d.status = 'PLANNED' and lower(d.scheduled_window) between now() and now() + interval '48 hours' loop
    n_del := n_del + app.notify_permission('DELIVERY_UPCOMING', 'logistics.deliveries.read', format('Delivery %s due %s', r.delivery_number, to_char(lower(r.scheduled_window) at time zone 'Africa/Tunis', 'DD/MM HH24:MI')), r.ref, 'delivery', r.id, '/operations/logistics/' || r.id, 'delivery_upcoming:' || r.id);
  end loop;
  for r in select * from public.event_projects where status in ('APPROVED','PRE_PRODUCTION','PRODUCTION') and starts_at between now() and now() + interval '7 days' loop
    n_ev := n_ev + app.notify_users('EVENT_UPCOMING', array_remove(array[r.project_manager_id, r.sales_owner_id], null) || app.users_with_permission('events.execution.write'),
      format('%s starts %s', r.title, to_char(r.starts_at at time zone 'Africa/Tunis', 'DD/MM HH24:MI')), r.venue_name, 'event_project', r.id, '/events/projects/' || r.id, 'event_upcoming:' || r.id || ':' || to_char(r.starts_at, 'YYYYMMDD'));
  end loop;
  for r in select t.*, p.title as project_title from public.event_tasks t join public.event_projects p on p.id = t.project_id where t.status in ('TODO','IN_PROGRESS','BLOCKED') and t.assignee_id is not null and t.due_at between now() - interval '1 day' and now() + interval '48 hours' loop
    n_task := n_task + app.notify_users('TASK_DEADLINE', array[r.assignee_id], format('Task due: %s', r.title), r.project_title, 'event_task', r.id, '/events/projects/' || r.project_id || '?task=' || r.id, 'task_deadline:' || r.id);
  end loop;
  for r in select i.*, c.display_name from public.invoices i join public.customers c on c.id = i.customer_id where i.status in ('ISSUED','PARTIALLY_PAID') and i.due_date < current_date loop
    n_bal := n_bal + app.notify_permission('OUTSTANDING_BALANCE', 'finance.invoices.read', format('Invoice %s overdue', r.invoice_number), format('%s — %s %s outstanding since %s', r.display_name, r.balance_due, r.currency, to_char(r.due_date, 'DD/MM/YYYY')), 'invoice', r.id, '/finance/invoices/' || r.id, 'overdue:' || r.id || ':' || to_char(current_date, 'IYYY-IW'));
  end loop;
  for r in select a.*, e.name as equipment_name from public.inventory_assets a join public.equipment e on e.id = a.equipment_id where a.status not in ('RETIRED','LOST') and a.next_maintenance_at is not null and a.next_maintenance_at <= current_date + 7 loop
    n_mnt := n_mnt + app.notify_permission('MAINTENANCE_ALERT', 'inventory.maintenance.write', format('Maintenance due: %s (%s)', r.equipment_name, r.asset_tag), to_char(r.next_maintenance_at, 'DD/MM/YYYY'), 'inventory_asset', r.id, '/operations/maintenance?asset=' || r.id, 'maintenance_due:' || r.id || ':' || to_char(r.next_maintenance_at, 'YYYYMMDD'));
  end loop;
  return jsonb_build_object('deliveries', n_del, 'events', n_ev, 'tasks', n_task, 'overdueInvoices', n_bal, 'maintenance', n_mnt);
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
select app.apply_rls('public.document_templates', 'system.documents.read', 'system.settings.write');
select app.apply_rls('public.documents', 'system.documents.read', 'system.documents.write');
select app.apply_rls('public.document_versions', 'system.documents.read', 'system.documents.write');
select app.apply_rls('public.email_logs', 'system.notifications.write', 'system.notifications.write');
revoke all on public.notifications, public.notification_preferences from anon;
alter table public.notifications enable row level security; alter table public.notifications force row level security;
create policy notifications_own on public.notifications for select to authenticated using (recipient_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
alter table public.notification_preferences enable row level security; alter table public.notification_preferences force row level security;
create policy prefs_own on public.notification_preferences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

insert into public.document_templates (code, kind, name, description) values
  ('rental_quotation', 'QUOTATION', 'Rental quotation', 'Branded rental quotation PDF'),
  ('event_proposal', 'PROPOSAL', 'Event proposal', 'Branded commercial proposal with sections'),
  ('invoice', 'INVOICE', 'Invoice', 'Customer invoice'),
  ('credit_note', 'CREDIT_NOTE', 'Credit note', 'Credit note (avoir)'),
  ('pick_list', 'PICK_LIST', 'Pick list', 'Warehouse pick list'),
  ('delivery_note', 'DELIVERY_NOTE', 'Delivery note', 'Bon de livraison'),
  ('purchase_order', 'PURCHASE_ORDER', 'Purchase order', 'Bon de commande fournisseur')
on conflict (code) do nothing;

do $$
declare f text;
begin
  foreach f in array array['public.register_document(public.document_kind,text,text,uuid,text,bigint,text,text,uuid,text,jsonb)', 'public.run_scheduled_notifications()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
