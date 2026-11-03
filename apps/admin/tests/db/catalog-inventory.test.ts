import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asUser, connect, createBulkEquipment, createUser, period, uuid, type TestUser } from "./helpers";

let sql: Sql;
let catalogAdmin: TestUser; // technical_manager: catalog.* + inventory.maintenance.write (no reservations.write)
let warehouse: TestUser; // warehouse_manager: inventory.* + catalog.equipment.write (no catalog.pricing.write)
let reader: TestUser; // custom role with only catalog.equipment.read

beforeAll(async () => {
  sql = connect(6);
  catalogAdmin = await createUser(sql, ["technical_manager"], "techmgr");
  warehouse = await createUser(sql, ["warehouse_manager"], "whmgr");
  await sql`insert into public.roles (code, name) values ('catalog_reader_test', 'Catalog reader (test)') on conflict (code) do nothing`;
  await sql`select app.grant_role_permissions('catalog_reader_test', 'catalog.equipment.read')`;
  reader = await createUser(sql, ["catalog_reader_test"], "reader");
});
afterAll(async () => { await sql.end(); });

const balance = async (equipmentId: string, warehouseId: string) => {
  const [b] = await sql`select quantity_total, quantity_on_hand from public.inventory_balances where equipment_id = ${equipmentId} and warehouse_id = ${warehouseId}`;
  return { total: b?.quantity_total ?? 0, onHand: b?.quantity_on_hand ?? 0 };
};

describe("catalog", () => {
  it("creates a category tree, equipment and pricing under RLS", async () => {
    const s = uuid().slice(0, 8);
    const result = await asUser(sql, catalogAdmin, async (tx) => {
      const [parent] = await tx`insert into public.equipment_categories (name, slug, sort_order) values (${"Lighting " + s}, ${"lighting-" + s}, 1) returning id`;
      const [child] = await tx`insert into public.equipment_categories (name, slug, parent_id, default_internal_cost_percent) values (${"Moving heads " + s}, ${"moving-heads-" + s}, ${parent!.id}, 30) returning id, parent_id`;
      const [eq] = await tx`insert into public.equipment (sku, name, slug, category_id, tracking_type, replacement_value, specifications)
        values (${"MH-" + s}, ${"Moving head " + s}, ${"moving-head-" + s}, ${child!.id}, 'SERIALIZED', 4500, ${tx.json({ power: "350 W" })}) returning id, created_by`;
      await tx`insert into public.equipment_pricing (equipment_id, daily_price, weekend_price, weekly_price, deposit_amount) values (${eq!.id}, 120, 200, 600, 500)`;
      await tx`insert into public.equipment_attributes (equipment_id, name, value, unit) values (${eq!.id}, 'Beam angle', '2.5', '°')`;
      const [cur] = await tx`select daily_price from app.current_pricing(${eq!.id})`;
      return { child, eq, cur };
    });
    expect(result.child!.parent_id).toBeTruthy();
    expect(result.eq!.created_by).toBe(catalogAdmin.id); // actor columns set by trigger
    expect(Number(result.cur!.daily_price)).toBe(120);
  });

  it("rejects invalid slugs at the database level", async () => {
    await expect(asUser(sql, catalogAdmin, (tx) => tx`insert into public.equipment_categories (name, slug) values ('Bad', 'Bad Slug')`)).rejects.toMatchObject({ code: "23514" });
  });

  it("uses the newest valid price row", async () => {
    const f = await createBulkEquipment(sql, { quantity: 1, dailyPrice: "10.000" });
    await sql`update public.equipment_pricing set valid_from = current_date - 30 where equipment_id = ${f.equipmentId}`;
    await sql`insert into public.equipment_pricing (equipment_id, daily_price, valid_from) values (${f.equipmentId}, 12, current_date - 1)`;
    await sql`insert into public.equipment_pricing (equipment_id, daily_price, valid_from) values (${f.equipmentId}, 99, current_date + 30)`;
    const [cur] = await sql`select daily_price from app.current_pricing(${f.equipmentId})`;
    expect(Number(cur!.daily_price)).toBe(12);
  });
});

describe("price_rental_line", () => {
  // createBulkEquipment: daily 10, weekend 18, weekly 50, deposit 20
  it("applies the weekend bundle for Friday → Sunday", async () => {
    const f = await createBulkEquipment(sql, { quantity: 5 });
    // 2027-06-04 is a Friday
    const [r] = await sql`select * from public.price_rental_line(${f.equipmentId}, ${period("2027-06-04T10:00:00+01:00", "2027-06-06T18:00:00+01:00")}, 1)`;
    expect(r!.days).toBe(3);
    expect(Number(r!.unit_period_price)).toBe(18);
    expect(Number(r!.deposit_per_unit)).toBe(20);
  });

  it("applies the weekly grid plus capped remaining days", async () => {
    const f = await createBulkEquipment(sql, { quantity: 5 });
    const [r] = await sql`select * from public.price_rental_line(${f.equipmentId}, ${period("2027-06-07T10:00:00+01:00", "2027-06-15T10:00:00+01:00")}, 1)`;
    expect(r!.days).toBe(9);
    expect(Number(r!.unit_period_price)).toBe(70); // 1 week (50) + 2 days (20)
  });

  it("applies a volume rule only from its minimum quantity", async () => {
    const f = await createBulkEquipment(sql, { quantity: 50 });
    await asUser(sql, catalogAdmin, (tx) => tx`insert into public.equipment_price_rules (name, rule_type, equipment_id, min_quantity, percent_adjustment, priority)
      values ('Volume 10+', 'VOLUME_DISCOUNT', ${f.equipmentId}, 10, -10, 10)`);
    const p = period("2027-06-08T09:00:00+01:00", "2027-06-09T18:00:00+01:00"); // Tue → Wed = 2 days = 20
    const [small] = await sql`select * from public.price_rental_line(${f.equipmentId}, ${p}, 5)`;
    const [big] = await sql`select * from public.price_rental_line(${f.equipmentId}, ${p}, 10)`;
    expect(Number(small!.unit_period_price)).toBe(20);
    expect(Number(big!.adjustment_percent)).toBe(-10);
    expect(Number(big!.unit_period_price)).toBe(18);
    expect(Number(big!.base_period_price)).toBe(20);
  });

  it("raises NOT_FOUND (WE007) without an active price", async () => {
    const f = await createBulkEquipment(sql, { quantity: 1 });
    await sql`update public.equipment_pricing set is_active = false where equipment_id = ${f.equipmentId}`;
    await expect(sql`select * from public.price_rental_line(${f.equipmentId}, ${period("2027-06-08T09:00Z", "2027-06-09T09:00Z")}, 1)`).rejects.toMatchObject({ code: "WE007" });
  });
});

describe("movements → balances", () => {
  it("receipts, adjustments and write-offs keep balances in sync", async () => {
    const f = await createBulkEquipment(sql, { quantity: 0 });
    await asUser(sql, warehouse, async (tx) => {
      await tx`select * from public.record_inventory_movement(${f.equipmentId}, ${f.warehouseId}, 'RECEIPT', 10, null, null, null, 4.5, 'Supplier delivery')`;
      await tx`select * from public.record_inventory_movement(${f.equipmentId}, ${f.warehouseId}, 'ADJUSTMENT', -2, null, null, null, null, 'Count')`;
      await tx`select * from public.record_inventory_movement(${f.equipmentId}, ${f.warehouseId}, 'WRITE_OFF', 1, null, null, null, null, 'Broken')`;
    });
    expect(await balance(f.equipmentId, f.warehouseId)).toEqual({ total: 7, onHand: 7 });
    const [m] = await sql`select created_by from public.inventory_movements where equipment_id = ${f.equipmentId} and movement_type = 'RECEIPT'`;
    expect(m!.created_by).toBe(warehouse.id);
  });

  it("refuses workflow movement types and negative stock", async () => {
    const f = await createBulkEquipment(sql, { quantity: 2 });
    await expect(asUser(sql, warehouse, (tx) => tx`select * from public.record_inventory_movement(${f.equipmentId}, ${f.warehouseId}, 'CHECKOUT', 1)`)).rejects.toMatchObject({ code: "22023" });
    await expect(asUser(sql, warehouse, (tx) => tx`select * from public.record_inventory_movement(${f.equipmentId}, ${f.warehouseId}, 'WRITE_OFF', 3, null, null, null, null, 'x')`)).rejects.toMatchObject({ code: "WE001" });
    expect(await balance(f.equipmentId, f.warehouseId)).toEqual({ total: 2, onHand: 2 });
  });

  it("registering a serialized asset records its receipt; writing it off retires it", async () => {
    const f = await createBulkEquipment(sql, { quantity: 0, tracking: "SERIALIZED" });
    const tag = "AST-" + uuid().slice(0, 8);
    const [a] = await asUser(sql, warehouse, (tx) => tx`insert into public.inventory_assets (equipment_id, warehouse_id, asset_tag, serial_number) values (${f.equipmentId}, ${f.warehouseId}, ${tag}, 'SN-1') returning id`);
    expect(await balance(f.equipmentId, f.warehouseId)).toEqual({ total: 1, onHand: 1 });
    await asUser(sql, warehouse, (tx) => tx`select * from public.record_inventory_movement(${f.equipmentId}, ${f.warehouseId}, 'WRITE_OFF', 1, ${a!.id}, null, null, null, 'Dropped')`);
    const [after] = await sql`select status from public.inventory_assets where id = ${a!.id}`;
    expect(after!.status).toBe("RETIRED");
    expect(await balance(f.equipmentId, f.warehouseId)).toEqual({ total: 0, onHand: 0 });
  });
});

describe("transfers", () => {
  it("numbers, ships and receives a transfer with bulk and serialized lines", async () => {
    const bulk = await createBulkEquipment(sql, { quantity: 10 });
    const ser = await createBulkEquipment(sql, { quantity: 2, tracking: "SERIALIZED" });
    const [to] = await sql`insert into public.warehouses (code, name) values (${"TO-" + uuid().slice(0, 6)}, 'Sousse depot') returning id`;
    // move the serialized item's assets into the bulk item's warehouse is not needed: transfer each from its own warehouse
    const [asset] = await sql`select id from public.inventory_assets where equipment_id = ${ser.equipmentId} limit 1`;

    const t1 = await asUser(sql, warehouse, async (tx) => {
      const [t] = await tx`insert into public.inventory_transfers (transfer_number, from_warehouse_id, to_warehouse_id) values ('', ${bulk.warehouseId}, ${to!.id}) returning id, transfer_number, status`;
      await tx`insert into public.inventory_transfer_items (transfer_id, equipment_id, quantity) values (${t!.id}, ${bulk.equipmentId}, 4)`;
      return t!;
    });
    expect(t1.transfer_number).toMatch(/^TRF-\d{4}-\d{5}$/);
    expect(t1.status).toBe("DRAFT");

    await asUser(sql, warehouse, (tx) => tx`select * from public.ship_transfer(${t1.id})`);
    expect(await balance(bulk.equipmentId, bulk.warehouseId)).toEqual({ total: 6, onHand: 6 });
    expect(await balance(bulk.equipmentId, to!.id)).toEqual({ total: 0, onHand: 0 });
    await expect(asUser(sql, warehouse, (tx) => tx`select * from public.ship_transfer(${t1.id})`)).rejects.toMatchObject({ code: "WE003" });

    const [received] = await asUser(sql, warehouse, (tx) => tx`select * from public.receive_transfer(${t1.id})`);
    expect(received!.status).toBe("RECEIVED");
    expect(await balance(bulk.equipmentId, to!.id)).toEqual({ total: 4, onHand: 4 });

    // serialized: the asset follows the transfer
    const t2 = await asUser(sql, warehouse, async (tx) => {
      const [t] = await tx`insert into public.inventory_transfers (transfer_number, from_warehouse_id, to_warehouse_id) values ('', ${ser.warehouseId}, ${to!.id}) returning id, transfer_number`;
      await tx`insert into public.inventory_transfer_items (transfer_id, equipment_id, asset_id, quantity) values (${t!.id}, ${ser.equipmentId}, ${asset!.id}, 1)`;
      return t!;
    });
    expect(t2.transfer_number).not.toBe(t1.transfer_number);
    await asUser(sql, warehouse, async (tx) => { await tx`select public.ship_transfer(${t2.id})`; await tx`select public.receive_transfer(${t2.id})`; });
    const [moved] = await sql`select warehouse_id, status from public.inventory_assets where id = ${asset!.id}`;
    expect(moved).toMatchObject({ warehouse_id: to!.id, status: "IN_STOCK" });
    expect(await balance(ser.equipmentId, ser.warehouseId)).toEqual({ total: 1, onHand: 1 });
  });
});

describe("maintenance", () => {
  it("blocks availability while scheduled and releases it on completion (maintenance-only role)", async () => {
    const f = await createBulkEquipment(sql, { quantity: 6 });
    const p = period("2027-03-01T08:00:00Z", "2027-03-04T08:00:00Z");
    const m = await asUser(sql, catalogAdmin, async (tx) => (await tx`select * from public.schedule_maintenance(${f.equipmentId}, ${f.warehouseId}, ${p}, 'REPAIR', null, 2, 'Lamp replacement')`)[0]!);
    expect(m.status).toBe("SCHEDULED");
    expect(m.reservation_id).toBeTruthy();
    let [a] = await sql`select available, peak_committed from public.check_availability(${f.equipmentId}, ${f.warehouseId}, ${p})`;
    expect(a).toMatchObject({ available: 4, peak_committed: 2 });

    // a rental now cannot take more than what is left
    await expect(sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-03-02T08:00Z", "2027-03-03T08:00Z")}, 5, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED')`).rejects.toMatchObject({ code: "WE001" });

    await asUser(sql, catalogAdmin, (tx) => tx`select public.start_maintenance(${m.id})`);
    expect(await balance(f.equipmentId, f.warehouseId)).toEqual({ total: 6, onHand: 4 });

    const [done] = await asUser(sql, catalogAdmin, (tx) => tx`select * from public.complete_maintenance(${m.id}, 'Replaced lamps', 85.5)`);
    expect(done!.status).toBe("COMPLETED");
    expect(Number(done!.cost)).toBe(85.5);
    expect(await balance(f.equipmentId, f.warehouseId)).toEqual({ total: 6, onHand: 6 });
    [a] = await sql`select available from public.check_availability(${f.equipmentId}, ${f.warehouseId}, ${p})`;
    expect(a!.available).toBe(6);
  });

  it("cannot over-block stock and cancels release the block", async () => {
    const f = await createBulkEquipment(sql, { quantity: 3 });
    const p = period("2027-04-01T08:00:00Z", "2027-04-02T08:00:00Z");
    await expect(asUser(sql, catalogAdmin, (tx) => tx`select * from public.schedule_maintenance(${f.equipmentId}, ${f.warehouseId}, ${p}, 'PREVENTIVE', null, 4)`)).rejects.toMatchObject({ code: "WE001" });
    const [m] = await asUser(sql, catalogAdmin, (tx) => tx`select * from public.schedule_maintenance(${f.equipmentId}, ${f.warehouseId}, ${p}, 'PREVENTIVE', null, 3)`);
    await asUser(sql, catalogAdmin, (tx) => tx`select public.cancel_maintenance(${m!.id})`);
    const [r] = await sql`select status from public.inventory_reservations where id = ${m!.reservation_id}`;
    expect(r!.status).toBe("RELEASED");
    await expect(asUser(sql, catalogAdmin, (tx) => tx`select public.start_maintenance(${m!.id})`)).rejects.toMatchObject({ code: "WE003" });
  });

  it("blocks a specific serialized asset against overlapping maintenance", async () => {
    const f = await createBulkEquipment(sql, { quantity: 2, tracking: "SERIALIZED" });
    const [asset] = await sql`select id from public.inventory_assets where equipment_id = ${f.equipmentId} limit 1`;
    await asUser(sql, catalogAdmin, (tx) => tx`select * from public.schedule_maintenance(${f.equipmentId}, ${f.warehouseId}, ${period("2027-05-01T00:00Z", "2027-05-03T00:00Z")}, 'INSPECTION', ${asset!.id}, 1)`);
    await expect(asUser(sql, catalogAdmin, (tx) => tx`select * from public.schedule_maintenance(${f.equipmentId}, ${f.warehouseId}, ${period("2027-05-02T00:00Z", "2027-05-04T00:00Z")}, 'INSPECTION', ${asset!.id}, 1)`)).rejects.toMatchObject({ code: "WE002" });
  });
});

describe("RLS and permissions", () => {
  it("a catalog reader can read but cannot insert pricing", async () => {
    const f = await createBulkEquipment(sql, { quantity: 1 });
    const rows = await asUser(sql, reader, (tx) => tx`select id from public.equipment_pricing where equipment_id = ${f.equipmentId}`);
    expect(rows.length).toBe(1);
    await expect(asUser(sql, reader, (tx) => tx`insert into public.equipment_pricing (equipment_id, daily_price) values (${f.equipmentId}, 1)`)).rejects.toMatchObject({ code: "42501" });
  });

  it("catalog.equipment.write without catalog.pricing.write cannot price", async () => {
    const f = await createBulkEquipment(sql, { quantity: 1 });
    await expect(asUser(sql, warehouse, (tx) => tx`insert into public.equipment_pricing (equipment_id, daily_price) values (${f.equipmentId}, 1)`)).rejects.toMatchObject({ code: "42501" });
  });

  it("a catalog reader cannot move stock or schedule maintenance", async () => {
    const f = await createBulkEquipment(sql, { quantity: 1 });
    await expect(asUser(sql, reader, (tx) => tx`select * from public.record_inventory_movement(${f.equipmentId}, ${f.warehouseId}, 'RECEIPT', 1)`)).rejects.toMatchObject({ code: "WE006" });
    await expect(asUser(sql, reader, (tx) => tx`select * from public.schedule_maintenance(${f.equipmentId}, ${f.warehouseId}, ${period("2027-07-01T00:00Z", "2027-07-02T00:00Z")})`)).rejects.toMatchObject({ code: "WE006" });
    const balances = await asUser(sql, reader, (tx) => tx`select * from public.inventory_balances where equipment_id = ${f.equipmentId}`);
    expect(balances).toHaveLength(0); // no inventory.stock.read
  });
});
