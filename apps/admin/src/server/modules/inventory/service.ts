import "server-only";
import type { TablesInsert, TablesUpdate, TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import { tunisDayEndUtc, tunisDayStartUtc } from "@wiievent/shared/dates";
import { inventory } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { parseTstzRange, toCsv, toTstzRange } from "@/components/catalog/utils";
import { checked, checkedRow } from "../catalog/service";

type Db = TypedSupabaseClient;
const num = (v: string | null | undefined) => (v === null || v === undefined ? null : Number(v));

/* ───────────────────────── Warehouses ───────────────────────── */

const WAREHOUSE_COLUMNS = "id,code,name,address_line1,address_line2,city,region,postal_code,country,phone,latitude,longitude,is_default,is_active,notes,created_at,updated_at";
const LOCATION_COLUMNS = "id,warehouse_id,parent_id,code,name,kind,is_active,created_at";

export async function listWarehouses(db: Db, q: z.output<typeof inventory.listWarehousesQuery> = {}) {
  let query = db.from("warehouses").select(`${WAREHOUSE_COLUMNS},warehouse_locations(${LOCATION_COLUMNS})`).order("is_default", { ascending: false }).order("code");
  if (q.active) query = query.eq("is_active", q.active === "true");
  const rows = checked(await query) ?? [];
  return rows.map((w) => ({ ...w, warehouse_locations: [...(w.warehouse_locations ?? [])].sort((a, b) => a.code.localeCompare(b.code)) }));
}

export async function getWarehouse(db: Db, id: string) {
  const w = checked(await db.from("warehouses").select(`${WAREHOUSE_COLUMNS},warehouse_locations(${LOCATION_COLUMNS})`).eq("id", id).maybeSingle());
  if (!w) throw errors.notFound("Warehouse", id);
  return w;
}

async function clearDefaultWarehouse(db: Db, exceptId?: string) {
  let q = db.from("warehouses").update({ is_default: false }).eq("is_default", true);
  if (exceptId) q = q.neq("id", exceptId);
  checked(await q);
}

export async function createWarehouse(db: Db, input: z.output<typeof inventory.createWarehouse>) {
  if (input.isDefault) await clearDefaultWarehouse(db);
  const row: TablesInsert<"warehouses"> = {
    code: input.code, name: input.name, address_line1: input.addressLine1 ?? null, address_line2: input.addressLine2 ?? null, city: input.city ?? null, region: input.region ?? null,
    postal_code: input.postalCode ?? null, country: input.country, phone: input.phone ?? null, latitude: input.latitude ?? null, longitude: input.longitude ?? null,
    is_default: input.isDefault, is_active: input.isActive, notes: input.notes ?? null,
  };
  const data = checkedRow(await db.from("warehouses").insert(row).select("id").single());
  return getWarehouse(db, data.id);
}

export async function updateWarehouse(db: Db, id: string, input: z.output<typeof inventory.updateWarehouse>) {
  if (input.isDefault) await clearDefaultWarehouse(db, id);
  if (input.isActive === false) {
    const w = checked(await db.from("warehouses").select("is_default").eq("id", id).maybeSingle());
    if (w?.is_default && input.isDefault !== false) throw errors.conflict("The default warehouse cannot be deactivated; make another warehouse default first");
  }
  const patch: TablesUpdate<"warehouses"> = {};
  if (input.code !== undefined) patch.code = input.code;
  if (input.name !== undefined) patch.name = input.name;
  if (input.addressLine1 !== undefined) patch.address_line1 = input.addressLine1;
  if (input.addressLine2 !== undefined) patch.address_line2 = input.addressLine2;
  if (input.city !== undefined) patch.city = input.city;
  if (input.region !== undefined) patch.region = input.region;
  if (input.postalCode !== undefined) patch.postal_code = input.postalCode;
  if (input.country !== undefined) patch.country = input.country;
  if (input.phone !== undefined) patch.phone = input.phone;
  if (input.latitude !== undefined) patch.latitude = input.latitude;
  if (input.longitude !== undefined) patch.longitude = input.longitude;
  if (input.isDefault !== undefined) patch.is_default = input.isDefault;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (input.notes !== undefined) patch.notes = input.notes;
  const data = checked(await db.from("warehouses").update(patch).eq("id", id).select("id").maybeSingle());
  if (!data) throw errors.notFound("Warehouse", id);
  return getWarehouse(db, id);
}

export async function listLocations(db: Db, warehouseId: string) {
  return checked(await db.from("warehouse_locations").select(LOCATION_COLUMNS).eq("warehouse_id", warehouseId).order("code")) ?? [];
}

export async function createLocation(db: Db, warehouseId: string, input: z.output<typeof inventory.createLocation>) {
  return checked(await db.from("warehouse_locations").insert({
    warehouse_id: warehouseId, code: input.code, name: input.name ?? null, kind: input.kind, parent_id: input.parentId ?? null, is_active: input.isActive,
  }).select(LOCATION_COLUMNS).single());
}

export async function updateLocation(db: Db, warehouseId: string, locationId: string, input: z.output<typeof inventory.updateLocation>) {
  if (input.parentId && input.parentId === locationId) throw errors.validation("A location cannot be its own parent");
  const patch: TablesUpdate<"warehouse_locations"> = {};
  if (input.code !== undefined) patch.code = input.code;
  if (input.name !== undefined) patch.name = input.name;
  if (input.kind !== undefined) patch.kind = input.kind;
  if (input.parentId !== undefined) patch.parent_id = input.parentId;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  const data = checked(await db.from("warehouse_locations").update(patch).eq("id", locationId).eq("warehouse_id", warehouseId).select(LOCATION_COLUMNS).maybeSingle());
  if (!data) throw errors.notFound("Location", locationId);
  return data;
}

export async function deleteLocation(db: Db, warehouseId: string, locationId: string) {
  const data = checked(await db.from("warehouse_locations").delete().eq("id", locationId).eq("warehouse_id", warehouseId).select("id"));
  if (!data?.length) throw errors.notFound("Location", locationId);
  return { deleted: true, id: locationId };
}

/* ───────────────────────── Balances ───────────────────────── */

export async function listBalances(db: Db, q: z.output<typeof inventory.listBalancesQuery>) {
  let query = db.from("inventory_balances").select(
    "equipment_id,warehouse_id,quantity_total,quantity_on_hand,updated_at,equipment!inner(id,sku,name,unit,tracking_type,category_id,is_active,category:equipment_categories(id,name)),warehouse:warehouses!inner(id,code,name)",
    { count: "exact" },
  );
  if (q.q) query = query.or(`name.ilike.%${q.q}%,sku.ilike.%${q.q}%`, { referencedTable: "equipment" });
  if (q.categoryId) query = query.eq("equipment.category_id", q.categoryId);
  if (q.warehouseId) query = query.eq("warehouse_id", q.warehouseId);
  if (q.equipmentId) query = query.eq("equipment_id", q.equipmentId);
  if (q.stock === "out") query = query.eq("quantity_on_hand", 0);
  if (q.stock === "low") query = query.lte("quantity_on_hand", inventory.LOW_STOCK_THRESHOLD);
  query = applyPage(query, q, ["quantity_total", "quantity_on_hand", "updated_at"], "updated_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated((data ?? []).map((b) => ({ ...b, quantity_out: b.quantity_total - b.quantity_on_hand })), count ?? 0, q);
}

/* ───────────────────────── Movements ───────────────────────── */

const MOVEMENT_SELECT = "id,equipment_id,warehouse_id,asset_id,movement_type,quantity,counterpart_warehouse_id,reference_type,reference_id,unit_cost,reason,occurred_at,created_by,created_at,equipment(id,sku,name,unit),warehouse:warehouses!inventory_movements_warehouse_id_fkey(id,code,name),counterpart:warehouses!inventory_movements_counterpart_warehouse_id_fkey(id,code,name),asset:inventory_assets(id,asset_tag)";

function movementQuery(db: Db, q: Omit<z.output<typeof inventory.listMovementsQuery>, "page" | "pageSize" | "order" | "format">, count: boolean) {
  let query = db.from("inventory_movements").select(MOVEMENT_SELECT, count ? { count: "exact" } : undefined);
  if (q.movementType) query = query.eq("movement_type", q.movementType);
  if (q.warehouseId) query = query.eq("warehouse_id", q.warehouseId);
  if (q.equipmentId) query = query.eq("equipment_id", q.equipmentId);
  if (q.assetId) query = query.eq("asset_id", q.assetId);
  if (q.from) query = query.gte("occurred_at", tunisDayStartUtc(q.from));
  if (q.to) query = query.lt("occurred_at", tunisDayEndUtc(q.to));
  if (q.q) query = query.or(`reason.ilike.%${q.q}%,reference_type.ilike.%${q.q}%`);
  return query;
}

export async function listMovements(db: Db, q: z.output<typeof inventory.listMovementsQuery>) {
  const query = applyPage(movementQuery(db, q, true), q, ["occurred_at", "created_at", "quantity", "movement_type"], "occurred_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export const CSV_EXPORT_LIMIT = 10_000;

export async function movementsCsv(db: Db, q: z.output<typeof inventory.listMovementsQuery>): Promise<{ csv: string; rows: number }> {
  const rows = checked(await movementQuery(db, q, false).order("occurred_at", { ascending: false }).limit(CSV_EXPORT_LIMIT)) ?? [];
  const csv = toCsv(
    ["occurred_at", "movement_type", "sku", "equipment", "warehouse", "counterpart_warehouse", "asset_tag", "quantity", "unit_cost", "reference_type", "reference_id", "reason", "movement_id"],
    rows.map((m) => [m.occurred_at, m.movement_type, m.equipment?.sku, m.equipment?.name, m.warehouse?.code, m.counterpart?.code, m.asset?.asset_tag, m.quantity, m.unit_cost, m.reference_type, m.reference_id, m.reason, m.id]),
  );
  return { csv, rows: rows.length };
}

/**
 * Manual receipts, adjustments and write-offs (record_inventory_movement).
 * Serialized items enter stock by registering assets and leave by writing off a specific asset.
 */
export async function recordMovement(db: Db, input: z.output<typeof inventory.recordMovement>) {
  const eq = checked(await db.from("equipment").select("id,name,tracking_type").eq("id", input.equipmentId).maybeSingle());
  if (!eq) throw errors.notFound("Equipment", input.equipmentId);
  if (eq.tracking_type === "SERIALIZED") {
    if (input.movementType !== "WRITE_OFF") throw errors.validation(`${eq.name} is serialized: register assets to add stock, write off a specific asset to remove it`);
    if (!input.assetId || input.quantity !== 1) throw errors.validation("Serialized write-offs need an asset and quantity 1");
  } else if (input.assetId) {
    throw errors.validation("Assets only apply to serialized equipment");
  }
  if (input.assetId) {
    const a = checked(await db.from("inventory_assets").select("id,equipment_id,warehouse_id,status").eq("id", input.assetId).maybeSingle());
    if (!a || a.equipment_id !== input.equipmentId || a.warehouse_id !== input.warehouseId) throw errors.validation("Asset does not belong to this equipment and warehouse");
    if (a.status !== "IN_STOCK" && a.status !== "DAMAGED") throw errors.conflict(`Asset is ${a.status}; only assets in the warehouse can be written off`);
  }
  return checked(await db.rpc("record_inventory_movement", {
    p_equipment_id: input.equipmentId, p_warehouse_id: input.warehouseId, p_movement_type: input.movementType, p_quantity: input.quantity,
    p_asset_id: input.assetId, p_reference_type: input.referenceType, p_reference_id: input.referenceId, p_unit_cost: input.unitCost != null ? Number(input.unitCost) : undefined,
    p_reason: input.reason, p_occurred_at: input.occurredAt,
  }));
}

/* ───────────────────────── Assets ───────────────────────── */

const ASSET_SELECT = "id,equipment_id,warehouse_id,location_id,asset_tag,serial_number,status,condition,purchase_date,purchase_price,supplier_name,warranty_until,last_inspection_at,next_maintenance_at,hours_used,notes,created_at,updated_at,equipment(id,sku,name),warehouse:warehouses(id,code,name),location:warehouse_locations(id,code,name)";

export async function listAssets(db: Db, q: z.output<typeof inventory.listAssetsQuery>) {
  let query = db.from("inventory_assets").select(ASSET_SELECT, { count: "exact" });
  if (q.q) query = query.or(`asset_tag.ilike.%${q.q}%,serial_number.ilike.%${q.q}%`);
  if (q.equipmentId) query = query.eq("equipment_id", q.equipmentId);
  if (q.warehouseId) query = query.eq("warehouse_id", q.warehouseId);
  if (q.status) query = query.eq("status", q.status);
  query = applyPage(query, q, ["asset_tag", "status", "condition", "created_at", "next_maintenance_at"], "asset_tag");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

/** Registering an asset records its RECEIPT movement automatically (trigger). */
export async function createAsset(db: Db, input: z.output<typeof inventory.createAsset>) {
  const eq = checked(await db.from("equipment").select("tracking_type,name").eq("id", input.equipmentId).maybeSingle());
  if (!eq) throw errors.notFound("Equipment", input.equipmentId);
  if (eq.tracking_type !== "SERIALIZED") throw errors.validation(`${eq.name} is tracked in bulk; record a receipt instead of registering assets`);
  const row: TablesInsert<"inventory_assets"> = {
    equipment_id: input.equipmentId, warehouse_id: input.warehouseId, location_id: input.locationId ?? null, asset_tag: input.assetTag, serial_number: input.serialNumber ?? null,
    condition: input.condition, purchase_date: input.purchaseDate ?? null, purchase_price: num(input.purchasePrice), supplier_name: input.supplierName ?? null,
    warranty_until: input.warrantyUntil ?? null, next_maintenance_at: input.nextMaintenanceAt ?? null, notes: input.notes ?? null,
  };
  return checked(await db.from("inventory_assets").insert(row).select(ASSET_SELECT).single());
}

export async function updateAsset(db: Db, id: string, input: z.output<typeof inventory.updateAsset>) {
  const patch: TablesUpdate<"inventory_assets"> = {};
  if (input.assetTag !== undefined) patch.asset_tag = input.assetTag;
  if (input.locationId !== undefined) patch.location_id = input.locationId;
  if (input.serialNumber !== undefined) patch.serial_number = input.serialNumber;
  if (input.condition !== undefined) patch.condition = input.condition;
  if (input.purchaseDate !== undefined) patch.purchase_date = input.purchaseDate;
  if (input.purchasePrice !== undefined) patch.purchase_price = num(input.purchasePrice);
  if (input.supplierName !== undefined) patch.supplier_name = input.supplierName;
  if (input.warrantyUntil !== undefined) patch.warranty_until = input.warrantyUntil;
  if (input.nextMaintenanceAt !== undefined) patch.next_maintenance_at = input.nextMaintenanceAt;
  if (input.notes !== undefined) patch.notes = input.notes;
  const data = checked(await db.from("inventory_assets").update(patch).eq("id", id).select(ASSET_SELECT).maybeSingle());
  if (!data) throw errors.notFound("Asset", id);
  return data;
}

/* ───────────────────────── Transfers ───────────────────────── */

const TRANSFER_SELECT = "id,transfer_number,from_warehouse_id,to_warehouse_id,status,shipped_at,received_at,notes,created_at,updated_at,from:warehouses!inventory_transfers_from_warehouse_id_fkey(id,code,name),to:warehouses!inventory_transfers_to_warehouse_id_fkey(id,code,name),inventory_transfer_items(id,equipment_id,asset_id,quantity,equipment(id,sku,name,unit),asset:inventory_assets(id,asset_tag))";

export async function listTransfers(db: Db, q: z.output<typeof inventory.listTransfersQuery>) {
  let query = db.from("inventory_transfers").select(TRANSFER_SELECT, { count: "exact" });
  if (q.q) query = query.or(`transfer_number.ilike.%${q.q}%,notes.ilike.%${q.q}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.warehouseId) query = query.or(`from_warehouse_id.eq.${q.warehouseId},to_warehouse_id.eq.${q.warehouseId}`);
  query = applyPage(query, q, ["created_at", "transfer_number", "status", "shipped_at", "received_at"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getTransfer(db: Db, id: string) {
  const t = checked(await db.from("inventory_transfers").select(TRANSFER_SELECT).eq("id", id).maybeSingle());
  if (!t) throw errors.notFound("Transfer", id);
  return t;
}

export async function createTransfer(db: Db, input: z.output<typeof inventory.createTransfer>) {
  const eqIds = [...new Set(input.items.map((i) => i.equipmentId))];
  const eqs = checked(await db.from("equipment").select("id,name,tracking_type").in("id", eqIds)) ?? [];
  const byId = new Map(eqs.map((e) => [e.id, e]));
  const assetIds = input.items.map((i) => i.assetId).filter((a): a is string => !!a);
  if (new Set(assetIds).size !== assetIds.length) throw errors.validation("The same asset is listed twice");
  const assets = assetIds.length ? checked(await db.from("inventory_assets").select("id,asset_tag,equipment_id,warehouse_id,status").in("id", assetIds)) ?? [] : [];
  const assetById = new Map(assets.map((a) => [a.id, a]));
  for (const it of input.items) {
    const eq = byId.get(it.equipmentId);
    if (!eq) throw errors.notFound("Equipment", it.equipmentId);
    if (eq.tracking_type === "SERIALIZED" && !it.assetId) throw errors.validation(`${eq.name} is serialized: add one line per asset`);
    if (eq.tracking_type === "BULK" && it.assetId) throw errors.validation(`${eq.name} is tracked in bulk; remove the asset`);
    if (it.assetId) {
      const a = assetById.get(it.assetId);
      if (!a || a.equipment_id !== it.equipmentId || a.warehouse_id !== input.fromWarehouseId) throw errors.validation("An asset does not belong to the source warehouse");
      if (a.status !== "IN_STOCK") throw errors.conflict(`Asset ${a.asset_tag} is ${a.status}`);
    }
  }
  const header = checkedRow(await db.from("inventory_transfers").insert({
    transfer_number: "", // assigned by trigger (TRF-YYYY-NNNNN)
    from_warehouse_id: input.fromWarehouseId, to_warehouse_id: input.toWarehouseId, notes: input.notes ?? null,
  }).select("id").single());
  const items = await db.from("inventory_transfer_items").insert(input.items.map((i) => ({ transfer_id: header.id, equipment_id: i.equipmentId, asset_id: i.assetId ?? null, quantity: i.quantity })));
  if (items.error) {
    await db.from("inventory_transfers").delete().eq("id", header.id);
    checked(items);
  }
  return getTransfer(db, header.id);
}

/** Only drafts can be discarded (nothing has moved yet). */
export async function deleteTransfer(db: Db, id: string) {
  const t = checked(await db.from("inventory_transfers").select("status").eq("id", id).maybeSingle());
  if (!t) throw errors.notFound("Transfer", id);
  if (t.status !== "DRAFT") throw errors.invalidTransition(t.status, "deleted", "transfer");
  checked(await db.from("inventory_transfers").delete().eq("id", id).eq("status", "DRAFT"));
  return { deleted: true, id };
}

export async function shipTransfer(db: Db, id: string) {
  checked(await db.rpc("ship_transfer", { p_transfer_id: id }));
  return getTransfer(db, id);
}

export async function receiveTransfer(db: Db, id: string) {
  checked(await db.rpc("receive_transfer", { p_transfer_id: id }));
  return getTransfer(db, id);
}

/* ───────────────────────── Maintenance ───────────────────────── */

const MAINTENANCE_SELECT = "id,equipment_id,asset_id,warehouse_id,quantity,kind,status,scheduled_period,started_at,completed_at,reservation_id,supplier_id,cost,description,outcome,created_at,updated_at,equipment(id,sku,name,tracking_type),warehouse:warehouses(id,code,name),asset:inventory_assets(id,asset_tag,serial_number)";

type MaintenanceRow = { scheduled_period: unknown };
const withPeriod = <T extends MaintenanceRow>(m: T) => {
  const p = parseTstzRange(m.scheduled_period as string);
  return { ...m, starts_at: p?.start ?? null, ends_at: p?.end ?? null };
};

export async function listMaintenance(db: Db, q: z.output<typeof inventory.listMaintenanceQuery>) {
  let query = db.from("equipment_maintenance_records").select(MAINTENANCE_SELECT, { count: "exact" });
  if (q.q) query = query.or(`description.ilike.%${q.q}%,outcome.ilike.%${q.q}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.kind) query = query.eq("kind", q.kind);
  if (q.equipmentId) query = query.eq("equipment_id", q.equipmentId);
  if (q.warehouseId) query = query.eq("warehouse_id", q.warehouseId);
  if (q.assetId) query = query.eq("asset_id", q.assetId);
  if (q.from || q.to) {
    const start = q.from ? tunisDayStartUtc(q.from) : "1970-01-01T00:00:00Z";
    const end = q.to ? tunisDayEndUtc(q.to) : "9999-12-31T00:00:00Z";
    query = query.overlaps("scheduled_period", toTstzRange(start, end));
  }
  query = applyPage(query, q, ["scheduled_period", "created_at", "status", "kind", "completed_at"], "scheduled_period");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated((data ?? []).map(withPeriod), count ?? 0, q);
}

async function getMaintenance(db: Db, id: string) {
  const m = checked(await db.from("equipment_maintenance_records").select(MAINTENANCE_SELECT).eq("id", id).maybeSingle());
  if (!m) throw errors.notFound("Maintenance", id);
  return withPeriod(m);
}

/** Blocks availability through a CONFIRMED MAINTENANCE reservation (schedule_maintenance). */
export async function scheduleMaintenance(db: Db, input: z.output<typeof inventory.scheduleMaintenance>) {
  const m = checkedRow(await db.rpc("schedule_maintenance", {
    p_equipment_id: input.equipmentId, p_warehouse_id: input.warehouseId, p_period: toTstzRange(input.startsAt, input.endsAt), p_kind: input.kind,
    p_asset_id: input.assetId, p_quantity: input.quantity, p_description: input.description, p_supplier_id: input.supplierId,
  }));
  return getMaintenance(db, m.id);
}

export async function startMaintenance(db: Db, id: string) {
  checked(await db.rpc("start_maintenance", { p_id: id }));
  return getMaintenance(db, id);
}

export async function completeMaintenance(db: Db, id: string, input: z.output<typeof inventory.completeMaintenance>) {
  checked(await db.rpc("complete_maintenance", { p_id: id, p_outcome: input.outcome, p_cost: input.cost != null ? Number(input.cost) : undefined, p_condition: input.condition }));
  return getMaintenance(db, id);
}

export async function cancelMaintenance(db: Db, id: string) {
  checked(await db.rpc("cancel_maintenance", { p_id: id }));
  return getMaintenance(db, id);
}

/**
 * Bulk units of an item that a damaged return took off the shelf and that no repair has picked up yet, per
 * warehouse (bulk_units_awaiting_repair, migration 0026). A REPAIR maintenance takes these units first and brings
 * them back on hand when it is completed. The function is newer than the generated types, hence the untyped call.
 */
export async function bulkUnitsAwaitingRepair(db: Db, equipmentId: string, warehouseIds: string[]): Promise<Record<string, number>> {
  const rpc = db.rpc.bind(db) as unknown as (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
  const out: Record<string, number> = {};
  await Promise.all(warehouseIds.map(async (warehouseId) => {
    const { data, error } = await rpc("bulk_units_awaiting_repair", { p_equipment_id: equipmentId, p_warehouse_id: warehouseId });
    if (!error && Number(data) > 0) out[warehouseId] = Number(data);
  }));
  return out;
}
