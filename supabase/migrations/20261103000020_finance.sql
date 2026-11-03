-- ============================================================================
-- 0020 FINANCE (module additions, additive only)
--  1. Payment allocations: keep supplier_payments in sync on update/delete
--     (cancelling an OUTBOUND payment allocated to a bill used to fail with a
--     check violation), and reject allocations from the wrong direction or
--     from cancelled/failed payments, and payments to unapproved bills.
--  2. cancel_payment(): the only way to cancel a payment (reverses allocations
--     and ledger entries through the existing triggers).
--  3. Supplier bills: total derived from net + tax, monetary columns frozen once
--     approved, transition_supplier_bill() workflow function.
--  4. Expense status transitions are validated.
--  5. Reports: payables_aging(), vat_summary(), profitability lists.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Allocations
-- ---------------------------------------------------------------------------
create or replace function app.apply_payment_allocation() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.payment_id, old.payment_id); iid uuid := coalesce(new.invoice_id, old.invoice_id); bid uuid := coalesce(new.supplier_bill_id, old.supplier_bill_id);
  p public.payments; inv public.invoices; bill public.supplier_bills; alloc numeric; paid numeric;
begin
  select * into p from public.payments where id = pid for update;
  if tg_op in ('INSERT','UPDATE') then
    if p.status in ('CANCELLED','FAILED','REFUNDED') then
      raise exception using errcode = 'WE003', message = format('Payment %s is %s and cannot be allocated', p.payment_number, p.status);
    end if;
    if new.invoice_id is not null and p.direction <> 'INBOUND' then
      raise exception using errcode = 'WE003', message = 'Only inbound payments can be allocated to customer invoices';
    end if;
    if new.supplier_bill_id is not null and p.direction <> 'OUTBOUND' then
      raise exception using errcode = 'WE003', message = 'Only outbound payments can be allocated to supplier bills';
    end if;
  end if;
  select coalesce(sum(amount), 0) into alloc from public.payment_allocations where payment_id = pid;
  if alloc > p.amount then raise exception using errcode = 'WE003', message = format('Allocations (%s) exceed payment amount (%s)', alloc, p.amount); end if;
  update public.payments set allocated_total = alloc where id = pid;
  if iid is not null then
    select * into inv from public.invoices where id = iid for update;
    if inv.status in ('DRAFT','CANCELLED') and tg_op <> 'DELETE' then raise exception using errcode = 'WE003', message = 'Payments can only be allocated to issued invoices'; end if;
    select coalesce(sum(a.amount), 0) into paid from public.payment_allocations a join public.payments pp on pp.id = a.payment_id where a.invoice_id = iid and pp.status = 'CONFIRMED';
    if paid > inv.total - inv.credited_total + 0.0005 then raise exception using errcode = 'WE003', message = format('Allocated payments (%s) exceed invoice balance (%s)', paid, inv.total - inv.credited_total); end if;
    if inv.status <> 'CANCELLED' then
      update public.invoices set paid_total = paid,
        status = (case when paid + credited_total >= total and total > 0 then 'PAID' when paid > 0 then 'PARTIALLY_PAID' else 'ISSUED' end)::public.invoice_status
      where id = iid;
    end if;
  end if;
  if bid is not null then
    if tg_op = 'INSERT' then
      select * into bill from public.supplier_bills where id = bid;
      if bill.status not in ('APPROVED','PARTIALLY_PAID','PAID') then
        raise exception using errcode = 'WE003', message = format('Supplier bill %s is %s; approve it before paying', bill.bill_number, bill.status);
      end if;
      insert into public.supplier_payments (bill_id, payment_id, amount, currency, method, paid_at, reference, created_by)
      values (bid, pid, new.amount, p.currency, p.method, p.received_at, p.reference, auth.uid());
    elsif tg_op = 'UPDATE' then
      update public.supplier_payments set amount = new.amount where bill_id = bid and payment_id = pid;
    else
      delete from public.supplier_payments where bill_id = bid and payment_id = pid;
    end if;
  end if;
  return coalesce(new, old);
end $$;

-- ---------------------------------------------------------------------------
-- 2. Cancel a payment
-- ---------------------------------------------------------------------------
create or replace function public.cancel_payment(p_payment_id uuid, p_reason text) returns public.payments
language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  perform app.assert_permission('finance.payments.write');
  select * into p from public.payments where id = p_payment_id for update;
  if p.id is null then perform app.not_found('Payment', p_payment_id); end if;
  if p.status = 'CANCELLED' then return p; end if;
  if p.status not in ('CONFIRMED','PENDING') then raise exception using errcode = 'WE003', message = format('Payment is %s and cannot be cancelled', p.status); end if;
  if p.rental_deposit_id is not null then
    raise exception using errcode = 'WE003', message = 'Deposit payments are managed through the rental deposit workflow';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception using errcode = '22023', message = 'A cancellation reason is required'; end if;
  update public.payments
  set status = 'CANCELLED',
      metadata = metadata || jsonb_build_object('cancellationReason', p_reason, 'cancelledAt', now(), 'cancelledBy', auth.uid()),
      notes = concat_ws(E'\n', nullif(notes, ''), 'Cancelled: ' || p_reason), updated_by = auth.uid()
  where id = p.id returning * into p;
  -- CONFIRMED → CANCELLED already removed allocations through the ledger trigger; PENDING ones are removed here.
  delete from public.payment_allocations where payment_id = p.id;
  update public.expenses set payment_id = null where payment_id = p.id;
  select * into p from public.payments where id = p.id;
  return p;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Supplier bills
-- ---------------------------------------------------------------------------
create or replace function app.guard_supplier_bill() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.total, 0) = 0 then new.total := round(coalesce(new.net_total, 0) + coalesce(new.tax_total, 0), 3); end if;
    return new;
  end if;
  if new.net_total <> old.net_total or new.tax_total <> old.tax_total then
    if old.status in ('APPROVED','PARTIALLY_PAID','PAID','CANCELLED') then
      raise exception using errcode = 'WE004', message = format('Supplier bill is %s; amounts are frozen', old.status);
    end if;
    new.total := round(new.net_total + new.tax_total, 3);
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_amounts on public.supplier_bills;
create trigger trg_guard_amounts before insert or update on public.supplier_bills for each row execute function app.guard_supplier_bill();

create or replace function public.transition_supplier_bill(p_bill_id uuid, p_status public.supplier_bill_status, p_reason text default null) returns public.supplier_bills
language plpgsql security definer set search_path = public as $$
declare b public.supplier_bills; ok boolean;
begin
  perform app.assert_permission('procurement.bills.write');
  select * into b from public.supplier_bills where id = p_bill_id for update;
  if b.id is null then perform app.not_found('Supplier bill', p_bill_id); end if;
  if b.status = p_status then return b; end if;
  ok := case b.status
    when 'DRAFT' then p_status in ('RECEIVED','APPROVED','CANCELLED')
    when 'RECEIVED' then p_status in ('APPROVED','CANCELLED','DRAFT')
    when 'APPROVED' then p_status in ('RECEIVED','CANCELLED') and b.paid_total = 0
    else false end;
  if not ok then raise exception using errcode = 'WE003', message = format('Cannot move supplier bill from %s to %s', b.status, p_status); end if;
  if p_status = 'APPROVED' and b.total <= 0 then raise exception using errcode = 'WE003', message = 'A bill must have a positive total to be approved'; end if;
  update public.supplier_bills
  set status = p_status,
      approved_by = case when p_status = 'APPROVED' then auth.uid() when p_status in ('RECEIVED','DRAFT') then null else approved_by end,
      approved_at = case when p_status = 'APPROVED' then now() when p_status in ('RECEIVED','DRAFT') then null else approved_at end,
      notes = case when p_reason is not null and p_reason <> '' then concat_ws(E'\n', nullif(notes, ''), initcap(lower(p_status::text)) || ': ' || p_reason) else notes end,
      updated_by = auth.uid()
  where id = b.id returning * into b;
  return b;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Expense transitions
-- ---------------------------------------------------------------------------
create or replace function app.check_expense_transition() returns trigger
language plpgsql as $$
declare ok boolean;
begin
  if new.status = old.status then return new; end if;
  ok := case old.status
    when 'DRAFT' then new.status in ('SUBMITTED','APPROVED')
    when 'SUBMITTED' then new.status in ('APPROVED','REJECTED','DRAFT')
    when 'REJECTED' then new.status in ('DRAFT','SUBMITTED')
    when 'APPROVED' then new.status in ('PAID','SUBMITTED')
    else false end;
  if not ok then raise exception using errcode = 'WE003', message = format('Cannot move expense from %s to %s', old.status, new.status); end if;
  return new;
end $$;
drop trigger if exists trg_transition on public.expenses;
create trigger trg_transition before update of status on public.expenses for each row execute function app.check_expense_transition();

-- ---------------------------------------------------------------------------
-- 5. Reports
-- ---------------------------------------------------------------------------
create or replace function public.payables_aging()
returns table (bucket text, bill_count bigint, amount numeric)
language sql stable security invoker set search_path = public as $$
  select b.bucket, count(s.id), round(coalesce(sum(s.total - s.paid_total), 0), 3)
  from (values ('not_due', 0), ('1_30', 1), ('31_60', 2), ('61_90', 3), ('90_plus', 4)) b(bucket, ord)
  left join public.supplier_bills s on s.status in ('RECEIVED','APPROVED','PARTIALLY_PAID') and
    case
      when s.due_date is null or s.due_date >= current_date then 'not_due'
      when current_date - s.due_date <= 30 then '1_30'
      when current_date - s.due_date <= 60 then '31_60'
      when current_date - s.due_date <= 90 then '61_90'
      else '90_plus' end = b.bucket
  group by b.bucket, b.ord order by b.ord
$$;

-- VAT collected on issued invoices (net of credit notes) vs deductible VAT on approved bills and expenses.
create or replace function public.vat_summary(p_from date, p_to date)
returns table (period date, collected numeric, credited numeric, deductible_bills numeric, deductible_expenses numeric, net_payable numeric)
language sql stable security invoker set search_path = public as $$
  with months as (
    select generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month')::date as m
  ),
  inv as (select date_trunc('month', issue_date)::date m, sum(tax_total) v from public.invoices where status in ('ISSUED','PARTIALLY_PAID','PAID') and issue_date between p_from and p_to group by 1),
  cn as (select date_trunc('month', issue_date)::date m, sum(tax_total) v from public.credit_notes where status in ('ISSUED','APPLIED') and issue_date between p_from and p_to group by 1),
  bl as (select date_trunc('month', bill_date)::date m, sum(tax_total) v from public.supplier_bills where status in ('APPROVED','PARTIALLY_PAID','PAID') and bill_date between p_from and p_to group by 1),
  ex as (select date_trunc('month', expense_date)::date m, sum(tax_amount) v from public.expenses where status in ('APPROVED','PAID') and expense_date between p_from and p_to group by 1)
  select months.m,
         round(coalesce(inv.v, 0), 3), round(coalesce(cn.v, 0), 3), round(coalesce(bl.v, 0), 3), round(coalesce(ex.v, 0), 3),
         round(coalesce(inv.v, 0) - coalesce(cn.v, 0) - coalesce(bl.v, 0) - coalesce(ex.v, 0), 3)
  from months
  left join inv on inv.m = months.m left join cn on cn.m = months.m left join bl on bl.m = months.m left join ex on ex.m = months.m
  order by months.m
$$;

create or replace function public.project_profitability_list(p_from date default null, p_to date default null, p_status public.event_project_status default null, p_customer_id uuid default null)
returns setof jsonb
language sql stable security invoker set search_path = public as $$
  select public.project_profitability(p.id) || jsonb_build_object(
           'title', p.title, 'customerId', p.customer_id, 'customerName', c.display_name, 'startsAt', p.starts_at,
           'invoicedVsContractPercent', case when p.contract_value = 0 then 0 else round(coalesce((select sum(net_total) from public.invoices i where i.event_project_id = p.id and i.status in ('ISSUED','PARTIALLY_PAID','PAID')), 0) / p.contract_value * 100, 2) end)
  from public.event_projects p
  left join public.customers c on c.id = p.customer_id
  where (p_from is null or (p.starts_at at time zone 'Africa/Tunis')::date >= p_from)
    and (p_to is null or (p.starts_at at time zone 'Africa/Tunis')::date <= p_to)
    and (p_status is null or p.status = p_status)
    and (p_customer_id is null or p.customer_id = p_customer_id)
    and p.status not in ('LEAD','CANCELLED','LOST')
  order by p.starts_at desc nulls last
  limit 1000
$$;

create or replace function public.rental_order_profitability_list(p_from date default null, p_to date default null, p_status public.rental_order_status default null, p_customer_id uuid default null)
returns setof jsonb
language sql stable security invoker set search_path = public as $$
  select public.rental_order_profitability(o.id) || jsonb_build_object('customerId', o.customer_id, 'customerName', c.display_name, 'startsAt', o.starts_at, 'endsAt', o.ends_at)
  from public.rental_orders o
  left join public.customers c on c.id = o.customer_id
  where (p_from is null or (o.starts_at at time zone 'Africa/Tunis')::date >= p_from)
    and (p_to is null or (o.starts_at at time zone 'Africa/Tunis')::date <= p_to)
    and (p_status is null or o.status = p_status)
    and (p_customer_id is null or o.customer_id = p_customer_id)
    and o.status not in ('DRAFT','CANCELLED')
  order by o.starts_at desc
  limit 1000
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.cancel_payment(uuid,text)', 'public.transition_supplier_bill(uuid,public.supplier_bill_status,text)', 'public.payables_aging()', 'public.vat_summary(date,date)',
    'public.project_profitability_list(date,date,public.event_project_status,uuid)', 'public.rental_order_profitability_list(date,date,public.rental_order_status,uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
