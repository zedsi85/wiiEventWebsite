-- ============================================================================
-- 0001 FOUNDATION
-- Extensions, private `app` schema, generic helpers (updated_at, audit trigger,
-- custom error codes), system tables (settings, numbering, idempotency, rate
-- limits, audit_logs).
-- Custom SQLSTATEs used by business functions:
--   WE001 insufficient stock · WE002 asset unavailable · WE003 invalid transition
--   WE004 document immutable · WE005 staff double booked · WE006 forbidden · WE007 not found
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists citext with schema extensions;

create schema if not exists app;
grant usage on schema app to authenticated, service_role;
-- anon gets no access to app.* helpers except where explicitly granted.

comment on schema app is 'Private helpers and internal functions. Not exposed through PostgREST.';

-- ---------------------------------------------------------------------------
-- Generic column helpers
-- ---------------------------------------------------------------------------
create or replace function app.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Current actor (profile id == auth user id). Null for anon/service contexts.
create or replace function app.current_actor() returns uuid
language sql stable as $$ select auth.uid() $$;

create or replace function app.set_actor_columns() returns trigger
language plpgsql as $$
declare j jsonb := to_jsonb(new); patch jsonb := '{}'::jsonb;
begin
  -- Works for any table: only touches created_by / updated_by when the column exists.
  if tg_op = 'INSERT' then
    if (j ? 'created_by') and (j ->> 'created_by') is null then patch := patch || jsonb_build_object('created_by', auth.uid()); end if;
    if j ? 'updated_by' then patch := patch || jsonb_build_object('updated_by', auth.uid()); end if;
  elsif tg_op = 'UPDATE' then
    if j ? 'created_by' then patch := patch || jsonb_build_object('created_by', (to_jsonb(old) ->> 'created_by')); end if;
    if j ? 'updated_by' then patch := patch || jsonb_build_object('updated_by', coalesce(auth.uid()::text, j ->> 'updated_by')); end if;
  end if;
  if patch <> '{}'::jsonb then new := jsonb_populate_record(new, patch); end if;
  return new;
end $$;

-- Attach standard triggers to a table (updated_at + actor columns when present).
create or replace function app.attach_standard_triggers(p_table regclass) returns void
language plpgsql as $$
declare
  has_updated boolean;
  has_actor boolean;
  tname text := p_table::text;
begin
  select exists (select 1 from pg_attribute where attrelid = p_table and attname = 'updated_at' and not attisdropped) into has_updated;
  select exists (select 1 from pg_attribute where attrelid = p_table and attname = 'created_by' and not attisdropped) into has_actor;
  if has_updated then
    execute format('drop trigger if exists trg_set_updated_at on %s', tname);
    execute format('create trigger trg_set_updated_at before update on %s for each row execute function app.set_updated_at()', tname);
  end if;
  if has_actor then
    execute format('drop trigger if exists trg_set_actor on %s', tname);
    execute format('create trigger trg_set_actor before insert or update on %s for each row execute function app.set_actor_columns()', tname);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Audit log (row-level change capture)
-- ---------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_role text,
  table_name text not null,
  row_id text not null,
  operation text not null check (operation in ('INSERT','UPDATE','DELETE')),
  old_data jsonb,
  new_data jsonb,
  changed_columns text[],
  request_id text
);
create index if not exists audit_logs_table_row_idx on public.audit_logs (table_name, row_id, occurred_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, occurred_at desc);
create index if not exists audit_logs_occurred_idx on public.audit_logs (occurred_at desc);

create or replace function app.audit_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb; v_new jsonb; v_changed text[]; v_row_id text; v_key jsonb;
begin
  if tg_op = 'DELETE' then v_old = to_jsonb(old);
  elsif tg_op = 'INSERT' then v_new = to_jsonb(new);
  else
    v_old = to_jsonb(old); v_new = to_jsonb(new);
    select array_agg(key) into v_changed
    from jsonb_each(v_new) n
    where n.value is distinct from (v_old -> n.key) and n.key not in ('updated_at','updated_by');
    if v_changed is null then return new; end if;
  end if;
  v_key := coalesce(v_new, v_old);
  -- Row identifier = primary key column(s), joined with ':' for composite keys.
  select string_agg(coalesce(v_key ->> a.attname, ''), ':' order by k.ord) into v_row_id
  from pg_index i
  join unnest(i.indkey) with ordinality k(attnum, ord) on true
  join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
  where i.indrelid = tg_relid and i.indisprimary;
  v_row_id := coalesce(v_row_id, md5(v_key::text));
  insert into public.audit_logs (actor_id, actor_role, table_name, row_id, operation, old_data, new_data, changed_columns, request_id)
  values (auth.uid(), auth.role(), tg_table_name, v_row_id, tg_op, v_old, v_new, v_changed,
          nullif(current_setting('app.request_id', true), ''));
  return coalesce(new, old);
end $$;

create or replace function app.attach_audit(p_table regclass) returns void
language plpgsql as $$
begin
  execute format('drop trigger if exists trg_audit on %s', p_table::text);
  execute format('create trigger trg_audit after insert or update or delete on %s for each row execute function app.audit_row_change()', p_table::text);
end $$;

-- ---------------------------------------------------------------------------
-- Error helpers
-- ---------------------------------------------------------------------------
create or replace function app.raise_error(p_code text, p_message text, p_hint text default null) returns void
language plpgsql as $$
begin
  raise exception using errcode = p_code, message = p_message, hint = coalesce(p_hint, '');
end $$;

create or replace function app.not_found(p_entity text, p_id uuid) returns void
language plpgsql as $$
begin
  raise exception using errcode = 'WE007', message = format('%s %s not found', p_entity, p_id);
end $$;

-- ---------------------------------------------------------------------------
-- System tables
-- ---------------------------------------------------------------------------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  description text,
  is_public boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
comment on table public.settings is 'Key/value configuration: company identity, defaults, numbering prefixes, policies.';

create table if not exists public.numbering_sequences (
  kind text not null,
  year int not null,
  prefix text not null,
  next_value int not null default 1,
  padding int not null default 5,
  primary key (kind, year)
);
comment on table public.numbering_sequences is 'Gap-free per-kind, per-year document numbering (invoices, quotations, orders, …).';

-- Allocates the next number for a document kind. Row lock guarantees uniqueness.
create or replace function app.next_document_number(p_kind text, p_prefix text default null, p_year int default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_year int := coalesce(p_year, extract(year from (now() at time zone 'Africa/Tunis'))::int);
  v_prefix text;
  v_next int;
  v_pad int;
begin
  v_prefix := coalesce(p_prefix, (select value ->> 'prefix' from public.settings where key = 'numbering.' || lower(p_kind)), upper(left(p_kind, 3)));
  insert into public.numbering_sequences (kind, year, prefix) values (p_kind, v_year, v_prefix)
  on conflict (kind, year) do nothing;
  select next_value, padding, prefix into v_next, v_pad, v_prefix
  from public.numbering_sequences where kind = p_kind and year = v_year for update;
  update public.numbering_sequences set next_value = next_value + 1 where kind = p_kind and year = v_year;
  return format('%s-%s-%s', v_prefix, v_year, lpad(v_next::text, v_pad, '0'));
end $$;

create table if not exists public.idempotency_keys (
  key text not null,
  scope text not null,
  request_hash text not null,
  response_status int,
  response_body jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  primary key (scope, key)
);
create index if not exists idempotency_keys_expires_idx on public.idempotency_keys (expires_at);

create table if not exists public.rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, window_start)
);

-- Fixed-window rate limiter. Returns remaining allowance (negative when exceeded).
create or replace function app.rate_limit_hit(p_bucket text, p_limit int, p_window_seconds int) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into public.rate_limits (bucket, window_start, hits) values (p_bucket, v_window, 1)
  on conflict (bucket, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  -- opportunistic cleanup
  if random() < 0.01 then delete from public.rate_limits where window_start < now() - interval '1 day'; end if;
  return p_limit - v_hits;
end $$;

-- ---------------------------------------------------------------------------
-- Common enums shared across domains
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.business_division as enum ('RENTAL','EVENT_PRODUCTION');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Privileges: default deny. RLS forced on every business table (set per table).
-- The public schema is reachable by anon/authenticated only through policies.
-- ---------------------------------------------------------------------------
revoke all on public.audit_logs from anon, authenticated;
revoke all on public.settings from anon;
revoke all on public.numbering_sequences from anon, authenticated;
revoke all on public.idempotency_keys from anon, authenticated;
revoke all on public.rate_limits from anon, authenticated;

alter table public.audit_logs enable row level security;
alter table public.audit_logs force row level security;
alter table public.settings enable row level security;
alter table public.settings force row level security;
alter table public.numbering_sequences enable row level security;
alter table public.numbering_sequences force row level security;
alter table public.idempotency_keys enable row level security;
alter table public.idempotency_keys force row level security;
alter table public.rate_limits enable row level security;
alter table public.rate_limits force row level security;

-- Only service_role (bypassrls) can touch the internal tables; policies for
-- settings/audit_logs are added in 0002 once permissions exist.

-- PostgREST-callable wrapper for the rate limiter (service role only; the app schema is not exposed).
create or replace function public.rate_limit_hit(p_bucket text, p_limit int, p_window_seconds int) returns int
language sql security definer set search_path = public as $$ select app.rate_limit_hit(p_bucket, p_limit, p_window_seconds) $$;
revoke execute on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;
