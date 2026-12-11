-- Finance fixes found by the accountant lifecycle simulation (tests/e2e/lifecycle/finance-accountant.spec.ts).
--
-- 1. Financial documents were protected in the admin API only. A signed-in user holds a session token that
--    the database API (PostgREST) accepts directly, and the row-level policies of the finance tables only
--    check the permission, not the document state. With `finance.invoices.write` (accountant, rental manager,
--    event manager) a direct call could delete an issued, numbered invoice, mark an invoice as paid without a
--    payment or edit an issued invoice; with `finance.payments.write` it could insert a confirmed payment
--    without going through record_payment; with `finance.expenses.write` it could approve and pay an expense
--    without `finance.expenses.approve`.
--    The guards below apply to statements sent by the API roles themselves. The workflow functions and
--    triggers (issue_invoice, cancel_invoice, record_payment, allocate_payment, cancel_payment,
--    issue_credit_note, transition_supplier_bill, settle_rental_deposit, recompute_* and apply_* triggers) are
--    SECURITY DEFINER: inside them current_user is the owner, so they are not affected. The service role and
--    migrations are not affected either.
--
-- 2. record_payment accepted any amount for a rental deposit receipt and marked the deposit HELD; the
--    settlement then refunded the full deposit amount, i.e. more than what had been received. It also
--    accepted a second receipt for a deposit already held.

/* ───────────────────────── Invoices ───────────────────────── */

create or replace function app.guard_invoice_direct_write() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'DRAFT' then
      raise exception using errcode = 'WE004', message = 'Only draft invoices can be deleted; cancel issued invoices instead';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'DRAFT' or new.invoice_number is not null or new.paid_total <> 0 or new.credited_total <> 0 then
      raise exception using errcode = 'WE004', message = 'Invoices are created as drafts; number, payments and credits are set by the workflow';
    end if;
    return new;
  end if;
  if new.status <> old.status or new.invoice_number is distinct from old.invoice_number
     or new.paid_total <> old.paid_total or new.credited_total <> old.credited_total
     or new.subtotal <> old.subtotal or new.discount_total <> old.discount_total or new.net_total <> old.net_total or new.tax_total <> old.tax_total or new.total <> old.total
     or new.customer_snapshot is distinct from old.customer_snapshot or new.issued_at is distinct from old.issued_at or new.issued_by is distinct from old.issued_by then
    raise exception using errcode = 'WE004', message = 'Invoice status, number, totals, payments and credits only change through lines, issue, cancel, payments and credit notes';
  end if;
  if old.status <> 'DRAFT' and (new.due_date is distinct from old.due_date or new.notes is distinct from old.notes or new.payment_terms is distinct from old.payment_terms
     or new.division <> old.division or new.contact_id is distinct from old.contact_id or new.billing_address is distinct from old.billing_address) then
    raise exception using errcode = 'WE004', message = 'Issued invoices cannot be modified; issue a credit note or cancel';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_direct on public.invoices;
create trigger trg_guard_direct before insert or update or delete on public.invoices
for each row execute function app.guard_invoice_direct_write();

/* ───────────────────────── Credit notes ───────────────────────── */

create or replace function app.guard_credit_note_direct_write() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status <> 'DRAFT' then
      raise exception using errcode = 'WE004', message = format('Credit note is %s and immutable', old.status);
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'DRAFT' or new.credit_note_number is not null then
      raise exception using errcode = 'WE004', message = 'Credit notes are created as drafts and numbered when issued';
    end if;
    return new;
  end if;
  if new.status <> old.status or new.credit_note_number is distinct from old.credit_note_number
     or new.invoice_id <> old.invoice_id or new.customer_id <> old.customer_id
     or new.subtotal <> old.subtotal or new.discount_total <> old.discount_total or new.net_total <> old.net_total or new.tax_total <> old.tax_total or new.total <> old.total
     or new.issue_date is distinct from old.issue_date or new.issued_at is distinct from old.issued_at or new.issued_by is distinct from old.issued_by then
    raise exception using errcode = 'WE004', message = 'Credit note status, number, invoice and totals only change through lines and issue';
  end if;
  if old.status <> 'DRAFT' and new.reason is distinct from old.reason then
    raise exception using errcode = 'WE004', message = format('Credit note is %s and immutable', old.status);
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_direct on public.credit_notes;
create trigger trg_guard_direct before insert or update or delete on public.credit_notes
for each row execute function app.guard_credit_note_direct_write();

/* ───────────── Payments, allocations, supplier payments, deposits ───────────── */

-- These rows are only ever written by record_payment, allocate_payment, cancel_payment,
-- settle_rental_deposit, create_order_from_quotation and their triggers.
create or replace function app.forbid_direct_write() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    raise exception using errcode = 'WE006', message = format('%s rows are written by the payment and deposit workflows only', tg_table_name);
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_forbid_direct on public.payments;
create trigger trg_forbid_direct before insert or update or delete on public.payments
for each row execute function app.forbid_direct_write();
drop trigger if exists trg_forbid_direct on public.payment_allocations;
create trigger trg_forbid_direct before insert or update or delete on public.payment_allocations
for each row execute function app.forbid_direct_write();
drop trigger if exists trg_forbid_direct on public.supplier_payments;
create trigger trg_forbid_direct before insert or update or delete on public.supplier_payments
for each row execute function app.forbid_direct_write();
drop trigger if exists trg_forbid_direct on public.rental_deposits;
create trigger trg_forbid_direct before insert or update or delete on public.rental_deposits
for each row execute function app.forbid_direct_write();
drop trigger if exists trg_forbid_direct on public.deposit_transactions;
create trigger trg_forbid_direct before insert or update or delete on public.deposit_transactions
for each row execute function app.forbid_direct_write();

/* ───────────────────────── Supplier bills ───────────────────────── */

create or replace function app.guard_supplier_bill_direct_write() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then
    if old.status not in ('DRAFT', 'RECEIVED') or old.paid_total <> 0 then
      raise exception using errcode = 'WE004', message = format('Supplier bill is %s; cancel it instead of deleting it', old.status);
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status not in ('DRAFT', 'RECEIVED') or new.paid_total <> 0 then
      raise exception using errcode = 'WE004', message = 'Supplier bills are recorded as DRAFT or RECEIVED; approval and payments go through the workflow';
    end if;
    return new;
  end if;
  if new.status <> old.status or new.paid_total <> old.paid_total
     or new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at then
    raise exception using errcode = 'WE004', message = 'Supplier bill status, approval and paid amount only change through approve, reopen, cancel and payments';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_direct on public.supplier_bills;
create trigger trg_guard_direct before insert or update or delete on public.supplier_bills
for each row execute function app.guard_supplier_bill_direct_write();

/* ───────────────────────── Expenses ───────────────────────── */

-- transition_expense requires finance.expenses.approve for APPROVED / REJECTED / PAID; the same rule now holds
-- for a direct write of the status column.
create or replace function app.guard_expense_direct_write() returns trigger
language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.status in ('APPROVED', 'REJECTED', 'PAID') and (tg_op = 'INSERT' or new.status <> old.status) then
    perform app.assert_permission('finance.expenses.approve');
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_direct on public.expenses;
create trigger trg_guard_direct before insert or update on public.expenses
for each row execute function app.guard_expense_direct_write();

/* ───────────────────────── Deposit receipts ───────────────────────── */

-- Same body as 20261103000012_finance.sql plus the checks on rentalDepositId (marked NEW).
create or replace function public.record_payment(p_payload jsonb) returns public.payments
language plpgsql security definer set search_path = public as $$
declare p public.payments; a jsonb; acct uuid; dep public.rental_deposits;
begin
  perform app.assert_permission('finance.payments.write', 'rental.deposits.write', 'procurement.bills.write');
  -- NEW: a deposit receipt is the full amount of a deposit that is still awaited.
  if (p_payload ->> 'rentalDepositId') is not null and coalesce(p_payload ->> 'direction', 'INBOUND') = 'INBOUND' then
    select * into dep from public.rental_deposits where id = (p_payload ->> 'rentalDepositId')::uuid for update;
    if dep.id is null then perform app.not_found('Deposit', (p_payload ->> 'rentalDepositId')::uuid); end if;
    if dep.status <> 'PENDING' then
      raise exception using errcode = 'WE003', message = format('Deposit is %s; only a pending deposit can be received', dep.status);
    end if;
    if round((p_payload ->> 'amount')::numeric, 3) <> round(dep.amount, 3) then
      raise exception using errcode = 'WE003', message = format('The receipt (%s) must equal the deposit amount (%s)', p_payload ->> 'amount', dep.amount);
    end if;
  end if;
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

/* ───────────────────────── Issue dates in Tunis time ───────────────────────── */

-- 3. The database clock is UTC: between 00:00 and 01:00 in Tunis current_date is still the previous day, so an
--    invoice or credit note issued then was dated the day before, while app.next_document_number already uses the
--    Tunis year (on 1 January: FAC-<new year>-00001 dated 31 December). Same bodies as before, with the Tunis date.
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
  set invoice_number = app.next_document_number('invoice'), issue_date = coalesce(issue_date, v_today), due_date = coalesce(due_date, v_today + v_due),
      customer_snapshot = app.customer_snapshot(customer_id), status = 'ISSUED', issued_at = now(), issued_by = auth.uid(), updated_by = auth.uid()
  where id = inv.id returning * into inv;
  return inv;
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
  update public.credit_notes set credit_note_number = app.next_document_number('credit_note'), status = 'APPLIED', issue_date = (now() at time zone 'Africa/Tunis')::date, issued_at = now(), issued_by = auth.uid(), updated_by = auth.uid()
  where id = cn.id returning * into cn;
  update public.invoices set credited_total = credited + cn.total,
    status = case when paid_total + credited + cn.total >= total then 'PAID'::public.invoice_status when paid_total > 0 then 'PARTIALLY_PAID'::public.invoice_status else status end
  where id = inv.id;
  return cn;
end $$;
