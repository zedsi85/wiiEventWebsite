import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asService, asUser, connect, createBulkEquipment, createUser, period, uuid, type TestUser } from "./helpers";

let sql: Sql;
let manager: TestUser;
let technician: TestUser;

beforeAll(async () => {
  sql = connect(6);
  manager = await createUser(sql, ["rental_manager"], "rentalmgr");
  technician = await createUser(sql, ["technician"], "tech");
});
afterAll(async () => { await sql.end(); });

describe("availability", () => {
  it("computes peak concurrency instead of summing non-overlapping bookings", async () => {
    const f = await createBulkEquipment(sql, { quantity: 10 });
    // two bookings of 6 that do not overlap each other
    await sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2026-12-01T08:00Z", "2026-12-03T08:00Z")}, 6, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED')`;
    await sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2026-12-03T08:00Z", "2026-12-05T08:00Z")}, 6, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED')`;
    const [row] = await sql`select * from public.check_availability(${f.equipmentId}, ${f.warehouseId}, ${period("2026-12-01T00:00Z", "2026-12-06T00:00Z")})`;
    expect(row!.quantity_total).toBe(10);
    expect(row!.peak_committed).toBe(6);
    expect(row!.available).toBe(4);
  });

  it("ignores expired holds and released reservations", async () => {
    const f = await createBulkEquipment(sql, { quantity: 5 });
    const [held] = await sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2026-12-10T08:00Z", "2026-12-12T08:00Z")}, 5, 'RENTAL_ORDER', ${uuid()}, null, 'HELD', 1)`;
    let [a] = await sql`select available from public.check_availability(${f.equipmentId}, ${f.warehouseId}, ${period("2026-12-10T08:00Z", "2026-12-12T08:00Z")})`;
    expect(a!.available).toBe(0);
    await sql`update public.inventory_reservations set expires_at = now() - interval '1 minute' where id = ${held!.id}`;
    [a] = await sql`select available from public.check_availability(${f.equipmentId}, ${f.warehouseId}, ${period("2026-12-10T08:00Z", "2026-12-12T08:00Z")})`;
    expect(a!.available).toBe(5);
    const [n] = await sql`select public.expire_held_reservations() as n`;
    expect(Number(n!.n)).toBeGreaterThanOrEqual(1);
    const [r] = await sql`select status from public.inventory_reservations where id = ${held!.id}`;
    expect(r!.status).toBe("EXPIRED");
  });
});

describe("concurrency", () => {
  it("only one of two simultaneous 25-unit reservations on 30 units succeeds", async () => {
    const f = await createBulkEquipment(sql, { quantity: 30 });
    const p = period("2027-01-10T08:00Z", "2027-01-13T08:00Z");
    const attempt = (source: string) =>
      asUser(sql, manager, async (tx) => tx`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${p}, 25, 'RENTAL_ORDER', ${source}, null, 'CONFIRMED')`);
    const results = await Promise.allSettled([attempt(uuid()), attempt(uuid())]);
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(failed[0]!.reason.code).toBe("WE001");
    const [row] = await sql`select * from public.check_availability(${f.equipmentId}, ${f.warehouseId}, ${p})`;
    expect(row!.available).toBe(5);
    expect(row!.peak_committed).toBe(25);
  });

  it("rental vs event allocation conflict is detected on the same stock", async () => {
    const f = await createBulkEquipment(sql, { quantity: 20 });
    await sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-02-01T00:00Z", "2027-02-04T00:00Z")}, 15, 'EVENT_PROJECT', ${uuid()}, null, 'CONFIRMED')`;
    await expect(
      sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-02-03T00:00Z", "2027-02-05T00:00Z")}, 10, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED')`,
    ).rejects.toMatchObject({ code: "WE001" });
    // 5 fits
    const rows = await sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-02-03T00:00Z", "2027-02-05T00:00Z")}, 5, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED')`;
    expect(rows).toHaveLength(1);
  });

  it("never allows negative stock through movements", async () => {
    const f = await createBulkEquipment(sql, { quantity: 2 });
    await expect(
      sql`insert into public.inventory_movements (equipment_id, warehouse_id, movement_type, quantity) values (${f.equipmentId}, ${f.warehouseId}, 'WRITE_OFF', 3)`,
    ).rejects.toMatchObject({ code: "WE001" });
  });
});

describe("serialized assets", () => {
  it("rejects overlapping reservations of the same physical asset via the exclusion constraint", async () => {
    const f = await createBulkEquipment(sql, { quantity: 2, tracking: "SERIALIZED" });
    const [asset] = await sql`select id from public.inventory_assets where equipment_id = ${f.equipmentId} order by asset_tag limit 1`;
    await sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-03-01T00:00Z", "2027-03-05T00:00Z")}, 1, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED', null, ${asset!.id})`;
    await expect(
      sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-03-04T00:00Z", "2027-03-06T00:00Z")}, 1, 'EVENT_PROJECT', ${uuid()}, null, 'CONFIRMED', null, ${asset!.id})`,
    ).rejects.toMatchObject({ code: "WE002" });
    // the other unit is still free; reserving 1 unbound unit works, a 2nd does not (peak = 2)
    const rows = await sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-03-04T00:00Z", "2027-03-06T00:00Z")}, 1, 'EVENT_PROJECT', ${uuid()}, null, 'CONFIRMED')`;
    expect(rows).toHaveLength(1);
    await expect(
      sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-03-04T00:00Z", "2027-03-06T00:00Z")}, 1, 'EVENT_PROJECT', ${uuid()}, null, 'CONFIRMED')`,
    ).rejects.toMatchObject({ code: "WE001" });
    // binding the free reservation to the already-committed asset must fail too
    await expect(sql`select * from public.assign_asset_to_reservation(${rows[0]!.id}, ${asset!.id})`).rejects.toMatchObject({ code: "WE002" });
  });

  it("walks a checkout → return → inspection cycle and keeps balances right", async () => {
    const f = await createBulkEquipment(sql, { quantity: 4 });
    const source = uuid();
    const [res] = await sql`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-04-01T00:00Z", "2027-04-03T00:00Z")}, 4, 'RENTAL_ORDER', ${source}, null, 'CONFIRMED')`;
    const [alloc] = await sql`select * from public.checkout_reservation(${res!.id})`;
    expect(alloc!.status).toBe("CHECKED_OUT");
    let [b] = await sql`select * from public.inventory_balances where equipment_id = ${f.equipmentId}`;
    expect(b!.quantity_on_hand).toBe(0);
    expect(b!.quantity_total).toBe(4);
    const [ret] = await sql`select * from public.open_return('RENTAL_ORDER', ${source}, ${f.warehouseId})`;
    const [ins] = await sql`select * from public.return_allocation(${alloc!.id}, ${ret!.id}, 2, 1, 1, null, 'scratched', 15, true, 15)`;
    expect(ins!.result).toBe("MISSING");
    [b] = await sql`select * from public.inventory_balances where equipment_id = ${f.equipmentId}`;
    expect(b!.quantity_on_hand).toBe(2);  // 2 ok on hand, 1 damaged in maintenance, 1 missing written off
    expect(b!.quantity_total).toBe(3);
    const [a2] = await sql`select status, quantity_returned from public.inventory_allocations where id = ${alloc!.id}`;
    expect(a2!.status).toBe("RETURNED");
    expect(a2!.quantity_returned).toBe(4);
  });
});

describe("authorization", () => {
  it("denies reservation to a role without the permission and to anon", async () => {
    const f = await createBulkEquipment(sql, { quantity: 3 });
    await expect(
      asUser(sql, technician, (tx) => tx`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-05-01T00:00Z", "2027-05-02T00:00Z")}, 1, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED')`),
    ).rejects.toMatchObject({ code: "WE006" });
    await expect(
      asUser(sql, null, (tx) => tx`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-05-01T00:00Z", "2027-05-02T00:00Z")}, 1, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED')`),
    ).rejects.toBeTruthy();
    // service role passes
    const rows = await asService(sql, (tx) => tx`select * from public.reserve_inventory(${f.equipmentId}, ${f.warehouseId}, ${period("2027-05-01T00:00Z", "2027-05-02T00:00Z")}, 1, 'RENTAL_ORDER', ${uuid()}, null, 'CONFIRMED')`);
    expect(rows).toHaveLength(1);
  });

  it("RLS hides inventory tables from users without read permission", async () => {
    const f = await createBulkEquipment(sql, { quantity: 1 });
    const noRole = await createUser(sql, [], "norole");
    const rows = await asUser(sql, noRole, (tx) => tx`select * from public.inventory_balances where equipment_id = ${f.equipmentId}`);
    expect(rows).toHaveLength(0);
    const visible = await asUser(sql, manager, (tx) => tx`select * from public.inventory_balances where equipment_id = ${f.equipmentId}`);
    expect(visible).toHaveLength(1);
  });
});
