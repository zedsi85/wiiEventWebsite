/**
 * Rental business rules of migration 20261211000026 — SQL-level tests, run as the roles that use each screen.
 *   1. a kept deposit is a payment on the order's final invoice (never charged twice)
 *   2. sales creates the order from an accepted quotation, and still cannot confirm it
 *   3. quotation expiry: acceptance, conversion, expire_overdue_quotations()
 *   4. bulk units damaged on return are repaired and come back into stock
 *
 *   TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54339/wiievent_rental pnpm db:test:reset
 *   TEST_DATABASE_URL=… SKIP_DB_RESET=1 pnpm --filter @wiievent/admin exec vitest run --config vitest.db.config.mts tests/db/rental-rules
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asService, asUser, connect, createBulkEquipment, createUser, type Fixture, type TestUser } from "./helpers";

let sql: Sql;
let accountant: TestUser;
let sales: TestUser;
let manager: TestUser; // rental_manager
let warehouse: TestUser; // warehouse_manager
let techManager: TestUser; // technical_manager (owns maintenance)
let technician: TestUser;

const CUSTOMER = "00000000-0000-4000-8000-000000000702"; // Agence Lumen Events
const CHAIRS = "00000000-0000-4000-8000-000000000301";

beforeAll(async () => {
  sql = connect(4);
  accountant = await createUser(sql, ["accountant"], "acct-rules");
  sales = await createUser(sql, ["sales_manager"], "sales-rules");
  manager = await createUser(sql, ["rental_manager"], "rmgr-rules");
  warehouse = await createUser(sql, ["warehouse_manager"], "wh-rules");
  techManager = await createUser(sql, ["technical_manager"], "techmgr-rules");
  technician = await createUser(sql, ["technician"], "tech-rules");
});
afterAll(async () => { await sql.end(); });

/* ───────────────────────── 1. Kept deposit and the final invoice ───────────────────────── */

describe("a kept deposit is deducted from the final invoice", () => {
  let fx: Fixture;
  beforeAll(async () => { fx = await createBulkEquipment(sql, { quantity: 50 }); });

  /** An order with one line (net = quantity × unitPrice, VAT 19 %), a 500.000 deposit received, and a damage charge. */
  async function orderWithDeposit(line: { quantity: number; unitPrice: number }, damageCharge: number) {
    const [tax] = await sql`select id, rate_percent from public.tax_rates where code = 'TVA19'`;
    const [o] = await sql`insert into public.rental_orders (customer_id, warehouse_id, starts_at, ends_at, status, deposit_required, deposit_status)
      values (${CUSTOMER}, ${fx.warehouseId}, '2027-03-01T08:00:00Z', '2027-03-03T18:00:00Z', 'PENDING_PAYMENT', 500, 'PENDING') returning id`;
    await sql`insert into public.rental_order_items (order_id, equipment_id, description, quantity, days, unit_price, tax_rate_id, tax_rate_percent, sort_order)
      values (${o!.id}, ${fx.equipmentId}, 'Chairs', ${line.quantity}, 3, ${line.unitPrice}, ${tax!.id}, ${tax!.rate_percent}, 1)`;
    const [dep] = await sql`insert into public.rental_deposits (order_id, amount) values (${o!.id}, 500) returning id`;
    await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "500.000", method: "CASH", customerId: CUSTOMER, rentalOrderId: o!.id, rentalDepositId: dep!.id })})`);
    await sql`insert into public.rental_incidents (order_id, type, title, charge_amount, charge_to_customer) values (${o!.id}, 'DAMAGE', 'Broken leg', ${damageCharge}, true)`;
    return { orderId: o!.id as string, depositId: dep!.id as string };
  }
  const draftFinal = async (orderId: string) => (await asUser(sql, accountant, (tx) => tx`select id, total from public.create_invoice_from_rental_order(${orderId}, 'FINAL')`))[0]!.id as string;
  const issue = (invoiceId: string) => asUser(sql, accountant, (tx) => tx`select * from public.issue_invoice(${invoiceId})`);
  const invoice = async (id: string) => (await sql`select status, total, paid_total, balance_due, invoice_number from public.invoices where id = ${id}`)[0]!;
  const deposit = async (id: string) => (await sql`select status, payment_id, retained_amount, refunded_amount from public.rental_deposits where id = ${id}`)[0]!;
  /** Deposit movements as "TYPE:amount", sorted by text. */
  const depositLog = async (id: string) => (await sql`select type, amount from public.deposit_transactions where rental_deposit_id = ${id} `).map((t) => `${t.type}:${t.amount}`).sort();
  const settle = (depositId: string, retain: number, reason = "Broken leg") =>
    asUser(sql, accountant, (tx) => tx`select * from public.settle_rental_deposit(${depositId}, ${retain}, ${reason}, 'BANK_TRANSFER')`);

  it("issued invoice, then settlement: the kept amount pays the invoice and the customer owes only the balance", async () => {
    const { orderId, depositId } = await orderWithDeposit({ quantity: 2, unitPrice: 100 }, 100);
    const invoiceId = await draftFinal(orderId);
    await issue(invoiceId);
    expect(await invoice(invoiceId)).toMatchObject({ status: "ISSUED", total: "357.000", paid_total: "0.000", balance_due: "357.000" }); // (200 + 100) × 1.19

    // Keeping more than what is still due would charge twice: refused, nothing changes.
    await expect(settle(depositId, 400)).rejects.toMatchObject({ code: "22023", message: expect.stringMatching(/357\.000.*charge the customer twice/) });
    expect((await deposit(depositId)).status).toBe("HELD");
    expect((await invoice(invoiceId)).paid_total).toBe("0.000");

    // The damage (100 + VAT) is kept from the deposit.
    const [settled] = await settle(depositId, 119);
    expect(settled).toMatchObject({ status: "PARTIALLY_RETAINED", retained_amount: "119.000", refunded_amount: "381.000" });
    expect(await invoice(invoiceId)).toMatchObject({ status: "PARTIALLY_PAID", paid_total: "119.000", balance_due: "238.000" });
    const dep = await deposit(depositId);
    const allocations = await sql`select payment_id, amount from public.payment_allocations where invoice_id = ${invoiceId}`;
    expect(allocations).toEqual([expect.objectContaining({ payment_id: dep.payment_id, amount: "119.000" })]);
    expect(await depositLog(depositId)).toEqual(["RECEIVED:500.000", "RETAINED:119.000", "REFUNDED:381.000", "APPLIED_TO_INVOICE:119.000"].sort());
    const [applied] = await sql`select invoice_id, payment_id from public.deposit_transactions where rental_deposit_id = ${depositId} and type = 'APPLIED_TO_INVOICE'`;
    expect(applied).toMatchObject({ invoice_id: invoiceId, payment_id: dep.payment_id });
    const [refund] = await sql`select direction, amount from public.payments where rental_deposit_id = ${depositId} and direction = 'OUTBOUND'`;
    expect(refund).toMatchObject({ direction: "OUTBOUND", amount: "381.000" });
    expect((await sql`select deposit_status from public.rental_orders where id = ${orderId}`)[0]!.deposit_status).toBe("PARTIALLY_RETAINED");

    // The customer pays the rental only; the damage cannot be collected a second time.
    await expect(asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "357.000", customerId: CUSTOMER, allocations: [{ invoiceId, amount: "357.000" }] })})`)).rejects.toMatchObject({ code: "WE003" });
    await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "238.000", customerId: CUSTOMER, rentalOrderId: orderId, allocations: [{ invoiceId, amount: "238.000" }] })})`);
    expect(await invoice(invoiceId)).toMatchObject({ status: "PAID", paid_total: "357.000", balance_due: "0.000" });
    const [prof] = await sql`select public.rental_order_profitability(${orderId}) as p`;
    expect(Number(prof!.p.collected)).toBe(357);
    expect(Number(prof!.p.outstanding)).toBe(0);
  });

  it("settlement first, invoice issued later: the kept amount is applied when the final invoice is issued", async () => {
    const { orderId, depositId } = await orderWithDeposit({ quantity: 2, unitPrice: 100 }, 100);
    const invoiceId = await draftFinal(orderId); // still a draft when the deposit is settled
    const [settled] = await settle(depositId, 119);
    expect(settled).toMatchObject({ status: "PARTIALLY_RETAINED", retained_amount: "119.000", refunded_amount: "381.000" });
    expect(await depositLog(depositId)).toEqual(["RECEIVED:500.000", "REFUNDED:381.000", "RETAINED:119.000"]);
    expect(await sql`select id from public.payment_allocations where invoice_id = ${invoiceId}`).toHaveLength(0);

    await issue(invoiceId);
    expect(await invoice(invoiceId)).toMatchObject({ status: "PARTIALLY_PAID", total: "357.000", paid_total: "119.000", balance_due: "238.000" });
    expect(await depositLog(depositId)).toContain("APPLIED_TO_INVOICE:119.000");
  });

  it("a deposit settled without a final invoice behaves as before (nothing to apply yet)", async () => {
    const { depositId } = await orderWithDeposit({ quantity: 1, unitPrice: 50 }, 20);
    const [settled] = await settle(depositId, 120);
    expect(settled).toMatchObject({ status: "PARTIALLY_RETAINED", retained_amount: "120.000", refunded_amount: "380.000" });
    expect(await depositLog(depositId)).toEqual(["RECEIVED:500.000", "REFUNDED:380.000", "RETAINED:120.000"]);
  });

  it("an invoice already paid in full: nothing more can be kept, the deposit is refunded", async () => {
    const { orderId, depositId } = await orderWithDeposit({ quantity: 2, unitPrice: 100 }, 100);
    const invoiceId = await draftFinal(orderId);
    await issue(invoiceId);
    await asUser(sql, accountant, (tx) => tx`select * from public.record_payment(${tx.json({ amount: "357.000", customerId: CUSTOMER, rentalOrderId: orderId, allocations: [{ invoiceId, amount: "357.000" }] })})`);
    expect((await invoice(invoiceId)).status).toBe("PAID");
    await expect(settle(depositId, 119)).rejects.toMatchObject({ code: "22023", message: expect.stringMatching(/charge the customer twice/) });
    const [settled] = await settle(depositId, 0, "Nothing to keep");
    expect(settled).toMatchObject({ status: "REFUNDED", retained_amount: "0.000", refunded_amount: "500.000" });
    expect(await invoice(invoiceId)).toMatchObject({ status: "PAID", paid_total: "357.000" });
  });

  it("never applies more than the invoice: the surplus of an early retention stays visible on the deposit", async () => {
    const { orderId, depositId } = await orderWithDeposit({ quantity: 1, unitPrice: 10 }, 100);
    await settle(depositId, 300);
    const invoiceId = await draftFinal(orderId);
    await issue(invoiceId);
    expect(await invoice(invoiceId)).toMatchObject({ status: "PAID", total: "130.900", paid_total: "130.900", balance_due: "0.000" }); // (10 + 100) × 1.19
    const [left] = await sql`select d.retained_amount - coalesce((select sum(amount) from public.deposit_transactions t where t.rental_deposit_id = d.id and t.type = 'APPLIED_TO_INVOICE'), 0) as unapplied
      from public.rental_deposits d where d.id = ${depositId}`;
    expect(left!.unapplied).toBe("169.100");
  });

  it("only deposit and payment roles settle", async () => {
    const { depositId } = await orderWithDeposit({ quantity: 1, unitPrice: 50 }, 0);
    await expect(asUser(sql, technician, (tx) => tx`select * from public.settle_rental_deposit(${depositId}, 0)`)).rejects.toMatchObject({ code: "WE006" });
    await expect(asUser(sql, sales, (tx) => tx`select * from public.settle_rental_deposit(${depositId}, 0)`)).rejects.toMatchObject({ code: "WE006" });
  });
});

/* ───────────────────────── 2 + 3. Quotations: order creation by sales, expiry ───────────────────────── */

describe("quotations: sales creates the order; expired offers stop", () => {
  /** A sent quotation for the seed customer (2 chairs, 3 days), created by sales. */
  async function sentQuotation(): Promise<string> {
    const [r] = await asUser(sql, sales, (tx) => tx`select * from public.submit_rental_request(${tx.json({
      kind: "QUOTATION", source: "PHONE", customerId: CUSTOMER, contactName: "Lumen Events", contactPhone: "+216 20 000 000",
      startsAt: "2027-10-05T08:00:00Z", endsAt: "2027-10-07T17:00:00Z", items: [{ equipmentId: CHAIRS, quantity: 2 }],
    })})`);
    const [q] = await asUser(sql, sales, (tx) => tx`select * from public.create_quotation_from_request(${r!.id})`);
    await asUser(sql, sales, (tx) => tx`select * from public.send_rental_quotation(${q!.id}, 'client@example.tn')`);
    return q!.id as string;
  }
  const accept = (id: string, user = sales) => asUser(sql, user, (tx) => tx`select * from public.record_quotation_acceptance(${id}, 'Client', 'EMAIL')`);
  const toOrder = (id: string, user = sales) => asUser(sql, user, (tx) => tx`select * from public.create_order_from_quotation(${id})`);
  const status = async (id: string) => (await sql`select status from public.rental_quotations where id = ${id}`)[0]!.status as string;
  const endValidity = (id: string) => sql`update public.rental_quotations set valid_until = (now() at time zone 'Africa/Tunis')::date - 1 where id = ${id}`;

  it("sales turns an accepted quotation into an order, and cannot confirm it", async () => {
    const id = await sentQuotation();
    // Not before acceptance.
    await expect(toOrder(id)).rejects.toMatchObject({ code: "WE003" });
    await accept(id);
    const [o] = await toOrder(id);
    expect(o!.status).toBe("PENDING_PAYMENT");
    expect(o!.quotation_id).toBe(id);
    expect(o!.created_by).toBe(sales.id);
    expect(await sql`select id from public.rental_order_items where order_id = ${o!.id}`).toHaveLength(1);
    expect(await sql`select id from public.rental_deposits where order_id = ${o!.id} and status = 'PENDING'`).toHaveLength(1);
    // Same order when asked twice.
    expect((await toOrder(id))[0]!.id).toBe(o!.id);

    // The rest of the order stays with the rental manager.
    await expect(asUser(sql, sales, (tx) => tx`select * from public.confirm_rental_order(${o!.id})`)).rejects.toMatchObject({ code: "WE006" });
    await expect(asUser(sql, sales, (tx) => tx`select * from public.transition_rental_order(${o!.id}, 'CANCELLED', 'x')`)).rejects.toMatchObject({ code: "WE006" });
    const edited = await asUser(sql, sales, (tx) => tx`update public.rental_orders set notes = 'changed by sales' where id = ${o!.id} returning id`);
    expect(edited).toHaveLength(0); // RLS: rental.orders.write
    const [confirmed] = await asUser(sql, manager, (tx) => tx`select * from public.confirm_rental_order(${o!.id})`);
    expect(confirmed!.status).toBe("CONFIRMED");
  });

  it("roles without quotation or order rights cannot create orders", async () => {
    const id = await sentQuotation();
    await accept(id);
    for (const user of [technician, warehouse, accountant]) {
      await expect(toOrder(id, user)).rejects.toMatchObject({ code: "WE006" });
    }
    expect((await toOrder(id, manager))[0]!.quotation_id).toBe(id);
  });

  it("an expired quotation cannot be accepted; the daily job marks it EXPIRED; it can be revised", async () => {
    const expired = await sentQuotation();
    const valid = await sentQuotation();
    const open = await sentQuotation();
    await sql`update public.rental_quotations set valid_until = null where id = ${open}`; // no validity date: never expires
    await endValidity(expired);

    await expect(accept(expired)).rejects.toMatchObject({ code: "WE003", message: expect.stringMatching(/expired on \d{2}\/\d{2}\/\d{4} and can no longer be accepted/) });
    expect(await status(expired)).toBe("SENT");

    // Only people who send quotations (or the job, as the service role) run the expiry.
    await expect(asUser(sql, technician, (tx) => tx`select public.expire_overdue_quotations() as n`)).rejects.toMatchObject({ code: "WE006" });
    const [job] = await asService(sql, (tx) => tx`select public.expire_overdue_quotations() as n`);
    expect(job!.n).toBeGreaterThanOrEqual(1);
    expect(await status(expired)).toBe("EXPIRED");
    expect(await status(valid)).toBe("SENT");
    expect(await status(open)).toBe("SENT");
    expect((await asService(sql, (tx) => tx`select public.expire_overdue_quotations() as n`))[0]!.n).toBe(0); // nothing left to expire

    // EXPIRED: still not acceptable, not convertible, but revisable into a fresh version.
    await expect(accept(expired)).rejects.toMatchObject({ code: "WE003", message: expect.stringMatching(/can no longer be accepted/) });
    await expect(toOrder(expired)).rejects.toMatchObject({ code: "WE003" });
    const [v2] = await asUser(sql, sales, (tx) => tx`select * from public.revise_quotation(${expired})`);
    expect(v2).toMatchObject({ status: "DRAFT", version: 2, supersedes_id: expired });
    expect(new Date(v2!.valid_until).getTime()).toBeGreaterThan(Date.now());

    // Quotations still valid, or without a validity date, are accepted as usual.
    expect((await accept(valid))[0]!.status).toBe("ACCEPTED");
    expect((await accept(open))[0]!.status).toBe("ACCEPTED");
    expect((await toOrder(open))[0]!.quotation_id).toBe(open);
  });

  it("accepted in time stays convertible after the validity date; accepted too late does not", async () => {
    const inTime = await sentQuotation();
    await accept(inTime);
    await sql`update public.rental_quotations set accepted_at = now() - interval '3 days', valid_until = (now() at time zone 'Africa/Tunis')::date - 1 where id = ${inTime}`;
    expect((await toOrder(inTime))[0]!.quotation_id).toBe(inTime);

    const tooLate = await sentQuotation();
    await accept(tooLate);
    await endValidity(tooLate); // as if accepted the day after its validity ended (rows from before this rule)
    await expect(toOrder(tooLate)).rejects.toMatchObject({ code: "WE003", message: expect.stringMatching(/expired on .* before it was accepted/) });
    await expect(toOrder(tooLate, manager)).rejects.toMatchObject({ code: "WE003" });
    expect(await sql`select id from public.rental_orders where quotation_id = ${tooLate}`).toHaveLength(0);
  });
});

/* ───────────────────────── 4. Bulk units damaged on return ───────────────────────── */

describe("bulk units damaged on return are repaired and come back into stock", () => {
  let fx: Fixture;
  const balance = async () => {
    const [b] = await sql`select quantity_total, quantity_on_hand from public.inventory_balances where equipment_id = ${fx.equipmentId} and warehouse_id = ${fx.warehouseId}`;
    return `${b!.quantity_on_hand}/${b!.quantity_total}`;
  };
  const waiting = async () => (await asUser(sql, techManager, (tx) => tx`select public.bulk_units_awaiting_repair(${fx.equipmentId}, ${fx.warehouseId}) as n`))[0]!.n as number;
  const schedule = async (kind: string, quantity: number) => (await asUser(sql, techManager, (tx) =>
    tx`select * from public.schedule_maintenance(${fx.equipmentId}, ${fx.warehouseId}, tstzrange(now(), now() + interval '2 days', '[)'), ${kind}::public.maintenance_kind, null, ${quantity}, 'rental-rules test')`))[0]!.id as string;
  const start = (id: string) => asUser(sql, techManager, (tx) => tx`select * from public.start_maintenance(${id})`);
  const complete = (id: string) => asUser(sql, techManager, (tx) => tx`select * from public.complete_maintenance(${id}, 'done', 12.5)`);

  it("a rental returns 2 of 4 chairs damaged: they are off the shelf and counted as waiting for repair", async () => {
    fx = await createBulkEquipment(sql, { quantity: 10 });
    const [tax] = await sql`select id, rate_percent from public.tax_rates where code = 'TVA19'`;
    const [o] = await sql`insert into public.rental_orders (customer_id, warehouse_id, starts_at, ends_at, status)
      values (${CUSTOMER}, ${fx.warehouseId}, now() - interval '1 day', now() + interval '2 days', 'DRAFT') returning id`;
    await sql`insert into public.rental_order_items (order_id, equipment_id, description, quantity, days, unit_price, tax_rate_id, tax_rate_percent, sort_order)
      values (${o!.id}, ${fx.equipmentId}, 'Chairs', 4, 3, 10, ${tax!.id}, ${tax!.rate_percent}, 1)`;
    await asUser(sql, manager, (tx) => tx`select * from public.confirm_rental_order(${o!.id})`);
    await asUser(sql, warehouse, (tx) => tx`select * from public.transition_rental_order(${o!.id}, 'PREPARING')`);
    const [res] = await sql`select id from public.inventory_reservations where source_id = ${o!.id}`;
    const [alloc] = await asUser(sql, warehouse, (tx) => tx`select * from public.checkout_reservation(${res!.id})`);
    await asUser(sql, warehouse, (tx) => tx`select * from public.transition_rental_order(${o!.id}, 'DISPATCHED')`);
    expect(await balance()).toBe("6/10");
    const [rr] = await asUser(sql, warehouse, (tx) => tx`select * from public.open_rental_return(${o!.id}, 'Client')`);
    await asUser(sql, warehouse, (tx) => tx`select * from public.return_allocation(${alloc!.id}, ${rr!.equipment_return_id}, 2, 2, 0, 'DAMAGED', 'Bent frames', 40, true, 40)`);
    await asUser(sql, warehouse, (tx) => tx`select * from public.finalize_rental_return(${rr!.id})`);
    await asUser(sql, warehouse, (tx) => tx`select * from public.transition_rental_order(${o!.id}, 'COMPLETED')`);
    expect(await balance()).toBe("8/10"); // 2 damaged units are owned but not on the shelf
    expect(await waiting()).toBe(2);
    await expect(asUser(sql, sales, (tx) => tx`select public.bulk_units_awaiting_repair(${fx.equipmentId}, ${fx.warehouseId})`)).rejects.toMatchObject({ code: "WE006" });
  });

  it("preventive maintenance takes units from the shelf, as before, and leaves the damaged ones waiting", async () => {
    const id = await schedule("PREVENTIVE", 1);
    await start(id);
    expect(await balance()).toBe("7/10");
    expect(await waiting()).toBe(2);
    await complete(id);
    expect(await balance()).toBe("8/10");
    expect(await waiting()).toBe(2);
  });

  it("a repair takes a damaged unit (no second stock exit) and brings it back on hand", async () => {
    const id = await schedule("REPAIR", 1);
    const [started] = await start(id);
    expect(started!.status).toBe("IN_PROGRESS");
    expect(await balance(), "the unit was already off the shelf").toBe("8/10");
    expect(await waiting()).toBe(1);
    const [done] = await complete(id);
    expect(done!.status).toBe("COMPLETED");
    expect(await balance()).toBe("9/10");
    expect(await waiting()).toBe(1);
    const moves = await sql`select movement_type, quantity from public.inventory_movements where reference_type = 'MAINTENANCE' and reference_id = ${id}`;
    expect(moves.map((m) => `${m.movement_type}:${m.quantity}`)).toEqual(["MAINTENANCE_IN:1"]);
  });

  it("a repair recorded as done without having been started also brings the damaged unit back", async () => {
    const id = await schedule("REPAIR", 1);
    await complete(id);
    expect(await balance()).toBe("10/10");
    expect(await waiting()).toBe(0);
  });

  it("a repair larger than the damaged units takes the rest from the shelf; everything comes back", async () => {
    // One more damaged unit through a second rental return would be the same path; here nothing is waiting any more.
    const id = await schedule("REPAIR", 2);
    await start(id);
    expect(await balance(), "no damaged unit waiting: both units leave the shelf").toBe("8/10");
    expect(await waiting()).toBe(0);
    await complete(id);
    expect(await balance()).toBe("10/10");
    // A repair that was never started, with nothing waiting, moves nothing.
    const idle = await schedule("REPAIR", 1);
    await complete(idle);
    expect(await balance()).toBe("10/10");
  });

  it("mixed repair: one damaged unit waiting and one faulty unit taken from the shelf", async () => {
    // Put one unit back among the damaged ones the way a return does (RETURN is not needed: it is on the shelf).
    await sql`insert into public.inventory_movements (equipment_id, warehouse_id, movement_type, quantity, reference_type, reason) values (${fx.equipmentId}, ${fx.warehouseId}, 'MAINTENANCE_OUT', 1, 'INSPECTION', 'Damaged on return')`;
    expect(await balance()).toBe("9/10");
    expect(await waiting()).toBe(1);
    const id = await schedule("REPAIR", 2);
    await start(id);
    expect(await balance(), "one unit was waiting, one more leaves the shelf").toBe("8/10");
    expect(await waiting()).toBe(0);
    await complete(id);
    expect(await balance()).toBe("10/10");
    expect(await waiting()).toBe(0);
  });
});
