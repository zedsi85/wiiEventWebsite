-- Finance rules decided after the accountant lifecycle simulation.
--
-- 1. An invoice is dated the day it is issued (Tunis date), whatever date its draft carried: numbers and
--    dates stay in the same order. A due date that is already past on the day of issue is replaced by
--    issue date + default payment terms.
-- 2. Customer credit. A credit note never leaves an invoice with a negative balance: the part of the
--    payments that the credit note makes superfluous is released from the invoice (latest allocation first)
--    and stays on its payment as an unallocated amount — the customer's credit. That credit is applied to
--    another invoice with allocate_payment, or paid back with refund_customer_credit (an OUTBOUND payment
--    that references the payment it refunds). Available credit of a payment =
--    amount − allocated_total − confirmed refunds.
-- 3. The equipment utilization report (and the utilization KPI of dashboard_kpis) returns its aggregate to
--    the roles that may see reports (finance.overview.read / analytics.dashboard.read) without giving them
--    read access to the equipment and inventory tables.
--
-- Non-destructive: functions and one index only; no table or data is changed.

/* ───────────────────────── 1. Issue date ───────────────────────── */

create or replace function public.issue_invoice(p_invoice_id uuid) returns public.invoices
language plpgsql security definer set search_path = public as $$
declare inv public.invoices; v_due int; v_today date := (now() at time zone 'Africa/Tunis')::date;
begin
  perform app.assert_permission('finance.invoices.issue');
  select * into inv from public.invoices where id = p_invoice_id for update;
  if inv.id is null then perform app.not_found('Invoice', p_invoice_id); end if;
  if inv.status <> 'DRAFT' then raise exception using errcode = 'WE003', message = format('Invoice is already %s', inv.status); end if;
  if not exists (select 1 from public.invoice_items where invoice_id = inv.id) then raise exception using errcode = 'WE003', message = 'Invoice has no lines'; end if;
  v_due := coalesce((select (value ->> 'defaultDueDays')::int from public.settings where key = 'finance.payment_terms'), 30);
  update public.invoices
  set invoice_number = app.next_document_number('invoice'), issue_date = v_today,
      due_date = case when due_date is not null and due_date >= v_today then due_date else v_today + v_due end,
      customer_snapshot = app.customer_snapshot(customer_id), status = 'ISSUED', issued_at = now(), issued_by = auth.uid(), updated_by = auth.uid()
  where id = inv.id returning * into inv;
  return inv;
end $$;

/* ───────────────────────── 2. Customer credit ───────────────────────── */

create index if not exists payments_refund_of_idx on public.payments ((metadata ->> 'refundOfPaymentId')) where metadata ? 'refundOfPaymentId';

-- Confirmed refunds paid out of a payment's unallocated amount.
create or replace function app.payment_refunded_total(p_payment_id uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(r.amount), 0)
  from public.payments r
  where r.metadata ->> 'refundOfPaymentId' = p_payment_id::text and r.direction = 'OUTBOUND' and r.status = 'CONFIRMED'
$$;

-- Payments that still hold money of a customer: received, not (fully) allocated, not refunded.
-- Security invoker: the caller's row-level access to payments applies.
create or replace function public.customer_credits(p_customer_id uuid default null)
returns table (payment_id uuid, payment_number text, customer_id uuid, received_at timestamptz, method public.payment_method, reference text, currency text,
               amount numeric, allocated_total numeric, refunded_total numeric, available numeric)
language sql stable set search_path = public as $$
  select p.id, p.payment_number, p.customer_id, p.received_at, p.method, p.reference, p.currency, p.amount, p.allocated_total, x.refunded,
         round(p.amount - p.allocated_total - x.refunded, 3)
  from public.payments p
  cross join lateral (
    select coalesce(sum(r.amount), 0) as refunded from public.payments r
    where r.metadata ->> 'refundOfPaymentId' = p.id::text and r.direction = 'OUTBOUND' and r.status = 'CONFIRMED'
  ) x
  where p.direction = 'INBOUND' and p.status = 'CONFIRMED' and p.rental_deposit_id is null and p.customer_id is not null
    and (p_customer_id is null or p.customer_id = p_customer_id)
    and p.amount - p.allocated_total - x.refunded > 0.0005
  order by p.received_at
$$;

create or replace function public.customer_credit_balance(p_customer_id uuid) returns numeric
language sql stable set search_path = public as $$
  select coalesce(sum(available), 0) from public.customer_credits(p_customer_id)
$$;

-- Pays a customer's credit back: an OUTBOUND payment that references the payment it refunds.
-- Cancelling that refund (cancel_payment) makes the credit available again.
create or replace function public.refund_customer_credit(
  p_payment_id uuid, p_amount numeric default null, p_method public.payment_method default 'BANK_TRANSFER', p_account_id uuid default null, p_reason text default null
) returns public.payments
language plpgsql security definer set search_path = public as $$
declare src public.payments; refund public.payments; v_available numeric; v_amount numeric;
begin
  perform app.assert_permission('finance.payments.write');
  select * into src from public.payments where id = p_payment_id for update;
  if src.id is null then perform app.not_found('Payment', p_payment_id); end if;
  if src.direction <> 'INBOUND' or src.status <> 'CONFIRMED' or src.rental_deposit_id is not null or src.customer_id is null then
    raise exception using errcode = 'WE003', message = 'Only a confirmed customer payment can be refunded (deposits follow the deposit settlement)';
  end if;
  v_available := round(src.amount - src.allocated_total - app.payment_refunded_total(src.id), 3);
  v_amount := round(coalesce(p_amount, v_available), 3);
  if v_available <= 0 then
    raise exception using errcode = 'WE003', message = format('Payment %s has no unallocated amount to refund', src.payment_number);
  end if;
  if v_amount <= 0 or v_amount > v_available then
    raise exception using errcode = '22023', message = format('The refund must be between 0 and the available credit (%s)', v_available);
  end if;
  insert into public.payments (direction, status, method, amount, currency, account_id, customer_id, rental_order_id, event_project_id, reference, notes, metadata, recorded_by, created_by)
  values ('OUTBOUND', 'CONFIRMED', p_method, v_amount, src.currency, coalesce(p_account_id, src.account_id, (select id from public.financial_accounts where is_default limit 1)),
          src.customer_id, src.rental_order_id, src.event_project_id, format('Refund %s', src.payment_number), p_reason,
          jsonb_build_object('refundOfPaymentId', src.id, 'kind', 'CUSTOMER_CREDIT_REFUND'), auth.uid(), auth.uid())
  returning * into refund;
  return refund;
end $$;

-- Same body as 20261103000020_finance.sql; the allocation ceiling now leaves out what was refunded (NEW).
create or replace function app.apply_payment_allocation() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid := coalesce(new.payment_id, old.payment_id); iid uuid := coalesce(new.invoice_id, old.invoice_id); bid uuid := coalesce(new.supplier_bill_id, old.supplier_bill_id);
  p public.payments; inv public.invoices; bill public.supplier_bills; alloc numeric; paid numeric; refunded numeric;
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
  -- NEW: money already paid back to the customer cannot be allocated again.
  refunded := case when p.direction = 'INBOUND' and tg_op <> 'DELETE' then app.payment_refunded_total(pid) else 0 end;
  if alloc + refunded > p.amount then
    raise exception using errcode = 'WE003', message = case when refunded > 0
      then format('Allocations (%s) exceed payment amount (%s) less refunds (%s)', alloc, p.amount, refunded)
      else format('Allocations (%s) exceed payment amount (%s)', alloc, p.amount) end;
  end if;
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

-- Same body as before; a payment whose credit was (partly) refunded cannot be cancelled before its refunds (NEW).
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
  -- NEW
  if p.direction = 'INBOUND' and app.payment_refunded_total(p.id) > 0 then
    raise exception using errcode = 'WE003', message = format('Payment %s was partly refunded to the customer; cancel the refund first', p.payment_number);
  end if;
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

-- Same body as 20261210000024_finance_fixes.sql plus the release of over-credited payments (NEW).
create or replace function public.issue_credit_note(p_credit_note_id uuid) returns public.credit_notes
language plpgsql security definer set search_path = public as $$
declare cn public.credit_notes; inv public.invoices; credited numeric; v_excess numeric; al record;
begin
  perform app.assert_permission('finance.invoices.issue');
  select * into cn from public.credit_notes where id = p_credit_note_id for update;
  if cn.id is null then perform app.not_found('Credit note', p_credit_note_id); end if;
  if cn.status <> 'DRAFT' then raise exception using errcode = 'WE003', message = format('Credit note is %s', cn.status); end if;
  select * into inv from public.invoices where id = cn.invoice_id for update;
  select coalesce(sum(total), 0) into credited from public.credit_notes where invoice_id = inv.id and status in ('ISSUED','APPLIED') and id <> cn.id;
  if credited + cn.total > inv.total then raise exception using errcode = 'WE003', message = 'Credit notes exceed invoice total'; end if;
  update public.credit_notes set credit_note_number = app.next_document_number('credit_note'), status = 'APPLIED', issue_date = (now() at time zone 'Africa/Tunis')::date, issued_at = now(), issued_by = auth.uid(), updated_by = auth.uid()
  where id = cn.id returning * into cn;
  -- NEW: what the customer paid beyond the new balance goes back to the payments, latest allocation first,
  -- and stays there as unallocated credit. Done before credited_total moves so that the allocation trigger
  -- never sees the invoice over-paid. A retained rental deposit applied to the invoice is not a payment that
  -- can become credit (it follows the deposit settlement): the credit note cannot go below that part.
  v_excess := round(inv.paid_total + credited + cn.total - inv.total, 3);
  if v_excess > 0 then
    for al in
      select a.id, a.amount from public.payment_allocations a join public.payments p on p.id = a.payment_id
      where a.invoice_id = inv.id and p.status = 'CONFIRMED' and p.rental_deposit_id is null order by a.created_at desc, a.id desc
    loop
      exit when v_excess <= 0;
      if al.amount <= v_excess then
        delete from public.payment_allocations where id = al.id;
        v_excess := v_excess - al.amount;
      else
        update public.payment_allocations set amount = amount - v_excess where id = al.id;
        v_excess := 0;
      end if;
    end loop;
    if v_excess > 0 then
      raise exception using errcode = 'WE003',
        message = format('%s of this invoice was paid by a retained rental deposit: credit at most %s, or refund the deposit first', v_excess, cn.total - v_excess);
    end if;
  end if;
  update public.invoices set credited_total = credited + cn.total,
    status = case when paid_total + credited + cn.total >= total then 'PAID'::public.invoice_status when paid_total > 0 then 'PARTIALLY_PAID'::public.invoice_status else status end
  where id = inv.id;
  return cn;
end $$;

/* ───────────────────────── 3. Equipment utilization for report readers ───────────────────────── */

-- Same query as 20261103000015_analytics.sql. It now runs with the owner's rights and returns its rows to
-- the service role and to users who may read reports or the catalog; anyone else gets no row (as before).
create or replace function public.equipment_utilization(p_from date, p_to date, p_warehouse_id uuid default null)
returns table (equipment_id uuid, sku text, name text, category_id uuid, quantity_total integer, owned_unit_days numeric, committed_unit_days numeric, utilization_percent numeric)
language sql stable security definer set search_path = public as $$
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
    and (auth.role() is null or auth.role() = 'service_role'
         or app.has_any_permission('finance.overview.read', 'analytics.dashboard.read', 'catalog.equipment.read', 'inventory.stock.read'))
  order by 8 desc, e.name
$$;

grant execute on function public.customer_credits(uuid) to authenticated, service_role;
grant execute on function public.customer_credit_balance(uuid) to authenticated, service_role;
grant execute on function public.refund_customer_credit(uuid, numeric, public.payment_method, uuid, text) to authenticated, service_role;
