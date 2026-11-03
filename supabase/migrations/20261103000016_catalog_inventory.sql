-- ============================================================================
-- 0016 CATALOG & INVENTORY — additive fixes found while building the module.
--
-- 1. inventory_transfers.transfer_number had no generator: number it on insert
--    (gap-free per year, prefix TRF) so the API never invents numbers.
-- 2. schedule_maintenance() delegated to reserve_inventory(), which asserts
--    inventory.reservations.write / rental / events permissions. Roles that own
--    maintenance (technical_manager: inventory.maintenance.write only) could
--    therefore never schedule. The function now performs the same row-locked
--    peak check itself, under the maintenance permission. Signature unchanged.
-- ============================================================================

create or replace function app.number_inventory_transfer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.transfer_number is null or new.transfer_number = '' then
    new.transfer_number := app.next_document_number('transfer', 'TRF');
  end if;
  return new;
end $$;
drop trigger if exists trg_number on public.inventory_transfers;
create trigger trg_number before insert on public.inventory_transfers for each row execute function app.number_inventory_transfer();

create or replace function public.schedule_maintenance(
  p_equipment_id uuid, p_warehouse_id uuid, p_period tstzrange, p_kind public.maintenance_kind default 'PREVENTIVE',
  p_asset_id uuid default null, p_quantity int default 1, p_description text default null, p_supplier_id uuid default null
) returns public.equipment_maintenance_records
language plpgsql security definer set search_path = public as $$
declare
  m public.equipment_maintenance_records;
  r public.inventory_reservations;
  v_eq public.equipment;
  v_period tstzrange := tstzrange(lower(p_period), upper(p_period), '[)');
  v_qty int := coalesce(p_quantity, 1);
  v_total int; v_peak int;
begin
  perform app.assert_permission('inventory.maintenance.write');
  if v_qty <= 0 then raise exception using errcode = '22023', message = 'quantity must be positive'; end if;
  if lower(v_period) >= upper(v_period) then raise exception using errcode = '22023', message = 'period end must be after start'; end if;

  select * into v_eq from public.equipment where id = p_equipment_id;
  if v_eq.id is null then perform app.not_found('Equipment', p_equipment_id); end if;
  if p_asset_id is not null then
    if v_eq.tracking_type <> 'SERIALIZED' then raise exception using errcode = '22023', message = 'asset_id only applies to serialized equipment'; end if;
    if v_qty <> 1 then raise exception using errcode = '22023', message = 'asset maintenance has quantity 1'; end if;
    perform 1 from public.inventory_assets a where a.id = p_asset_id and a.equipment_id = p_equipment_id and a.warehouse_id = p_warehouse_id and a.status not in ('LOST','RETIRED');
    if not found then raise exception using errcode = 'WE002', message = 'Asset does not belong to this equipment/warehouse or is retired'; end if;
  end if;

  -- Same serialisation as reserve_inventory(): lock the stock line, then check peak usage.
  insert into public.inventory_balances (equipment_id, warehouse_id) values (p_equipment_id, p_warehouse_id) on conflict do nothing;
  select quantity_total into v_total from public.inventory_balances
   where equipment_id = p_equipment_id and warehouse_id = p_warehouse_id for update;
  v_peak := app.peak_committed(p_equipment_id, p_warehouse_id, v_period);
  if v_total - v_peak < v_qty then
    raise exception using errcode = 'WE001',
      message = format('Insufficient stock to block %s unit(s) of %s for maintenance: available %s (owned %s, committed %s)', v_qty, v_eq.name, greatest(0, v_total - v_peak), v_total, v_peak);
  end if;

  insert into public.equipment_maintenance_records (equipment_id, asset_id, warehouse_id, quantity, kind, scheduled_period, description, supplier_id, created_by)
  values (p_equipment_id, p_asset_id, p_warehouse_id, v_qty, p_kind, v_period, p_description, p_supplier_id, auth.uid())
  returning * into m;

  begin
    -- One reservation row (asset-bound rows have quantity 1 by construction).
    insert into public.inventory_reservations (equipment_id, warehouse_id, asset_id, quantity, period, status, source_type, source_id, notes, created_by)
    values (p_equipment_id, p_warehouse_id, p_asset_id, v_qty, v_period, 'CONFIRMED', 'MAINTENANCE', m.id, 'Maintenance block', auth.uid())
    returning * into r;
  exception when exclusion_violation then
    raise exception using errcode = 'WE002', message = 'Asset is already committed for an overlapping period';
  end;

  update public.equipment_maintenance_records set reservation_id = r.id where id = m.id returning * into m;
  return m;
end $$;
revoke execute on function public.schedule_maintenance(uuid,uuid,tstzrange,public.maintenance_kind,uuid,int,text,uuid) from public, anon;
grant execute on function public.schedule_maintenance(uuid,uuid,tstzrange,public.maintenance_kind,uuid,int,text,uuid) to authenticated, service_role;
