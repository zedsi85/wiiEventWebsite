-- ============================================================================
-- 0010 WORKFORCE
-- employees, freelancers, skills, staff_skills, staff_rates, staff_availability,
-- staff_assignments (no overlaps), staff_timesheets.
-- Employees and freelancers share the uuid id space; polymorphic links use
-- (staff_type, staff_id) and are validated by trigger.
-- ============================================================================

do $$ begin create type public.staff_type as enum ('EMPLOYEE','FREELANCER'); exception when duplicate_object then null; end $$;
do $$ begin create type public.assignment_status as enum ('PLANNED','CONFIRMED','COMPLETED','CANCELLED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.timesheet_status as enum ('DRAFT','SUBMITTED','APPROVED','REJECTED'); exception when duplicate_object then null; end $$;
do $$ begin create type public.availability_kind as enum ('AVAILABLE','UNAVAILABLE','LEAVE','SICK','TRAINING'); exception when duplicate_object then null; end $$;
do $$ begin create type public.rate_kind as enum ('HOURLY','DAILY','EVENT'); exception when duplicate_object then null; end $$;

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_number text not null unique,
  profile_id uuid unique references public.profiles (id) on delete set null,
  first_name text not null,
  last_name text not null,
  email extensions.citext,
  phone text,
  job_title text,
  department text,
  employment_type text not null default 'FULL_TIME' check (employment_type in ('FULL_TIME','PART_TIME','INTERN','SEASONAL')),
  hire_date date,
  end_date date,
  hourly_cost numeric(14,3) check (hourly_cost is null or hourly_cost >= 0),
  daily_cost numeric(14,3) check (daily_cost is null or daily_cost >= 0),
  emergency_contact jsonb,
  is_active boolean not null default true,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists employees_name_idx on public.employees (last_name, first_name);

create table if not exists public.freelancers (
  id uuid primary key default gen_random_uuid(),
  freelancer_number text not null unique,
  profile_id uuid unique references public.profiles (id) on delete set null,
  first_name text not null,
  last_name text not null,
  email extensions.citext,
  phone text,
  specialty text,
  company_name text,
  tax_id text,
  daily_rate numeric(14,3) check (daily_rate is null or daily_rate >= 0),
  hourly_rate numeric(14,3) check (hourly_rate is null or hourly_rate >= 0),
  currency text not null default 'TND',
  rating numeric(3,2) check (rating is null or rating between 0 and 5),
  city text,
  is_active boolean not null default true,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists freelancers_name_idx on public.freelancers (last_name, first_name);
create index if not exists freelancers_specialty_idx on public.freelancers (specialty) where is_active;

create table if not exists public.skills (
  code text primary key check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  category text,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_skills (
  staff_type public.staff_type not null,
  staff_id uuid not null,
  skill_code text not null references public.skills (code) on delete cascade,
  level int not null default 3 check (level between 1 and 5),
  certified boolean not null default false,
  notes text,
  primary key (staff_id, skill_code)
);

create table if not exists public.staff_rates (
  id uuid primary key default gen_random_uuid(),
  staff_type public.staff_type not null,
  staff_id uuid not null,
  rate_kind public.rate_kind not null default 'DAILY',
  amount numeric(14,3) not null check (amount >= 0),
  currency text not null default 'TND',
  role_title text,
  valid_from date not null default current_date,
  valid_to date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_rates_staff_idx on public.staff_rates (staff_id, rate_kind) where is_active;

create table if not exists public.staff_availability (
  id uuid primary key default gen_random_uuid(),
  staff_type public.staff_type not null,
  staff_id uuid not null,
  kind public.availability_kind not null default 'UNAVAILABLE',
  period tstzrange not null check (lower(period) < upper(period)),
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_availability_gist on public.staff_availability using gist (staff_id, period);

create table if not exists public.staff_assignments (
  id uuid primary key default gen_random_uuid(),
  staff_type public.staff_type not null,
  staff_id uuid not null,
  event_project_id uuid references public.event_projects (id) on delete cascade,
  rental_order_id uuid references public.rental_orders (id) on delete cascade,
  staff_requirement_id uuid references public.event_staff_requirements (id) on delete set null,
  role_title text not null,
  period tstzrange not null check (lower(period) < upper(period)),
  status public.assignment_status not null default 'PLANNED',
  rate_kind public.rate_kind,
  rate_amount numeric(14,3) check (rate_amount is null or rate_amount >= 0),
  planned_cost numeric(14,3) not null default 0,
  actual_cost numeric(14,3) not null default 0,
  notes text,
  confirmed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (event_project_id is not null or rental_order_id is not null),
  -- A person cannot be in two places at once.
  constraint staff_assignments_no_overlap exclude using gist (staff_id with =, period with &&) where (status in ('PLANNED','CONFIRMED'))
);
create index if not exists staff_assignments_project_idx on public.staff_assignments (event_project_id);
create index if not exists staff_assignments_order_idx on public.staff_assignments (rental_order_id);
create index if not exists staff_assignments_staff_idx on public.staff_assignments (staff_id, status);

create table if not exists public.staff_timesheets (
  id uuid primary key default gen_random_uuid(),
  staff_type public.staff_type not null,
  staff_id uuid not null,
  assignment_id uuid references public.staff_assignments (id) on delete set null,
  event_project_id uuid references public.event_projects (id) on delete set null,
  rental_order_id uuid references public.rental_orders (id) on delete set null,
  work_date date not null,
  hours numeric(5,2) not null check (hours > 0 and hours <= 24),
  rate_amount numeric(14,3) not null default 0,
  cost numeric(14,3) not null default 0,
  status public.timesheet_status not null default 'DRAFT',
  description text,
  submitted_at timestamptz,
  approved_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  rejection_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists staff_timesheets_project_idx on public.staff_timesheets (event_project_id, status);
create index if not exists staff_timesheets_staff_idx on public.staff_timesheets (staff_id, work_date desc);

select app.attach_standard_triggers(t) from unnest(array[
  'public.employees','public.freelancers','public.staff_rates','public.staff_availability','public.staff_assignments','public.staff_timesheets']::regclass[]) t;
select app.attach_audit(t) from unnest(array['public.employees','public.freelancers','public.staff_rates','public.staff_assignments','public.staff_timesheets']::regclass[]) t;

create or replace function app.number_employee() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.employee_number is null or new.employee_number = '' then new.employee_number := app.next_document_number('employee', 'EMP'); end if; return new; end $$;
create or replace function app.number_freelancer() returns trigger language plpgsql security definer set search_path = public as $$
begin if new.freelancer_number is null or new.freelancer_number = '' then new.freelancer_number := app.next_document_number('freelancer', 'FRL'); end if; return new; end $$;
drop trigger if exists trg_number on public.employees; create trigger trg_number before insert on public.employees for each row execute function app.number_employee();
drop trigger if exists trg_number on public.freelancers; create trigger trg_number before insert on public.freelancers for each row execute function app.number_freelancer();

-- Polymorphic reference validation
create or replace function app.assert_staff_exists() returns trigger
language plpgsql as $$
begin
  if new.staff_type = 'EMPLOYEE' then
    if not exists (select 1 from public.employees where id = new.staff_id) then raise exception using errcode = 'WE007', message = format('Employee %s not found', new.staff_id); end if;
  else
    if not exists (select 1 from public.freelancers where id = new.staff_id) then raise exception using errcode = 'WE007', message = format('Freelancer %s not found', new.staff_id); end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_staff_exists on public.staff_skills; create trigger trg_staff_exists before insert or update on public.staff_skills for each row execute function app.assert_staff_exists();
drop trigger if exists trg_staff_exists on public.staff_rates; create trigger trg_staff_exists before insert or update on public.staff_rates for each row execute function app.assert_staff_exists();
drop trigger if exists trg_staff_exists on public.staff_availability; create trigger trg_staff_exists before insert or update on public.staff_availability for each row execute function app.assert_staff_exists();
drop trigger if exists trg_staff_exists on public.staff_assignments; create trigger trg_staff_exists before insert or update on public.staff_assignments for each row execute function app.assert_staff_exists();
drop trigger if exists trg_staff_exists on public.staff_timesheets; create trigger trg_staff_exists before insert or update on public.staff_timesheets for each row execute function app.assert_staff_exists();

-- Rate resolution: explicit staff_rates → freelancer/employee default.
create or replace function app.staff_rate(p_staff_type public.staff_type, p_staff_id uuid, p_kind public.rate_kind, p_on date default current_date) returns numeric
language sql stable as $$
  select coalesce(
    (select amount from public.staff_rates where staff_id = p_staff_id and rate_kind = p_kind and is_active and valid_from <= p_on and (valid_to is null or valid_to >= p_on) order by valid_from desc limit 1),
    case p_staff_type
      when 'EMPLOYEE' then (select case p_kind when 'HOURLY' then hourly_cost when 'DAILY' then daily_cost else daily_cost end from public.employees where id = p_staff_id)
      else (select case p_kind when 'HOURLY' then hourly_rate when 'DAILY' then daily_rate else daily_rate end from public.freelancers where id = p_staff_id)
    end,
    0)
$$;

-- Planned cost + availability check on assignment
create or replace function app.prepare_assignment() returns trigger
language plpgsql as $$
declare days numeric; hrs numeric;
begin
  if new.rate_kind is null then new.rate_kind := 'DAILY'; end if;
  if new.rate_amount is null then new.rate_amount := app.staff_rate(new.staff_type, new.staff_id, new.rate_kind, (lower(new.period) at time zone 'Africa/Tunis')::date); end if;
  days := greatest(1, ceil(extract(epoch from (upper(new.period) - lower(new.period))) / 86400));
  hrs := extract(epoch from (upper(new.period) - lower(new.period))) / 3600;
  new.planned_cost := case new.rate_kind when 'HOURLY' then round(new.rate_amount * hrs, 3) when 'DAILY' then round(new.rate_amount * days, 3) else new.rate_amount end;
  if new.status in ('PLANNED','CONFIRMED') and exists (
    select 1 from public.staff_availability a where a.staff_id = new.staff_id and a.kind <> 'AVAILABLE' and a.period && new.period) then
    raise exception using errcode = 'WE005', message = 'Staff member is marked unavailable during this period';
  end if;
  if new.status = 'CONFIRMED' then new.confirmed_at := coalesce(new.confirmed_at, now()); end if;
  return new;
end $$;
drop trigger if exists trg_prepare on public.staff_assignments;
create trigger trg_prepare before insert or update on public.staff_assignments for each row execute function app.prepare_assignment();

-- Timesheet cost + status handling
create or replace function app.prepare_timesheet() returns trigger
language plpgsql as $$
begin
  if new.rate_amount = 0 then
    new.rate_amount := coalesce((select rate_amount from public.staff_assignments where id = new.assignment_id and rate_kind = 'HOURLY'),
                                app.staff_rate(new.staff_type, new.staff_id, 'HOURLY', new.work_date));
  end if;
  new.cost := round(new.rate_amount * new.hours, 3);
  if tg_op = 'UPDATE' then
    if old.status = 'APPROVED' and new.status = 'APPROVED' and (new.hours <> old.hours or new.rate_amount <> old.rate_amount) then
      raise exception using errcode = 'WE004', message = 'Approved timesheets cannot be edited';
    end if;
    if new.status = 'SUBMITTED' and old.status <> 'SUBMITTED' then new.submitted_at := now(); end if;
    if new.status = 'APPROVED' and old.status <> 'APPROVED' then new.approved_at := now(); new.approved_by := auth.uid(); end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_prepare on public.staff_timesheets;
create trigger trg_prepare before insert or update on public.staff_timesheets for each row execute function app.prepare_timesheet();

-- Roll approved timesheet cost into the assignment actual cost.
create or replace function app.rollup_timesheet_cost() returns trigger
language plpgsql security definer set search_path = public as $$
declare aid uuid := coalesce(new.assignment_id, old.assignment_id);
begin
  if aid is not null then
    update public.staff_assignments set actual_cost = coalesce((select sum(cost) from public.staff_timesheets where assignment_id = aid and status = 'APPROVED'), 0) where id = aid;
  end if;
  return null;
end $$;
drop trigger if exists trg_rollup on public.staff_timesheets;
create trigger trg_rollup after insert or update or delete on public.staff_timesheets for each row execute function app.rollup_timesheet_cost();

-- Assign staff with overlap protection (WE005).
create or replace function public.assign_staff(
  p_staff_type public.staff_type, p_staff_id uuid, p_period tstzrange, p_role_title text,
  p_event_project_id uuid default null, p_rental_order_id uuid default null, p_staff_requirement_id uuid default null,
  p_rate_kind public.rate_kind default 'DAILY', p_rate_amount numeric default null, p_status public.assignment_status default 'PLANNED', p_notes text default null
) returns public.staff_assignments
language plpgsql security definer set search_path = public as $$
declare a public.staff_assignments; n int;
begin
  perform app.assert_permission('workforce.assignments.write');
  begin
    insert into public.staff_assignments (staff_type, staff_id, event_project_id, rental_order_id, staff_requirement_id, role_title, period, status, rate_kind, rate_amount, notes, created_by)
    values (p_staff_type, p_staff_id, p_event_project_id, p_rental_order_id, p_staff_requirement_id, p_role_title, tstzrange(lower(p_period), upper(p_period), '[)'), p_status, p_rate_kind, p_rate_amount, p_notes, auth.uid())
    returning * into a;
  exception when exclusion_violation then
    raise exception using errcode = 'WE005', message = 'Staff member already has an overlapping assignment';
  end;
  if p_staff_requirement_id is not null then
    select count(*) into n from public.staff_assignments where staff_requirement_id = p_staff_requirement_id and status in ('PLANNED','CONFIRMED');
    update public.event_staff_requirements set status = (case when n >= headcount then 'FULFILLED' else 'RESERVED' end)::public.requirement_status where id = p_staff_requirement_id;
  end if;
  return a;
end $$;

create or replace function public.approve_timesheets(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform app.assert_permission('workforce.timesheets.approve');
  update public.staff_timesheets set status = 'APPROVED', updated_by = auth.uid() where id = any (p_ids) and status = 'SUBMITTED';
  get diagnostics n = row_count;
  return n;
end $$;

-- Directory view for pickers
create or replace view public.staff_directory with (security_invoker = true) as
select e.id, 'EMPLOYEE'::public.staff_type as staff_type, e.employee_number as number, e.first_name, e.last_name, e.first_name || ' ' || e.last_name as display_name,
       e.email, e.phone, e.job_title as title, e.is_active, e.profile_id, e.daily_cost as daily_rate, e.hourly_cost as hourly_rate
from public.employees e
union all
select f.id, 'FREELANCER', f.freelancer_number, f.first_name, f.last_name, f.first_name || ' ' || f.last_name, f.email, f.phone, f.specialty, f.is_active, f.profile_id, f.daily_rate, f.hourly_rate
from public.freelancers f;

select app.apply_rls('public.employees', 'workforce.staff.read', 'workforce.staff.write');
select app.apply_rls('public.freelancers', 'workforce.staff.read', 'workforce.staff.write');
select app.apply_rls('public.skills', 'workforce.staff.read', 'workforce.staff.write');
select app.apply_rls('public.staff_skills', 'workforce.staff.read', 'workforce.staff.write');
select app.apply_rls('public.staff_rates', 'workforce.staff.read', 'workforce.staff.write');
select app.apply_rls('public.staff_availability', 'workforce.staff.read', 'workforce.staff.write');
select app.apply_rls('public.staff_assignments', 'workforce.assignments.read', 'workforce.assignments.write');
select app.apply_rls('public.staff_timesheets', 'workforce.timesheets.read', 'workforce.timesheets.write');
-- People see their own records and timesheets.
create policy employees_self on public.employees for select to authenticated using (profile_id = auth.uid());
create policy freelancers_self on public.freelancers for select to authenticated using (profile_id = auth.uid());
create policy assignments_self on public.staff_assignments for select to authenticated
  using (staff_id in (select id from public.employees where profile_id = auth.uid() union select id from public.freelancers where profile_id = auth.uid()));
create policy timesheets_self on public.staff_timesheets for all to authenticated
  using (staff_id in (select id from public.employees where profile_id = auth.uid() union select id from public.freelancers where profile_id = auth.uid()))
  with check (staff_id in (select id from public.employees where profile_id = auth.uid() union select id from public.freelancers where profile_id = auth.uid()) and status in ('DRAFT','SUBMITTED'));
create policy timesheets_approve on public.staff_timesheets for update to authenticated
  using (app.has_permission('workforce.timesheets.approve')) with check (app.has_permission('workforce.timesheets.approve'));

insert into public.skills (code, name, category) values
  ('sound_engineer', 'Sound engineer', 'TECHNICAL'), ('lighting_technician', 'Lighting technician', 'TECHNICAL'), ('led_technician', 'LED / video technician', 'TECHNICAL'),
  ('stage_hand', 'Stage hand', 'PRODUCTION'), ('rigger', 'Rigger', 'PRODUCTION'), ('electrician', 'Electrician', 'TECHNICAL'), ('driver', 'Driver', 'LOGISTICS'),
  ('event_manager', 'Event manager', 'MANAGEMENT'), ('stage_manager', 'Stage manager', 'MANAGEMENT'), ('decorator', 'Decorator', 'CREATIVE'), ('host', 'Host / hostess', 'SERVICE')
on conflict (code) do nothing;

do $$
declare f text;
begin
  foreach f in array array[
    'public.assign_staff(public.staff_type,uuid,tstzrange,text,uuid,uuid,uuid,public.rate_kind,numeric,public.assignment_status,text)', 'public.approve_timesheets(uuid[])'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
