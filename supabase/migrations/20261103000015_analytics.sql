-- ============================================================================
-- 0015 ANALYTICS
-- Dashboard KPIs, equipment utilization, cash flow, receivables aging.
-- Everything is computed from the ledger tables; nothing is cached.
-- ============================================================================

create or replace function public.equipment_utilization(p_from date, p_to date, p_warehouse_id uuid default null)
returns table (equipment_id uuid, sku text, name text, category_id uuid, quantity_total int, owned_unit_days numeric, committed_unit_days numeric, utilization_percent numeric)
language sql stable security invoker set search_path = public as $$
  with range as (
    select tstzrange((p_from::timestamp) at time zone 'Africa/Tunis', ((p_to + 1)::timestamp) at time zone 'Africa/Tunis', '[)') as r, (p_to - p_from + 1)::numeric as days
  ),
  owned as (
    select b.equipment_id, sum(b.quantity_total)::int as qty
    from public.inventory_balances b where p_warehouse_id is null or b.warehouse_id = p_warehouse_id group by b.equipment_id
  ),
  committed as (
    select r.equipment_id,
           sum(r.quantity * extract(epoch from (least(upper(r.period), upper(range.r)) - greatest(lower(r.period), lower(range.r)))) / 86400) as unit_days
    from public.inventory_reservations r, range
    where r.status in ('CONFIRMED','FULFILLED') and r.source_type in ('RENTAL_ORDER','EVENT_PROJECT') and r.period && range.r
      and (p_warehouse_id is null or r.warehouse_id = p_warehouse_id)
    group by r.equipment_id
  )
  select e.id, e.sku, e.name, e.category_id, coalesce(o.qty, 0),
         round(coalesce(o.qty, 0) * range.days, 2),
         round(coalesce(c.unit_days, 0), 2),
         case when coalesce(o.qty, 0) = 0 then 0 else round(least(100, coalesce(c.unit_days, 0) / (o.qty * range.days) * 100), 2) end
  from public.equipment e
  cross join range
  left join owned o on o.equipment_id = e.id
  left join committed c on c.equipment_id = e.id
  where e.is_active
  order by 8 desc, e.name
$$;

create or replace function public.cash_flow(p_from date, p_to date, p_granularity text default 'month')
returns table (period date, inflows numeric, outflows numeric, net numeric)
language sql stable security invoker set search_path = public as $$
  select date_trunc(p_granularity, t.occurred_at at time zone 'Africa/Tunis')::date as period,
         round(coalesce(sum(t.amount) filter (where t.amount > 0), 0), 3),
         round(coalesce(-sum(t.amount) filter (where t.amount < 0), 0), 3),
         round(coalesce(sum(t.amount), 0), 3)
  from public.financial_transactions t
  where (t.occurred_at at time zone 'Africa/Tunis')::date between p_from and p_to
  group by 1 order by 1
$$;

create or replace function public.receivables_aging()
returns table (bucket text, invoice_count bigint, amount numeric)
language sql stable security invoker set search_path = public as $$
  select b.bucket, count(i.id), round(coalesce(sum(i.balance_due), 0), 3)
  from (values ('not_due', 0), ('1_30', 1), ('31_60', 2), ('61_90', 3), ('90_plus', 4)) b(bucket, ord)
  left join public.invoices i on i.status in ('ISSUED','PARTIALLY_PAID') and
    case
      when i.due_date >= current_date then 'not_due'
      when current_date - i.due_date <= 30 then '1_30'
      when current_date - i.due_date <= 60 then '31_60'
      when current_date - i.due_date <= 90 then '61_90'
      else '90_plus' end = b.bucket
  group by b.bucket, b.ord order by b.ord
$$;

create or replace function public.dashboard_kpis(p_from date, p_to date, p_division public.business_division default null)
returns jsonb
language sql stable security invoker set search_path = public as $$
  with inv as (
    select * from public.invoices i
    where i.status in ('ISSUED','PARTIALLY_PAID','PAID') and i.issue_date between p_from and p_to and (p_division is null or i.division = p_division)
  ),
  pay as (
    select pm.* from public.payments pm
    where pm.direction = 'INBOUND' and pm.status = 'CONFIRMED' and pm.rental_deposit_id is null
      and (pm.received_at at time zone 'Africa/Tunis')::date between p_from and p_to
      and (p_division is null or (p_division = 'RENTAL' and pm.rental_order_id is not null) or (p_division = 'EVENT_PRODUCTION' and pm.event_project_id is not null)
           or (pm.rental_order_id is null and pm.event_project_id is null and p_division is null))
  ),
  costs as (
    select 'EXPENSE'::text as kind, e.amount, case when e.rental_order_id is not null then 'RENTAL'::public.business_division when e.event_project_id is not null then 'EVENT_PRODUCTION'::public.business_division end as division
    from public.expenses e where e.status in ('APPROVED','PAID') and e.expense_date between p_from and p_to
    union all
    select 'SUPPLIER_BILL', b.net_total, case when b.rental_order_id is not null then 'RENTAL'::public.business_division when b.event_project_id is not null then 'EVENT_PRODUCTION'::public.business_division end
    from public.supplier_bills b where b.status in ('APPROVED','PARTIALLY_PAID','PAID') and b.bill_date between p_from and p_to
    union all
    select 'TIMESHEET', t.cost, case when t.rental_order_id is not null then 'RENTAL'::public.business_division when t.event_project_id is not null then 'EVENT_PRODUCTION'::public.business_division end
    from public.staff_timesheets t where t.status = 'APPROVED' and t.work_date between p_from and p_to
  ),
  cost_f as (select * from costs where p_division is null or division = p_division),
  util as (select coalesce(avg(utilization_percent), 0) as pct from public.equipment_utilization(p_from, p_to) where quantity_total > 0),
  rev as (select coalesce(sum(net_total), 0) as total, coalesce(sum(net_total) filter (where division = 'RENTAL'), 0) as rental, coalesce(sum(net_total) filter (where division = 'EVENT_PRODUCTION'), 0) as events from inv),
  cost_t as (select coalesce(sum(amount), 0) as total from cost_f)
  select jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to, 'division', p_division),
    'invoicedRevenue', rev.total, 'rentalRevenue', rev.rental, 'eventRevenue', rev.events,
    'cashCollected', (select coalesce(sum(amount), 0) from pay),
    'expenses', cost_t.total,
    'grossProfit', round(rev.total - cost_t.total, 3),
    'grossMarginPercent', app.margin_percent(rev.total, cost_t.total),
    'outstandingReceivables', (select coalesce(sum(balance_due), 0) from public.invoices where status in ('ISSUED','PARTIALLY_PAID') and (p_division is null or division = p_division)),
    'overdueReceivables', (select coalesce(sum(balance_due), 0) from public.invoices where status in ('ISSUED','PARTIALLY_PAID') and due_date < current_date and (p_division is null or division = p_division)),
    'outstandingPayables', (select coalesce(sum(total - paid_total), 0) from public.supplier_bills where status in ('RECEIVED','APPROVED','PARTIALLY_PAID')),
    'activeRentalOrders', (select count(*) from public.rental_orders where status in ('CONFIRMED','PREPARING','DISPATCHED','ACTIVE','RETURN_PENDING')),
    'upcomingEvents', (select count(*) from public.event_projects where status in ('APPROVED','PRE_PRODUCTION','PRODUCTION') and starts_at between now() and now() + interval '30 days'),
    'pendingQuotations', (select count(*) from public.rental_quotations where status = 'SENT') + (select count(*) from public.event_proposals where status = 'SENT'),
    'openRentalRequests', (select count(*) from public.rental_requests where status in ('NEW','REVIEWING')),
    'openEventBriefs', (select count(*) from public.event_briefs where status in ('NEW','REVIEWING')),
    'equipmentUtilizationPercent', round((select pct from util), 2),
    'upcomingDeliveries', (select count(*) from public.deliveries where status in ('PLANNED','LOADING') and lower(scheduled_window) between now() and now() + interval '7 days'),
    'revenueByMonth', coalesce((
      select jsonb_agg(jsonb_build_object('month', m, 'rental', r, 'events', e) order by m)
      from (select date_trunc('month', issue_date)::date as m, sum(net_total) filter (where division = 'RENTAL') as r, sum(net_total) filter (where division = 'EVENT_PRODUCTION') as e from inv group by 1) x), '[]'::jsonb),
    'costBreakdown', coalesce((select jsonb_object_agg(kind, s) from (select kind, sum(amount) s from cost_f group by kind) y), '{}'::jsonb)
  )
  from rev, cost_t
$$;

-- Activity feed for the Overview › Activity page (merges activity logs + audit changes).
create or replace function public.activity_feed(p_limit int default 50, p_before timestamptz default null)
returns table (occurred_at timestamptz, actor_id uuid, actor_name text, source text, action text, entity_type text, entity_id text, summary text)
language sql stable security invoker set search_path = public as $$
  select * from (
    select l.created_at, l.user_id, p.full_name, 'activity', l.action, l.entity_type, l.entity_id, coalesce(l.metadata ->> 'summary', l.action)
    from public.user_activity_logs l left join public.profiles p on p.id = l.user_id
    union all
    select a.occurred_at, a.actor_id, p.full_name, 'audit', a.operation, a.table_name, a.row_id,
           a.table_name || ' ' || lower(a.operation) || coalesce(' (' || array_to_string(a.changed_columns, ', ') || ')', '')
    from public.audit_logs a left join public.profiles p on p.id = a.actor_id
  ) f
  where p_before is null or f.created_at < p_before
  order by 1 desc limit least(greatest(p_limit, 1), 200)
$$;

do $$
declare f text;
begin
  foreach f in array array['public.equipment_utilization(date,date,uuid)', 'public.cash_flow(date,date,text)', 'public.receivables_aging()', 'public.dashboard_kpis(date,date,public.business_division)', 'public.activity_feed(int,timestamptz)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
