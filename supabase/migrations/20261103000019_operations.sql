-- ============================================================================
-- 0019 OPERATIONS — module additions (additive only)
--
-- 1. Fix: app.guard_po_items() rejected every UPDATE on a non-DRAFT purchase
--    order whose received_quantity did not change. transition_purchase_order
--    (…,'RECEIVED') updates *all* lines (received_quantity = quantity), so an
--    order whose lines had already been fully received in a partial receipt
--    failed with WE004 "lines are frozen" and could never reach RECEIVED.
--    The guard now freezes the commercial columns only: once the order is
--    CONFIRMED / PARTIALLY_RECEIVED / RECEIVED, an update that leaves them
--    unchanged (i.e. only touches received_quantity) is allowed.
-- 2. receive_purchase_order(id, lines): atomic per-line goods receipt
--    (received_quantity per line → PARTIALLY_RECEIVED, or RECEIVED when every
--    line is complete, which fulfils the linked supplier requirement).
-- ============================================================================

create or replace function app.guard_po_items() returns trigger
language plpgsql as $$
declare st public.purchase_order_status;
begin
  select status into st from public.purchase_orders where id = coalesce(new.purchase_order_id, old.purchase_order_id);
  if st = 'DRAFT' then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' and st in ('CONFIRMED','PARTIALLY_RECEIVED','RECEIVED')
     and new.purchase_order_id = old.purchase_order_id
     and new.description = old.description and new.category = old.category and new.unit = old.unit
     and new.quantity = old.quantity and new.unit_cost = old.unit_cost
     and new.discount_percent = old.discount_percent and new.discount_amount = old.discount_amount
     and new.tax_rate_id is not distinct from old.tax_rate_id and new.tax_rate_percent = old.tax_rate_percent then
    if new.received_quantity < 0 then
      raise exception using errcode = '22023', message = 'Received quantity cannot be negative';
    end if;
    return new;
  end if;
  raise exception using errcode = 'WE004', message = format('Purchase order is %s; lines are frozen', st);
end $$;

create or replace function public.receive_purchase_order(p_id uuid, p_lines jsonb default null) returns public.purchase_orders
language plpgsql security definer set search_path = public as $$
declare po public.purchase_orders; l jsonb; q numeric; it public.purchase_order_items; complete boolean; any_received boolean;
begin
  perform app.assert_permission('procurement.orders.write');
  select * into po from public.purchase_orders where id = p_id for update;
  if po.id is null then perform app.not_found('Purchase order', p_id); end if;
  if po.status not in ('CONFIRMED','PARTIALLY_RECEIVED') then
    raise exception using errcode = 'WE003', message = format('Purchase order is %s; only confirmed orders can be received', po.status);
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    return public.transition_purchase_order(p_id, 'RECEIVED');
  end if;
  for l in select value from jsonb_array_elements(p_lines) loop
    q := (l->>'receivedQuantity')::numeric;
    select * into it from public.purchase_order_items where id = (l->>'itemId')::uuid and purchase_order_id = p_id;
    if it.id is null then perform app.not_found('Purchase order line', (l->>'itemId')::uuid); end if;
    if q is null or q < 0 or q > it.quantity then
      raise exception using errcode = '22023', message = format('Received quantity for "%s" must be between 0 and %s', it.description, it.quantity);
    end if;
    if q <> it.received_quantity then
      update public.purchase_order_items set received_quantity = q where id = it.id;
    end if;
  end loop;
  select coalesce(bool_and(received_quantity >= quantity), false), coalesce(bool_or(received_quantity > 0), false)
    into complete, any_received from public.purchase_order_items where purchase_order_id = p_id;
  if complete then return public.transition_purchase_order(p_id, 'RECEIVED'); end if;
  if any_received and po.status = 'CONFIRMED' then
    update public.purchase_orders set status = 'PARTIALLY_RECEIVED', updated_by = auth.uid() where id = p_id returning * into po;
  else
    select * into po from public.purchase_orders where id = p_id;
  end if;
  return po;
end $$;

revoke execute on function public.receive_purchase_order(uuid, jsonb) from public, anon;
grant execute on function public.receive_purchase_order(uuid, jsonb) to authenticated, service_role;
