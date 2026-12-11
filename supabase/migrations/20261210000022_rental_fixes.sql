-- ============================================================================
-- 0022 RENTAL FIXES found by the rental lifecycle simulation
-- (apps/admin/tests/e2e/lifecycle/rental-lifecycle.spec.ts). Function bodies only: no table, column,
-- type or signature changes, so the generated TypeScript types are unaffected.
--
-- 1. Repair of a unit damaged on return lost one unit of stock for good.
--    return_allocation() takes a damaged unit off the shelf (RETURN then MAINTENANCE_OUT) and marks the
--    asset DAMAGED. start_maintenance() then recorded a second MAINTENANCE_OUT for the same unit and
--    complete_maintenance() a single MAINTENANCE_IN: after the repair the asset was IN_STOCK again but
--    quantity_on_hand stayed one below the number of units really on the shelf (and start failed with
--    "would make stock negative" when nothing else was on hand). A DAMAGED asset is already off the shelf:
--    starting its maintenance now only changes the asset status, and completing a maintenance that was
--    never started on a DAMAGED asset brings the unit back as well.
--
-- 2. Closing an order left its stock blocked until the end of the booked period.
--    transition_rental_order(…,'COMPLETED') released HELD/CONFIRMED reservations only. Reservations that
--    had been checked out stay FULFILLED and app.peak_committed() counts them for their whole period, so
--    equipment returned early (inspected, back on hand, order closed) could not be booked again before the
--    original end date. On completion the fulfilled reservations now end at the moment of completion
--    (or are released when the booked period has not even started).
--
-- 3. Cancelling an order during preparation, after part of it had been checked out, left those units
--    out of stock for ever: the order was CANCELLED, the allocations stayed CHECKED_OUT, the assets
--    CHECKED_OUT, and a cancelled order cannot be returned. The picked units never left the warehouse
--    (cancellation is impossible after dispatch), so cancelling now puts them back on hand.
--
-- 4. plan_delivery() failed for every rental order (enum cast missing on rental_deliveries.kind).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Maintenance of a unit that is already off the shelf for damage
-- ---------------------------------------------------------------------------
create or replace function public.start_maintenance(p_id uuid) returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare m public.equipment_maintenance_records; v_asset_status public.asset_status;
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
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, created_by)
    values (m.equipment_id, m.warehouse_id, m.asset_id, 'MAINTENANCE_OUT', m.quantity, 'MAINTENANCE', m.id, auth.uid());
  end if;
  update public.equipment_maintenance_records set status = 'IN_PROGRESS', started_at = now(), updated_by = auth.uid() where id = m.id returning * into m;
  return m;
end $$;

create or replace function public.complete_maintenance(p_id uuid, p_outcome text default null, p_cost numeric default null, p_condition public.asset_condition default null)
returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare m public.equipment_maintenance_records; v_asset_status public.asset_status;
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
    insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, created_by)
    values (m.equipment_id, m.warehouse_id, m.asset_id, 'MAINTENANCE_IN', m.quantity, 'MAINTENANCE', m.id, auth.uid());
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

-- ---------------------------------------------------------------------------
-- 2 + 3. Order transitions: completion frees the stock, cancellation puts picked units back
-- (same body as 20261103000007_rental.sql; changes are marked NEW)
-- ---------------------------------------------------------------------------
create or replace function public.transition_rental_order(p_order_id uuid, p_status public.rental_order_status, p_reason text default null) returns public.rental_orders
language plpgsql security definer set search_path = public as $$
declare o public.rental_orders; n_out int; n_ret int; al record;
begin
  select * into o from public.rental_orders where id = p_order_id for update;
  if o.id is null then perform app.not_found('Rental order', p_order_id); end if;
  case p_status
    when 'CANCELLED' then
      perform app.assert_permission('rental.orders.cancel');
      -- NEW: units already picked for an order that is cancelled before dispatch go back on the shelf.
      if o.status in ('CONFIRMED','PREPARING') then
        for al in
          select a.id, a.asset_id, a.quantity - a.quantity_returned as qty, r.id as reservation_id, r.equipment_id, r.warehouse_id
          from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id
          where r.source_type = 'RENTAL_ORDER' and r.source_id = o.id and a.status = 'CHECKED_OUT'
        loop
          if al.qty > 0 then
            insert into public.inventory_movements (equipment_id, warehouse_id, asset_id, movement_type, quantity, reference_type, reference_id, reason, created_by)
            values (al.equipment_id, al.warehouse_id, al.asset_id, 'RETURN', al.qty, 'ALLOCATION', al.id, 'Order cancelled before dispatch', auth.uid());
          end if;
          update public.inventory_allocations set status = 'CANCELLED' where id = al.id;
          update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = coalesce(p_reason, 'Order cancelled'), updated_by = auth.uid()
           where id = al.reservation_id and status = 'FULFILLED';
        end loop;
        update public.equipment_checkouts set status = 'CANCELLED', updated_by = auth.uid()
         where source_type = 'RENTAL_ORDER' and source_id = o.id and status in ('DRAFT','PICKING');
      end if;
      perform public.release_reservations('RENTAL_ORDER', o.id, coalesce(p_reason, 'Order cancelled'));
      update public.rental_orders set status = 'CANCELLED', cancellation_reason = p_reason, updated_by = auth.uid() where id = o.id returning * into o;
    when 'CONFIRMED' then
      return public.confirm_rental_order(o.id);
    when 'PREPARING' then
      perform app.assert_permission('rental.orders.dispatch');
      perform public.open_checkout('RENTAL_ORDER', o.id, o.warehouse_id, o.starts_at, o.order_number);
      update public.rental_orders set status = 'PREPARING', updated_by = auth.uid() where id = o.id returning * into o;
    when 'DISPATCHED' then
      perform app.assert_permission('rental.orders.dispatch');
      select coalesce(sum(a.quantity), 0) into n_out from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id
       where r.source_type = 'RENTAL_ORDER' and r.source_id = o.id and a.status in ('CHECKED_OUT','RETURNED');
      if n_out = 0 then raise exception using errcode = 'WE003', message = 'Nothing has been checked out yet'; end if;
      update public.equipment_checkouts set status = 'COMPLETED', checked_out_at = coalesce(checked_out_at, now()), checked_out_by = coalesce(checked_out_by, auth.uid())
       where source_type = 'RENTAL_ORDER' and source_id = o.id and status in ('DRAFT','PICKING');
      update public.rental_order_items i set dispatched_quantity = coalesce((select sum(a.quantity) from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id where r.source_line_id = i.id and a.status in ('CHECKED_OUT','RETURNED')), 0)
       where i.order_id = o.id;
      update public.rental_orders set status = 'DISPATCHED', updated_by = auth.uid() where id = o.id returning * into o;
    when 'ACTIVE' then
      perform app.assert_permission('rental.orders.dispatch', 'rental.orders.write');
      update public.rental_orders set status = 'ACTIVE', updated_by = auth.uid() where id = o.id returning * into o;
    when 'RETURN_PENDING' then
      perform app.assert_permission('rental.orders.return');
      update public.rental_orders set status = 'RETURN_PENDING', updated_by = auth.uid() where id = o.id returning * into o;
    when 'COMPLETED' then
      perform app.assert_permission('rental.orders.return', 'rental.orders.write');
      select count(*) into n_ret from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id
       where r.source_type = 'RENTAL_ORDER' and r.source_id = o.id and a.status = 'CHECKED_OUT';
      if n_ret > 0 then raise exception using errcode = 'WE003', message = format('%s allocation(s) are still checked out', n_ret); end if;
      update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = 'Order completed'
       where source_type = 'RENTAL_ORDER' and source_id = o.id and status in ('HELD','CONFIRMED');
      -- NEW: everything is back, so fulfilled reservations stop committing stock for the rest of the booked period.
      update public.inventory_reservations set period = tstzrange(lower(period), now(), '[)'), updated_by = auth.uid()
       where source_type = 'RENTAL_ORDER' and source_id = o.id and status = 'FULFILLED' and lower(period) < now() and upper(period) > now();
      update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = 'Returned before the booked period started', updated_by = auth.uid()
       where source_type = 'RENTAL_ORDER' and source_id = o.id and status = 'FULFILLED' and lower(period) >= now();
      update public.equipment_returns set status = 'CLOSED' where source_type = 'RENTAL_ORDER' and source_id = o.id and status <> 'CLOSED';
      update public.rental_returns set status = 'CLOSED' where order_id = o.id and status <> 'CLOSED';
      update public.rental_orders set status = 'COMPLETED', updated_by = auth.uid() where id = o.id returning * into o;
    else
      perform app.assert_permission('rental.orders.write');
      update public.rental_orders set status = p_status, updated_by = auth.uid() where id = o.id returning * into o;
  end case;
  return o;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Planning a delivery for a rental order always failed
-- plan_delivery() inserted a text CASE expression into rental_deliveries.kind (enum rental_delivery_kind):
-- "column "kind" is of type rental_delivery_kind but expression is of type text" (42804 → HTTP 500 on
-- POST /api/v1/logistics/deliveries with rentalOrderId). No delivery could be planned from a rental order;
-- deliveries of event projects were not affected. Same body as 20261103000011_logistics.sql with the cast.
-- ---------------------------------------------------------------------------
create or replace function public.plan_delivery(
  p_kind public.delivery_kind, p_window tstzrange, p_rental_order_id uuid default null, p_event_project_id uuid default null,
  p_vehicle_id uuid default null, p_driver_id uuid default null, p_address jsonb default null, p_contact_name text default null, p_contact_phone text default null, p_notes text default null
) returns public.deliveries
language plpgsql security definer set search_path = public as $$
declare d public.deliveries; wh uuid; o public.rental_orders; p public.event_projects;
begin
  perform app.assert_permission('logistics.deliveries.write');
  if p_rental_order_id is null and p_event_project_id is null then raise exception using errcode = '22023', message = 'A rental order or an event project is required'; end if;
  if p_rental_order_id is not null then select * into o from public.rental_orders where id = p_rental_order_id; wh := o.warehouse_id; end if;
  if p_event_project_id is not null then select * into p from public.event_projects where id = p_event_project_id; wh := coalesce(p.warehouse_id, wh); end if;
  begin
    insert into public.deliveries (kind, rental_order_id, event_project_id, warehouse_id, vehicle_id, driver_id, scheduled_window, address, contact_name, contact_phone, notes, created_by)
    values (p_kind, p_rental_order_id, p_event_project_id, wh, p_vehicle_id, p_driver_id, tstzrange(lower(p_window), upper(p_window), '[)'),
      coalesce(p_address, o.delivery_address, p.venue_address), p_contact_name, p_contact_phone, p_notes, auth.uid())
    returning * into d;
  exception when exclusion_violation then
    raise exception using errcode = 'WE005', message = 'Vehicle or driver is already scheduled for an overlapping window';
  end;
  if p_rental_order_id is not null then
    insert into public.delivery_items (delivery_id, equipment_id, quantity)
    select d.id, equipment_id, ceil(quantity)::int from public.rental_order_items where order_id = p_rental_order_id and equipment_id is not null;
    insert into public.rental_deliveries (order_id, kind, delivery_id, scheduled_at, address, contact_name, contact_phone, created_by)
    values (p_rental_order_id, (case p_kind when 'PICKUP' then 'RETURN_PICKUP' else 'DELIVERY' end)::public.rental_delivery_kind, d.id, lower(p_window), d.address, p_contact_name, p_contact_phone, auth.uid());
  elsif p_event_project_id is not null then
    insert into public.delivery_items (delivery_id, equipment_id, quantity)
    select d.id, equipment_id, quantity from public.event_equipment_requirements where project_id = p_event_project_id and status <> 'CANCELLED';
  end if;
  insert into public.delivery_checklists (delivery_id, stage, label, sort_order) values
    (d.id, 'LOADING', 'All items counted against the pick list', 1), (d.id, 'LOADING', 'Fragile items secured and padded', 2), (d.id, 'DEPARTURE', 'Delivery note and documents on board', 3),
    (d.id, 'ARRIVAL', 'Items unloaded and counted with the customer', 4), (d.id, 'HANDOVER', 'Delivery note signed / photo proof taken', 5), (d.id, 'RETURN', 'Vehicle unloaded at warehouse', 6);
  return d;
end $$;

-- create or replace keeps the existing privileges (execute for authenticated and service_role only).
