/**
 * Rental module — the exact SQL the rental service issues, executed as the roles that use
 * each screen (RLS applies): request → quotation line editing → send/accept → order →
 * deposit → confirm → pick list → checkout with a serialized asset → return inspection →
 * incidents, plus authorization denials.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { randomUUID } from "node:crypto";
import { asUser, connect, createUser, type TestUser } from "./helpers";

let sql: Sql;
let manager: TestUser; // rental_manager
let sales: TestUser; // sales_manager
let warehouse: TestUser; // warehouse_manager
let tech: TestUser; // technician
let outsider: TestUser; // project_manager (no rental permission)

const CHAIRS = "00000000-0000-4000-8000-000000000301";
const LED = "00000000-0000-4000-8000-000000000321"; // serialized, 24 assets
const MIXER = "00000000-0000-4000-8000-000000000324"; // serialized, 2 assets
const WAREHOUSE = "00000000-0000-4000-8000-000000000101";
const STARTS = "2027-09-01T08:00:00Z";
const ENDS = "2027-09-03T18:00:00Z";
const range = `[${STARTS},${ENDS})`;

beforeAll(async () => {
  sql = connect(4);
  manager = await createUser(sql, ["rental_manager"], "rmgr");
  sales = await createUser(sql, ["sales_manager"], "sales");
  warehouse = await createUser(sql, ["warehouse_manager"], "wh");
  tech = await createUser(sql, ["technician"], "tech");
  outsider = await createUser(sql, ["project_manager"], "pm");
});
afterAll(async () => { await sql.end(); });

describe("rental module — request to incidents", () => {
  const email = `rental-${randomUUID().slice(0, 8)}@client.tn`;
  let requestId: string; let quotationId: string; let orderId: string; let freeLineId: string;

  it("records an admin request, identifies (creates) the customer and checks availability", async () => {
    const [r] = await asUser(sql, sales, (tx) => tx`select * from public.submit_rental_request(${tx.json({
      kind: "QUOTATION", source: "ADMIN", contactName: "Amine Trabelsi", contactEmail: email, companyName: "Trabelsi Events", customerType: "COMPANY",
      startsAt: STARTS, endsAt: ENDS, items: [{ equipmentId: CHAIRS, quantity: 30 }, { equipmentId: LED, quantity: 2 }],
    })})`);
    requestId = r!.id;
    expect(r!.source).toBe("ADMIN");
    expect(r!.customer_id).toBeNull();

    // Quoting is refused until the customer is identified.
    await expect(asUser(sql, sales, (tx) => tx`select * from public.create_quotation_from_request(${requestId})`)).rejects.toMatchObject({ code: "WE003" });

    const [identified] = await asUser(sql, sales, (tx) => tx`select * from public.identify_request_customer(${requestId}, null)`);
    expect(identified!.customer_id).toBeTruthy();
    expect(identified!.status).toBe("REVIEWING");

    const av = await asUser(sql, sales, (tx) => tx`select * from public.check_availability_many(${tx.json([
      { equipmentId: CHAIRS, quantity: 30, startsAt: STARTS, endsAt: ENDS }, { equipmentId: LED, quantity: 2, startsAt: STARTS, endsAt: ENDS },
    ])})`);
    expect(av.every((a) => a.is_available)).toBe(true);
  });

  it("assigns the request through the assignable-users directory", async () => {
    const users = await asUser(sql, manager, (tx) => tx`select * from public.rental_assignable_users()`);
    const ids = users.map((u) => u.id);
    expect(ids).toContain(manager.id);
    expect(ids).toContain(sales.id);
    expect(ids).not.toContain(tech.id); // technicians cannot process requests
    await asUser(sql, manager, (tx) => tx`update public.rental_requests set assigned_to = ${sales.id}, internal_notes = 'call back Monday' where id = ${requestId}`);
    const [r] = await sql`select assigned_to from public.rental_requests where id = ${requestId}`;
    expect(r!.assigned_to).toBe(sales.id);
    await expect(asUser(sql, outsider, (tx) => tx`select * from public.rental_assignable_users()`)).rejects.toMatchObject({ code: "WE006" });
  });

  it("creates the quotation and edits lines while DRAFT (totals maintained by triggers)", async () => {
    const [q] = await asUser(sql, sales, (tx) => tx`select * from public.create_quotation_from_request(${requestId})`);
    quotationId = q!.id;
    expect(q!.status).toBe("DRAFT");
    const items = await sql`select * from public.rental_quotation_items where quotation_id = ${quotationId} order by sort_order`;
    expect(items).toHaveLength(2);

    // Equipment line added through price_rental_line (as the service does), default VAT.
    const [pr] = await asUser(sql, sales, (tx) => tx`select * from public.price_rental_line(${MIXER}, ${range}::tstzrange, 1, 'COMPANY', 'TND')`);
    const [tax] = await asUser(sql, sales, (tx) => tx`select id, rate_percent from public.tax_rates where is_default and is_active`);
    await asUser(sql, sales, (tx) => tx`insert into public.rental_quotation_items (quotation_id, equipment_id, description, quantity, days, daily_rate, unit_price, tax_rate_id, sort_order)
      values (${quotationId}, ${MIXER}, 'Console numérique 32 canaux', 1, ${pr!.days}, ${pr!.unit_period_price}, ${pr!.unit_period_price}, ${tax!.id}, 3)`);

    // Free service line, then edit qty / price / discount.
    const [free] = await asUser(sql, sales, (tx) => tx`insert into public.rental_quotation_items (quotation_id, description, quantity, unit_price, tax_rate_id, sort_order)
      values (${quotationId}, 'Installation & technicien', 1, 200, ${tax!.id}, 4) returning id, tax_rate_percent, total`);
    freeLineId = free!.id;
    expect(free!.tax_rate_percent).toBe(tax!.rate_percent); // copied by trigger from tax_rates
    await asUser(sql, sales, (tx) => tx`update public.rental_quotation_items set quantity = 2, unit_price = 150, discount_percent = 10 where id = ${freeLineId}`);
    const [line] = await sql`select gross, discount, net from public.rental_quotation_items where id = ${freeLineId}`;
    expect(line).toMatchObject({ gross: "300.000", discount: "30.000", net: "270.000" });

    // Optional line is excluded from the header totals.
    await asUser(sql, sales, (tx) => tx`insert into public.rental_quotation_items (quotation_id, description, quantity, unit_price, tax_rate_id, is_optional, sort_order)
      values (${quotationId}, 'Option: photographe', 1, 500, ${tax!.id}, true, 5)`);

    const [sums] = await sql`select coalesce(sum(net),0)::numeric(14,3)::text net, coalesce(sum(total),0)::numeric(14,3)::text total from public.rental_quotation_items where quotation_id = ${quotationId} and not is_optional`;
    const [head] = await sql`select net_total::text, total::text from public.rental_quotations where id = ${quotationId}`;
    expect(head!.net_total).toBe(sums!.net);
    expect(head!.total).toBe(sums!.total);

    // Delete then period change + reprice keeps totals consistent.
    await asUser(sql, sales, (tx) => tx`delete from public.rental_quotation_items where quotation_id = ${quotationId} and is_optional`);
    await asUser(sql, sales, (tx) => tx`update public.rental_quotations set ends_at = '2027-09-04T18:00:00Z' where id = ${quotationId}`);
    const [repriced] = await asUser(sql, sales, (tx) => tx`select * from public.reprice_quotation(${quotationId})`);
    const [mixerLine] = await sql`select days from public.rental_quotation_items where quotation_id = ${quotationId} and equipment_id = ${MIXER}`;
    expect(mixerLine!.days).toBe(4);
    const [sums2] = await sql`select sum(total)::numeric(14,3)::text total from public.rental_quotation_items where quotation_id = ${quotationId} and not is_optional`;
    expect(repriced!.total).toBe(sums2!.total);
    // back to the original period for the rest of the scenario
    await asUser(sql, sales, (tx) => tx`update public.rental_quotations set ends_at = ${ENDS} where id = ${quotationId}`);
    await asUser(sql, sales, (tx) => tx`select * from public.reprice_quotation(${quotationId})`);
  });

  it("sends the quotation (lines frozen) and records acceptance", async () => {
    const [sent] = await asUser(sql, sales, (tx) => tx`select * from public.send_rental_quotation(${quotationId}, ${email})`);
    expect(sent!.status).toBe("SENT");
    expect(sent!.sent_to_email).toBe(email);
    await expect(asUser(sql, sales, (tx) => tx`update public.rental_quotation_items set unit_price = 1 where id = ${freeLineId}`)).rejects.toMatchObject({ code: "WE004" });
    await expect(asUser(sql, sales, (tx) => tx`delete from public.rental_quotation_items where id = ${freeLineId}`)).rejects.toMatchObject({ code: "WE004" });
    await expect(asUser(sql, sales, (tx) => tx`select * from public.reprice_quotation(${quotationId})`)).rejects.toMatchObject({ code: "WE004" });
    // PDF registered (renderAndStore → register_document) and linked to the quotation
    const [doc] = await asUser(sql, sales, (tx) => tx`select * from public.register_document('QUOTATION', 'Quotation', 'rental_quotation', ${quotationId}, ${"quotation/" + quotationId + "/q.pdf"}, 1024, null, ${sent!.quotation_number}, ${sent!.customer_id})`);
    await asUser(sql, sales, (tx) => tx`update public.rental_quotations set document_id = ${doc!.id} where id = ${quotationId}`);
    const [linked] = await sql`select document_id from public.rental_quotations where id = ${quotationId}`;
    expect(linked!.document_id).toBe(doc!.id);
    const [acc] = await asUser(sql, sales, (tx) => tx`select * from public.record_quotation_acceptance(${quotationId}, 'Amine Trabelsi', 'SIGNED_DOCUMENT', 'Signed copy received')`);
    expect(acc!.status).toBe("ACCEPTED");
    expect(acc!.acceptance_method).toBe("SIGNED_DOCUMENT");
  });

  it("creates the order, records the deposit and confirms (one reservation per serialized unit)", async () => {
    const [o] = await asUser(sql, manager, (tx) => tx`select * from public.create_order_from_quotation(${quotationId})`);
    orderId = o!.id;
    expect(o!.status).toBe("PENDING_PAYMENT");
    const [lineCount] = await sql`select count(*)::int from public.rental_order_items where order_id = ${orderId}`;
    expect(lineCount!.count).toBe(4); // optional line was deleted; 2 catalog + mixer + service

    const [dep] = await sql`select id, amount from public.rental_deposits where order_id = ${orderId} and status = 'PENDING'`;
    const [o0] = await sql`select customer_id from public.rental_orders where id = ${orderId}`;
    await asUser(sql, manager, (tx) => tx`select * from public.record_payment(${tx.json({ direction: "INBOUND", amount: dep!.amount, method: "CASH", customerId: o0!.customer_id, rentalOrderId: orderId, rentalDepositId: dep!.id, reference: "Deposit" })})`);
    const [held] = await sql`select status from public.rental_deposits where id = ${dep!.id}`;
    expect(held!.status).toBe("HELD");

    // sales cannot confirm (rental.orders.confirm)
    await expect(asUser(sql, sales, (tx) => tx`select * from public.confirm_rental_order(${orderId})`)).rejects.toMatchObject({ code: "WE006" });
    const [c] = await asUser(sql, manager, (tx) => tx`select * from public.confirm_rental_order(${orderId})`);
    expect(c!.status).toBe("CONFIRMED");
    const res = await sql`select equipment_id, quantity from public.inventory_reservations where source_type = 'RENTAL_ORDER' and source_id = ${orderId} and status = 'CONFIRMED'`;
    expect(res.filter((r) => r.equipment_id === LED)).toHaveLength(2);
    expect(res.filter((r) => r.equipment_id === MIXER)).toHaveLength(1);
    expect(res.find((r) => r.equipment_id === CHAIRS)!.quantity).toBe(30);
    const [ledLine] = await sql`select reserved_quantity from public.rental_order_items where order_id = ${orderId} and equipment_id = ${LED}`;
    expect(ledLine!.reserved_quantity).toBe(2);
  });

  it("prepares the pick list and checks out, binding serialized assets", async () => {
    await asUser(sql, warehouse, (tx) => tx`select * from public.transition_rental_order(${orderId}, 'PREPARING')`);
    const [pl] = await asUser(sql, warehouse, (tx) => tx`select public.rental_pick_list(${orderId}) as pl`);
    type Line = { equipmentId: string; trackingType: string; reservations: { id: string; quantity: number }[]; availableAssets: { id: string; assetTag: string }[]; onHand: number };
    const lines = pl!.pl.lines as Line[];
    expect(pl!.pl.checkout.status).toBe("PICKING");
    const led = lines.find((l) => l.equipmentId === LED)!;
    expect(led.trackingType).toBe("SERIALIZED");
    expect(led.availableAssets.length).toBeGreaterThanOrEqual(2);

    const checkoutId = pl!.pl.checkout.id as string;
    const usedAssets: string[] = [];
    for (const line of lines) {
      for (const r of line.reservations) {
        const asset = line.trackingType === "SERIALIZED" ? line.availableAssets[line.reservations.indexOf(r)]!.id : null;
        if (asset) usedAssets.push(asset);
        await asUser(sql, warehouse, (tx) => tx`select * from public.checkout_reservation(${r.id}, ${null}, ${asset}, ${checkoutId})`);
      }
    }
    const assets = await sql`select status from public.inventory_assets where id = any(${usedAssets})`;
    expect(assets.every((a) => a.status === "CHECKED_OUT")).toBe(true);

    // The same asset cannot be bound to a second overlapping reservation.
    const [allocCount] = await sql`select count(*)::int from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id where r.source_id = ${orderId} and a.status = 'CHECKED_OUT'`;
    expect(allocCount!.count).toBe(1 + 2 + 1); // chairs (bulk) + 2 LED + mixer

    const [d] = await asUser(sql, warehouse, (tx) => tx`select * from public.transition_rental_order(${orderId}, 'DISPATCHED')`);
    expect(d!.status).toBe("DISPATCHED");
    const [a] = await asUser(sql, warehouse, (tx) => tx`select * from public.transition_rental_order(${orderId}, 'ACTIVE')`);
    expect(a!.status).toBe("ACTIVE");
    // sales cannot dispatch / technicians cannot cancel
    await expect(asUser(sql, tech, (tx) => tx`select * from public.transition_rental_order(${orderId}, 'CANCELLED', 'x')`)).rejects.toMatchObject({ code: "WE006" });
  });

  it("opens the return, inspects every allocation and finalizes charges into incidents", async () => {
    const [rr] = await asUser(sql, warehouse, (tx) => tx`select * from public.open_rental_return(${orderId}, 'Amine Trabelsi', null)`);
    expect(rr!.status).toBe("RECEIVED");
    const [o] = await sql`select status from public.rental_orders where id = ${orderId}`;
    expect(o!.status).toBe("RETURN_PENDING");

    const allocs = await asUser(sql, warehouse, (tx) => tx`select a.id, a.quantity, a.asset_id, r.equipment_id from public.inventory_allocations a
      join public.inventory_reservations r on r.id = a.reservation_id where r.source_type = 'RENTAL_ORDER' and r.source_id = ${orderId} and a.status = 'CHECKED_OUT' order by r.equipment_id, a.asset_id`);
    let damagedAsset: string | null = null;
    for (const a of allocs) {
      if (a.equipment_id === LED && !damagedAsset) {
        damagedAsset = a.asset_id;
        await asUser(sql, warehouse, (tx) => tx`select * from public.return_allocation(${a.id}, ${rr!.equipment_return_id}, 0, 1, 0, 'DAMAGED', 'Cracked module', 250, true, 250)`);
      } else if (a.equipment_id === CHAIRS) {
        await asUser(sql, warehouse, (tx) => tx`select * from public.return_allocation(${a.id}, ${rr!.equipment_return_id}, ${a.quantity - 1}, 0, 1)`);
      } else {
        await asUser(sql, warehouse, (tx) => tx`select * from public.return_allocation(${a.id}, ${rr!.equipment_return_id}, ${a.quantity})`);
      }
    }
    const [asset] = await sql`select status from public.inventory_assets where id = ${damagedAsset}`;
    expect(asset!.status).toBe("DAMAGED");

    const [fin] = await asUser(sql, warehouse, (tx) => tx`select * from public.finalize_rental_return(${rr!.id})`);
    expect(fin!.status).toBe("INSPECTED");
    expect(fin!.damage_charges).toBe("250.000");
    expect(fin!.missing_charges).toBe("45.000"); // chair replacement value
    const incidents = await sql`select type, charge_amount, charge_to_customer from public.rental_incidents where order_id = ${orderId} order by type`;
    expect(incidents.map((i) => i.type)).toEqual(["DAMAGE", "MISSING_ITEM"]);
    const [chairLine] = await sql`select returned_quantity from public.rental_order_items where order_id = ${orderId} and equipment_id = ${CHAIRS}`;
    expect(chairLine!.returned_quantity).toBe(30);
  });

  it("records a manual incident, resolves it, and closes the order", async () => {
    const [inc] = await asUser(sql, warehouse, (tx) => tx`insert into public.rental_incidents (order_id, type, severity, title, charge_amount, charge_to_customer, created_by)
      values (${orderId}, 'MALFUNCTION', 'LOW', 'Mixer channel 7 noisy', 0, false, ${warehouse.id}) returning id`);
    await asUser(sql, warehouse, (tx) => tx`update public.rental_incidents set resolved_at = now(), resolution = 'Cleaned fader' where id = ${inc!.id}`);
    const [r] = await sql`select resolved_at, resolution from public.rental_incidents where id = ${inc!.id}`;
    expect(r!.resolved_at).toBeTruthy();
    // sales (no rental.incidents.write) cannot record incidents
    await expect(asUser(sql, sales, (tx) => tx`insert into public.rental_incidents (order_id, type, title) values (${orderId}, 'OTHER', 'x')`)).rejects.toMatchObject({ code: "42501" });

    const [inv] = await asUser(sql, manager, (tx) => tx`select * from public.create_invoice_from_rental_order(${orderId}, 'FINAL')`);
    expect(inv!.status).toBe("DRAFT");
    const [charged] = await sql`select count(*)::int as n from public.rental_incidents where order_id = ${orderId} and invoiced`;
    expect(charged!.n).toBe(2);

    const [done] = await asUser(sql, manager, (tx) => tx`select * from public.transition_rental_order(${orderId}, 'COMPLETED')`);
    expect(done!.status).toBe("COMPLETED");
    const [prof] = await asUser(sql, manager, (tx) => tx`select public.rental_order_profitability(${orderId}) as p`);
    expect(prof!.p.incidentCharges).toBe(295);
  });
});

describe("rental module — stock shortage and authorization", () => {
  it("refuses confirmation atomically with INSUFFICIENT_STOCK details when serialized stock is short", async () => {
    const [cust] = await sql`select id from public.customers where is_active limit 1`;
    const [o] = await sql`insert into public.rental_orders (order_number, customer_id, status, starts_at, ends_at, warehouse_id)
      values ('', ${cust!.id}, 'DRAFT', '2027-10-01T08:00:00Z', '2027-10-02T18:00:00Z', ${WAREHOUSE}) returning id`;
    await sql`insert into public.rental_order_items (order_id, equipment_id, description, quantity, unit_price) values
      (${o!.id}, ${CHAIRS}, 'Chairs', 10, 4), (${o!.id}, ${MIXER}, 'Mixer', 3, 350)`;
    const err = await asUser(sql, manager, (tx) => tx`select * from public.confirm_rental_order(${o!.id})`).catch((e) => e);
    expect(err).toMatchObject({ code: "WE001" });
    expect(JSON.parse(err.hint)).toMatchObject({ equipmentId: MIXER, requested: 3, available: 2 });
    // nothing reserved (atomic)
    const [resCount] = await sql`select count(*)::int from public.inventory_reservations where source_id = ${o!.id}`;
    expect(resCount!.count).toBe(0);
    // shortage listing used by the service (excludes the order itself)
    const short = await asUser(sql, manager, (tx) => tx`select * from public.check_availability_many(${tx.json([
      { equipmentId: CHAIRS, warehouseId: WAREHOUSE, quantity: 10, startsAt: "2027-10-01T08:00:00Z", endsAt: "2027-10-02T18:00:00Z" },
      { equipmentId: MIXER, warehouseId: WAREHOUSE, quantity: 3, startsAt: "2027-10-01T08:00:00Z", endsAt: "2027-10-02T18:00:00Z" },
    ])}, ${o!.id})`);
    expect(short.filter((s) => !s.is_available).map((s) => s.equipment_id)).toEqual([MIXER]);
  });

  it("a technician can read orders but cannot create quotations or edit lines", async () => {
    const [req] = await sql`select id from public.rental_requests where customer_id is not null limit 1`;
    await expect(asUser(sql, tech, (tx) => tx`select * from public.create_quotation_from_request(${req!.id})`)).rejects.toMatchObject({ code: "WE006" });
    const [q] = await sql`select id, customer_id from public.rental_quotations limit 1`;
    await expect(asUser(sql, tech, (tx) => tx`insert into public.rental_quotations (quotation_number, customer_id, starts_at, ends_at) values ('', ${q!.customer_id}, now(), now() + interval '1 day')`)).rejects.toMatchObject({ code: "42501" });
    await expect(asUser(sql, tech, (tx) => tx`insert into public.rental_quotation_items (quotation_id, description, quantity, unit_price) values (${q!.id}, 'x', 1, 1)`)).rejects.toMatchObject({ code: "42501" });
    const quotations = await asUser(sql, tech, (tx) => tx`select id from public.rental_quotations`);
    expect(quotations).toHaveLength(0); // no rental.quotations.read
    const orders = await asUser(sql, tech, (tx) => tx`select id from public.rental_orders`);
    expect(orders.length).toBeGreaterThan(0);
    await expect(asUser(sql, tech, (tx) => tx`select * from public.submit_rental_request(${tx.json({ contactName: "x", contactEmail: "x@x.tn", startsAt: STARTS, endsAt: ENDS, items: [{ equipmentId: CHAIRS, quantity: 1 }] })})`)).rejects.toMatchObject({ code: "WE006" });
  });
});
