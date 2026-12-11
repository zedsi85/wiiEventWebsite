-- ============================================================================
-- 0026 RENTAL RULES decided by the owner. Function bodies and one trigger only: no table, column or
-- type is created, altered or dropped, no data is rewritten, and no function signature changes (the
-- generated TypeScript types stay valid; the two new public functions are called by name).
--
-- 1. A KEPT DEPOSIT IS DEDUCTED FROM THE FINAL INVOICE (the customer is never charged twice)
--    The security deposit is money the customer has already paid. The part that is kept ("retained")
--    when the deposit is settled is therefore a payment toward the order's FINAL invoice, never extra
--    revenue on top of it. Exact rule:
--      a. settle_rental_deposit(deposit, retain) with retain > 0, when the order has an issued FINAL
--         invoice (ISSUED / PARTIALLY_PAID / PAID):
--           - retain may not exceed what is still due on that invoice. Otherwise the settlement is
--             refused (22023 → HTTP 422) and nothing changes: the invoice is already paid, keeping more
--             would charge the same damage twice.
--           - the retained amount is allocated to the invoice in the same transaction, from the deposit
--             receipt itself (payment_allocations of rental_deposits.payment_id), and logged in
--             deposit_transactions as APPLIED_TO_INVOICE with the invoice id. The invoice's paid total,
--             balance due and status follow as for any payment; the customer pays only the balance.
--      b. When no FINAL invoice is issued yet (none, or still a draft), the retention is recorded as
--         before and is applied automatically the moment the order's FINAL invoice is issued
--         (trigger trg_apply_retained_deposit): min(retained not yet applied, invoice balance).
--      c. What is applied never exceeds the invoice balance. A retained amount the final invoice cannot
--         absorb (invoice smaller than the retention in case b) stays visible as
--         retained_amount − Σ APPLIED_TO_INVOICE on the deposit; it is not booked anywhere else.
--      d. The refund (deposit − retained) is unchanged: an OUTBOUND payment.
--    The ledger (financial_transactions) is not touched: the receipt stays DEPOSIT_IN, the refund
--    DEPOSIT_OUT; the invoice is settled through the allocation.
--
-- 2. THE SALES MANAGER CREATES THE ORDER FROM AN ACCEPTED QUOTATION
--    create_order_from_quotation() accepted rental.orders.write only, so sales had to hand every
--    accepted quotation to the rental manager. It now accepts rental.quotations.write as well. Nothing
--    else of rental.orders.write is given: confirming (reserving stock), cancelling and editing an
--    order keep their own permissions.
--
-- 3. QUOTATION EXPIRY
--    A quotation is valid until the end of valid_until (Tunis date); a quotation without valid_until
--    never expires.
--      - record_quotation_acceptance() refuses a quotation whose validity has ended (WE003 → HTTP 409).
--      - create_order_from_quotation() refuses an accepted quotation whose acceptance was recorded
--        after its validity ended. A quotation accepted in time stays convertible afterwards: the
--        customer's agreement is what counts, creating the order is internal follow-up.
--      - expire_overdue_quotations() marks every SENT quotation past valid_until as EXPIRED and returns
--        how many (for the daily job; callable by the service role, or by a user who may send
--        quotations). An EXPIRED quotation can be revised into a new version, as before.
--
-- 4. BULK UNITS DAMAGED ON RETURN CAN BE REPAIRED AND COME BACK INTO STOCK
--    return_allocation() takes a damaged unit off the shelf (RETURN then MAINTENANCE_OUT). For a
--    serialized asset 0022 lets the repair start without a second MAINTENANCE_OUT. Bulk units have no
--    asset to carry that state, so the number of bulk units "off the shelf and waiting for repair" is
--    derived from the ledger:
--        Σ MAINTENANCE_OUT − Σ MAINTENANCE_IN (movements without asset)
--        − Σ quantity of maintenance records IN_PROGRESS (without asset)
--    A REPAIR maintenance of bulk equipment takes its units from that pool first: start_maintenance()
--    records a MAINTENANCE_OUT only for the units that are not already off the shelf, and
--    complete_maintenance() brings back every unit of the record (MAINTENANCE_IN). Completing a REPAIR
--    that was never started brings back the units it can take from the pool. Other kinds of
--    maintenance (preventive, inspection, calibration) concern units that are on the shelf and behave
--    as before.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Retained deposit → payment on the final invoice
-- ---------------------------------------------------------------------------
-- Applies what is retained and not yet applied of one deposit to one invoice. Returns the amount applied.
create or replace function app.apply_retained_deposit(p_deposit_id uuid, p_invoice_id uuid) returns numeric
language plpgsql security definer set search_path = public as $$
declare dep public.rental_deposits; inv public.invoices; v_applied numeric; v_amount numeric;
begin
  select * into dep from public.rental_deposits where id = p_deposit_id for update;
  select * into inv from public.invoices where id = p_invoice_id for update;
  if dep.id is null or inv.id is null or dep.payment_id is null or dep.retained_amount <= 0 then return 0; end if;
  if inv.status not in ('ISSUED','PARTIALLY_PAID') then return 0; end if;
  select coalesce(sum(amount), 0) into v_applied from public.deposit_transactions where rental_deposit_id = dep.id and type = 'APPLIED_TO_INVOICE';
  v_amount := round(least(dep.retained_amount - v_applied, inv.total - inv.paid_total - inv.credited_total), 3);
  if v_amount <= 0 then return 0; end if;
  insert into public.payment_allocations (payment_id, invoice_id, amount, created_by) values (dep.payment_id, inv.id, v_amount, auth.uid())
  on conflict (payment_id, invoice_id) do update set amount = public.payment_allocations.amount + excluded.amount;
  insert into public.deposit_transactions (rental_deposit_id, type, amount, payment_id, invoice_id, notes, created_by)
  values (dep.id, 'APPLIED_TO_INVOICE', v_amount, dep.payment_id, inv.id, format('Retained deposit applied to invoice %s', inv.invoice_number), auth.uid());
  return v_amount;
end $$;
revoke execute on function app.apply_retained_deposit(uuid, uuid) from public, anon, authenticated;

-- Same body as 20261103000012_finance.sql; the rule above is marked NEW.
create or replace function public.settle_rental_deposit(p_deposit_id uuid, p_retain_amount numeric default 0, p_reason text default null, p_refund_method public.payment_method default 'BANK_TRANSFER', p_account_id uuid default null)
returns public.rental_deposits
language plpgsql security definer set search_path = public as $$
declare dep public.rental_deposits; refund numeric; rp public.payments; o public.rental_orders; inv public.invoices;
begin
  perform app.assert_permission('rental.deposits.write', 'finance.payments.write');
  select * into dep from public.rental_deposits where id = p_deposit_id for update;
  if dep.id is null then perform app.not_found('Deposit', p_deposit_id); end if;
  if dep.status <> 'HELD' then raise exception using errcode = 'WE003', message = format('Deposit is %s, not HELD', dep.status); end if;
  if p_retain_amount < 0 or p_retain_amount > dep.amount then raise exception using errcode = '22023', message = 'Retained amount must be between 0 and the deposit amount'; end if;
  select * into o from public.rental_orders where id = dep.order_id;
  -- NEW: what is kept pays the final invoice, so it cannot exceed what is still due on it.
  if p_retain_amount > 0 then
    select * into inv from public.invoices
     where rental_order_id = o.id and kind = 'FINAL' and status in ('ISSUED','PARTIALLY_PAID','PAID')
     order by issued_at desc nulls last limit 1 for update;
    if inv.id is not null then
      if dep.payment_id is null then
        raise exception using errcode = 'WE003', message = format('This deposit has no recorded receipt, so nothing can be applied to invoice %s; refund it in full or record the receipt first', inv.invoice_number);
      end if;
      if p_retain_amount > inv.total - inv.paid_total - inv.credited_total then
        raise exception using errcode = '22023',
          message = format('Invoice %s has only %s %s left to pay: keeping %s of the deposit would charge the customer twice. Keep at most %s and refund the rest.',
            inv.invoice_number, greatest(inv.total - inv.paid_total - inv.credited_total, 0), inv.currency, p_retain_amount, greatest(inv.total - inv.paid_total - inv.credited_total, 0));
      end if;
    end if;
  end if;
  refund := round(dep.amount - p_retain_amount, 3);
  if p_retain_amount > 0 then
    insert into public.deposit_transactions (rental_deposit_id, type, amount, notes, created_by) values (dep.id, 'RETAINED', p_retain_amount, p_reason, auth.uid());
  end if;
  if refund > 0 then
    insert into public.payments (direction, status, method, amount, currency, account_id, customer_id, rental_order_id, rental_deposit_id, reference, notes, recorded_by, created_by)
    values ('OUTBOUND', 'CONFIRMED', p_refund_method, refund, dep.currency, coalesce(p_account_id, (select id from public.financial_accounts where is_default limit 1)), o.customer_id, o.id, dep.id,
            format('Deposit refund %s', o.order_number), p_reason, auth.uid(), auth.uid())
    returning * into rp;
    insert into public.deposit_transactions (rental_deposit_id, type, amount, payment_id, notes, created_by) values (dep.id, 'REFUNDED', refund, rp.id, p_reason, auth.uid());
  end if;
  update public.rental_deposits
  set status = (case when p_retain_amount = 0 then 'REFUNDED' when refund = 0 then 'RETAINED' else 'PARTIALLY_RETAINED' end)::public.deposit_status,
      retained_amount = p_retain_amount, refunded_amount = refund, refund_payment_id = rp.id, settled_at = now(), reason = p_reason, updated_by = auth.uid()
  where id = dep.id returning * into dep;
  update public.rental_orders set deposit_status = dep.status where id = dep.order_id;
  -- NEW: the retained amount is a payment on the issued final invoice (rule 1a); otherwise it waits for the invoice (rule 1b).
  if p_retain_amount > 0 and inv.id is not null then
    perform app.apply_retained_deposit(dep.id, inv.id);
  end if;
  return dep;
end $$;

-- Rule 1b: a retention recorded before the final invoice existed is applied when that invoice is issued.
create or replace function app.apply_retained_deposits_on_issue() returns trigger
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  for d in select id from public.rental_deposits
            where order_id = new.rental_order_id and retained_amount > 0 and status in ('PARTIALLY_RETAINED','RETAINED')
            order by settled_at, created_at loop
    perform app.apply_retained_deposit(d.id, new.id);
  end loop;
  return null;
end $$;
drop trigger if exists trg_apply_retained_deposit on public.invoices;
create trigger trg_apply_retained_deposit after update of status on public.invoices for each row
  when (new.status = 'ISSUED' and old.status = 'DRAFT' and new.kind = 'FINAL' and new.rental_order_id is not null)
  execute function app.apply_retained_deposits_on_issue();

-- ---------------------------------------------------------------------------
-- 2 + 3. Quotations: who creates the order, and expiry
-- ---------------------------------------------------------------------------
-- Same body as 20261103000007_rental.sql; changes are marked NEW.
create or replace function public.record_quotation_acceptance(p_quotation_id uuid, p_accepted_by_name text, p_method public.acceptance_method default 'EMAIL', p_notes text default null)
returns public.rental_quotations
language plpgsql security definer set search_path = public as $$
declare q public.rental_quotations; v_today date := (now() at time zone 'Africa/Tunis')::date;
begin
  perform app.assert_permission('rental.quotations.send');
  -- NEW: an offer whose validity has ended can no longer be accepted.
  select * into q from public.rental_quotations where id = p_quotation_id for update;
  if q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  if q.status in ('SENT','EXPIRED') and q.valid_until is not null and q.valid_until < v_today then
    raise exception using errcode = 'WE003',
      message = format('Quotation %s expired on %s and can no longer be accepted; revise it to send a new version', q.quotation_number, to_char(q.valid_until, 'DD/MM/YYYY'));
  end if;
  update public.rental_quotations
  set status = 'ACCEPTED', accepted_by_name = p_accepted_by_name, acceptance_method = p_method, acceptance_recorded_by = auth.uid(),
      internal_notes = concat_ws(E'\n', internal_notes, p_notes), updated_by = auth.uid()
  where id = p_quotation_id returning * into q;
  if q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  update public.leads l set status = 'WON' from public.rental_requests r where r.id = q.request_id and l.id = r.lead_id and l.status not in ('WON','LOST');
  return q;
end $$;

create or replace function public.create_order_from_quotation(p_quotation_id uuid) returns public.rental_orders
language plpgsql security definer set search_path = public as $$
declare q public.rental_quotations; o public.rental_orders; wh uuid; v_terms text;
begin
  -- NEW: whoever writes quotations may turn an accepted one into an order (the rental manager still confirms it).
  perform app.assert_permission('rental.orders.write', 'rental.quotations.write');
  select * into q from public.rental_quotations where id = p_quotation_id for update;
  if q.id is null then perform app.not_found('Quotation', p_quotation_id); end if;
  if q.status <> 'ACCEPTED' then raise exception using errcode = 'WE003', message = format('Quotation must be ACCEPTED (is %s)', q.status); end if;
  if q.converted_order_id is not null then select * into o from public.rental_orders where id = q.converted_order_id; return o; end if;
  -- NEW: no order from an offer that was accepted after its validity had ended.
  if q.valid_until is not null and (q.accepted_at is null or (q.accepted_at at time zone 'Africa/Tunis')::date > q.valid_until) then
    raise exception using errcode = 'WE003',
      message = format('Quotation %s expired on %s, before it was accepted; it cannot become an order. Revise it to send a new version', q.quotation_number, to_char(q.valid_until, 'DD/MM/YYYY'));
  end if;
  wh := coalesce(q.warehouse_id, (select id from public.warehouses where is_default limit 1));
  v_terms := coalesce(q.payment_terms, (select format('Deposit due within %s days, balance within %s days of invoice', value ->> 'depositDueDays', value ->> 'defaultDueDays') from public.settings where key = 'finance.payment_terms'));
  insert into public.rental_orders (quotation_id, request_id, customer_id, contact_id, status, currency, starts_at, ends_at, warehouse_id, delivery_required, delivery_address,
    deposit_required, deposit_status, payment_terms, terms_and_conditions, notes, internal_notes, owner_id, created_by)
  values (q.id, q.request_id, q.customer_id, q.contact_id, (case when q.deposit_amount > 0 then 'PENDING_PAYMENT' else 'DRAFT' end)::public.rental_order_status, q.currency, q.starts_at, q.ends_at, wh, q.delivery_required, q.delivery_address,
    q.deposit_amount, (case when q.deposit_amount > 0 then 'PENDING' else 'WAIVED' end)::public.deposit_status, v_terms, q.terms_and_conditions, q.notes, q.internal_notes, auth.uid(), auth.uid())
  returning * into o;
  insert into public.rental_order_items (order_id, quotation_item_id, equipment_id, description, quantity, days, daily_rate, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, sort_order, notes)
  select o.id, id, equipment_id, description, quantity, days, daily_rate, unit_price, discount_percent, discount_amount, tax_rate_id, tax_rate_percent, sort_order, notes
  from public.rental_quotation_items where quotation_id = q.id and not is_optional order by sort_order;
  if o.deposit_required > 0 then
    insert into public.rental_deposits (order_id, amount, currency, status, created_by) values (o.id, o.deposit_required, o.currency, 'PENDING', auth.uid());
  end if;
  update public.rental_quotations set converted_order_id = o.id where id = q.id;
  update public.rental_requests set status = 'CONVERTED', converted_order_id = o.id where id = q.request_id;
  select * into o from public.rental_orders where id = o.id;
  return o;
end $$;

-- For the daily job: SENT quotations whose validity has ended become EXPIRED. Returns how many.
create or replace function public.expire_overdue_quotations() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform app.assert_permission('rental.quotations.send');
  update public.rental_quotations set status = 'EXPIRED'
   where status = 'SENT' and valid_until is not null and valid_until < (now() at time zone 'Africa/Tunis')::date;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.expire_overdue_quotations() from public, anon;
grant execute on function public.expire_overdue_quotations() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Repair of bulk units damaged on return
-- ---------------------------------------------------------------------------
-- Bulk units of an item that are off the shelf (damaged on return) and not yet under an in-progress maintenance.
create or replace function public.bulk_units_awaiting_repair(p_equipment_id uuid, p_warehouse_id uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare v_off int; v_busy int;
begin
  perform app.assert_permission('inventory.stock.read', 'inventory.maintenance.read', 'inventory.maintenance.write');
  if (select tracking_type from public.equipment where id = p_equipment_id) is distinct from 'BULK' then return 0; end if;
  select coalesce(sum(case movement_type when 'MAINTENANCE_OUT' then quantity else -quantity end), 0) into v_off
    from public.inventory_movements
   where equipment_id = p_equipment_id and warehouse_id = p_warehouse_id and asset_id is null and movement_type in ('MAINTENANCE_OUT','MAINTENANCE_IN');
  select coalesce(sum(quantity), 0) into v_busy
    from public.equipment_maintenance_records
   where equipment_id = p_equipment_id and warehouse_id = p_warehouse_id and asset_id is null and status = 'IN_PROGRESS';
  return greatest(0, v_off - v_busy);
end $$;
revoke execute on function public.bulk_units_awaiting_repair(uuid, uuid) from public, anon;
grant execute on function public.bulk_units_awaiting_repair(uuid, uuid) to authenticated, service_role;

-- Same bodies as 20261210000022_rental_fixes.sql; the bulk repair rule is marked NEW.
create or replace function public.start_maintenance(p_id uuid) returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare m public.equipment_maintenance_records; v_asset_status public.asset_status; v_from_pool int := 0;
begin
  perform app.assert_permission('inventory.maintenance.write');
  select * into m from public.equipment_maintenance_records where id = p_id for update;
  if m.id is null then perform app.not_found('Maintenance', p_id); end if;
  if m.status <> 'SCHEDULED' then raise exception using errcode = 'WE003', message = format('Maintenance is %s', m.status); end if;
  if m.asset_id is not null then
    select status into v_asset_status from public.inventory_assets where id = m.asset_id for update;
  end if;
  if v_asset_status = 'DAMAGED' then
    -- Damaged on return: return_allocation() already recorded the MAINTENANCE_OUT for this unit.
    update public.inventory_assets set status = 'IN_MAINTENANCE' where id = m.asset_id;
  else
    -- NEW: a repair of bulk units first takes the units that a damaged return already took off the shelf.
    if m.asset_id is null and m.kind = 'REPAIR' then
      perform 1 from public.inventory_balances where equipment_id = m.equipment_id and warehouse_id = m.warehouse_id for update;
      v_from_pool := least(m.quantity, public.bulk_units_awaiting_repair(m.equipment_id, m.warehouse_id));
    end if;
    if m.quantity - v_from_pool > 0 then
      insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, created_by)
      values (m.equipment_id, m.warehouse_id, m.asset_id, 'MAINTENANCE_OUT', m.quantity - v_from_pool, 'MAINTENANCE', m.id, auth.uid());
    end if;
  end if;
  update public.equipment_maintenance_records set status = 'IN_PROGRESS', started_at = now(), updated_by = auth.uid() where id = m.id returning * into m;
  return m;
end $$;

create or replace function public.complete_maintenance(p_id uuid, p_outcome text default null, p_cost numeric default null, p_condition public.asset_condition default null)
returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare m public.equipment_maintenance_records; v_asset_status public.asset_status; v_back int := 0;
begin
  perform app.assert_permission('inventory.maintenance.write');
  select * into m from public.equipment_maintenance_records where id = p_id for update;
  if m.id is null then perform app.not_found('Maintenance', p_id); end if;
  if m.status not in ('SCHEDULED','IN_PROGRESS') then raise exception using errcode = 'WE003', message = format('Maintenance is %s', m.status); end if;
  if m.asset_id is not null then
    select status into v_asset_status from public.inventory_assets where id = m.asset_id for update;
  end if;
  -- The unit comes back on hand when it was taken off the shelf: by start_maintenance(), or earlier by a damaged return.
  if m.status = 'IN_PROGRESS' or v_asset_status = 'DAMAGED' then
    v_back := m.quantity;
  elsif m.asset_id is null and m.kind = 'REPAIR' then
    -- NEW: a bulk repair completed without having been started brings back what it can take from the damaged units.
    perform 1 from public.inventory_balances where equipment_id = m.equipment_id and warehouse_id = m.warehouse_id for update;
    v_back := least(m.quantity, public.bulk_units_awaiting_repair(m.equipment_id, m.warehouse_id));
  end if;
  if v_back > 0 then
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, created_by)
    values (m.equipment_id, m.warehouse_id, m.asset_id, 'MAINTENANCE_IN', v_back, 'MAINTENANCE', m.id, auth.uid());
  end if;
  if m.asset_id is not null then
    update public.inventory_assets set status = 'IN_STOCK', condition = coalesce(p_condition, condition), last_inspection_at = now() where id = m.asset_id;
  end if;
  update public.equipment_maintenance_records
  set status = 'COMPLETED', completed_at = now(), outcome = p_outcome, cost = coalesce(p_cost, cost), updated_by = auth.uid()
  where id = m.id returning * into m;
  if m.reservation_id is not null then
    update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = 'Maintenance completed' where id = m.reservation_id and status in ('HELD','CONFIRMED');
  end if;
  return m;
end $$;

-- create or replace keeps the existing privileges of the replaced functions (execute for authenticated and service_role only).
