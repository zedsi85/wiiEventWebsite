/**
 * Rental lifecycle simulation: catalog and stock setup → website booking → quotation → order and reservations →
 * warehouse checkout and delivery → partial returns with damage and loss → invoice, payment and deposit → close.
 * Every step goes through the HTTP API the admin UI calls, as the role that would do it.
 * Business rules of migration 0026 are asserted on the way: sales creates the order (stage 4), a damaged bulk unit is
 * repaired back into stock (6), a kept deposit is deducted from the final invoice (7), an expired quotation stops (9),
 * operational roles do not see rental prices (10).
 *
 *   cd apps/admin && NODE_OPTIONS=--experimental-websocket npx playwright test tests/e2e/lifecycle/rental-lifecycle.spec.ts
 */
import { test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { at, expect, expectPdf, publicPost, resetRateLimits, signInAs, sqlQuery, type Actor } from "./harness";

/* ───────────────────────── Own arithmetic (millimes) ───────────────────────── */

const VAT = 19;
/** Decimal amount → integer millimes. */
const mm = (v: unknown) => Math.round(Number(v) * 1000);
/** Line totals as documented: gross = qty × unit; discount = gross × % + fixed (capped); tax = net × rate; each rounded to the millime. */
function lineTotals(qty: number, unitMm: number, discountPercent = 0, discountAmountMm = 0, vatPercent = VAT) {
  const gross = Math.round(qty * unitMm);
  const discount = Math.min(gross, Math.round((gross * discountPercent) / 100) + discountAmountMm);
  const net = gross - discount;
  const tax = Math.round((net * vatPercent) / 100);
  return { gross, discount, net, tax, total: net + tax };
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

interface Grid { daily: number; weekend: number | null; weekly: number | null; deposit: number }
/** Tunis is UTC+1 all year. */
function tunis(iso: string) {
  const d = new Date(new Date(iso).getTime() + 3_600_000);
  return { day: Math.floor(d.getTime() / 86_400_000), isoDow: d.getUTCDay() === 0 ? 7 : d.getUTCDay(), midnight: d.getUTCHours() === 0 && d.getUTCMinutes() === 0 };
}
/** Billable days = started Tunis calendar days. */
function rentalDays(startsAt: string, endsAt: string) {
  const s = tunis(startsAt), e = tunis(endsAt);
  return Math.max(1, e.midnight ? e.day - s.day : e.day - s.day + 1);
}
/** Price of one unit for the whole period from the day / weekend / week grid (no price rule applies to this data). */
function periodPrice(g: Grid, startsAt: string, endsAt: string) {
  const days = rentalDays(startsAt, endsAt);
  const dow = tunis(startsAt).isoDow;
  if (g.weekend != null && days <= 3 && (dow === 5 || dow === 6)) return Math.min(g.weekend, g.daily * days);
  if (g.weekly != null && days >= 7) return Math.floor(days / 7) * g.weekly + Math.min(g.weekly, (days % 7) * g.daily);
  return g.daily * days;
}

/* ───────────────────────── Scenario data ───────────────────────── */

const ts = Date.now();
const tag = String(ts).slice(-7);
const CHAIR: Grid = { daily: 2500, weekend: 4000, weekly: 12_000, deposit: 5000 };
const TABLE: Grid = { daily: 8750, weekend: 14_000, weekly: 40_000, deposit: 20_000 };
const SPEAKER: Grid = { daily: 60_000, weekend: 100_000, weekly: 300_000, deposit: 250_000 };
const CHAIR_REPLACEMENT = 45_000;
const money = (millimes: number) => (millimes / 1000).toFixed(3);
const grid = (g: Grid) => ({ dailyPrice: money(g.daily), weekendPrice: g.weekend == null ? null : money(g.weekend), weeklyPrice: g.weekly == null ? null : money(g.weekly), depositAmount: money(g.deposit) });

/** First Tuesday at least three weeks out, so the main period (Tue 09:00 → Thu 18:00 Tunis, 3 days) uses the daily rate. */
const base = (() => { for (let d = 21; ; d++) if (new Date(at(d)).getUTCDay() === 2) return d; })();
const P1 = { startsAt: at(base, 8), endsAt: at(base + 2, 17) };
const WEEKEND = { startsAt: at(base + 3, 8), endsAt: at(base + 5, 17) }; // Fri → Sun
const WEEK = { startsAt: at(base + 7, 8), endsAt: at(base + 13, 17) }; // 7 days
const EIGHT_DAYS = { startsAt: at(base + 7, 8), endsAt: at(base + 14, 17) };
const AFTER_P1 = { startsAt: P1.endsAt, endsAt: at(base + 4, 17) }; // starts the instant P1 ends
const OVERLAP_P1 = { startsAt: at(base + 1, 8), endsAt: at(base + 3, 17) };
const dateOf = (iso: string) => iso.slice(0, 10);

/**
 * In dev mode the first request to a route compiles it, which on a busy machine can exceed the harness' 90 s request
 * timeout. Each stage first sends a harmless GET to the routes it is about to use (a POST-only route answers 405).
 */
const NIL = "00000000-0000-4000-8000-000000000000";
const Q0 = `/rental-quotations/${NIL}`, O0 = `/rental-orders/${NIL}`, R0 = `/rentals/requests/${NIL}`;
const ROUTES = {
  setup: ["/warehouses", "/categories", "/equipment", `/equipment/${NIL}`, `/equipment/${NIL}/pricing`, "/catalog/price", "/catalog/price-rules", "/inventory/movements", "/inventory/assets", "/inventory/balances", "/availability"],
  website: ["/public/availability", "/public/quote", "/public/rental-requests", "/rentals/requests", R0, `/leads/${NIL}`],
  quotation: ["/rentals/assignable-users", `${R0}/identify-customer`, `${R0}/quotation`, `${R0}/decline`, `/customers/${NIL}`, "/rental-quotations", Q0, `${Q0}/items`, `${Q0}/items/${NIL}`, `${Q0}/pdf`, `${Q0}/send`, `${Q0}/accept`, `${Q0}/reject`, `${Q0}/revise`, `${Q0}/order`],
  order: ["/rental-orders", O0, `${O0}/confirm`, `${O0}/transition`, `${O0}/deposit/payment`, `${O0}/deposit/settle`, "/rentals/availability-calendar", "/rental-orders/calendar"],
  warehouse: [`${O0}/pick-list`, `${O0}/pick-list/pdf`, `${O0}/checkout`, "/logistics/deliveries", `/logistics/deliveries/${NIL}`, `/logistics/deliveries/${NIL}/pdf`, `/logistics/deliveries/${NIL}/transition`],
  returns: [`${O0}/returns`, `${O0}/returns/${NIL}/inspect`, `${O0}/returns/${NIL}/finalize`, `${O0}/incidents`, `${O0}/incidents/${NIL}`, "/inventory/maintenance", `/inventory/maintenance/${NIL}/start`, `/inventory/maintenance/${NIL}/complete`],
  money: [`${O0}/invoices`, `${O0}/profitability`, "/invoices", `/invoices/${NIL}`, `/invoices/${NIL}/issue`, `/invoices/${NIL}/items/${NIL}`, `/invoices/${NIL}/pdf`, "/payments"],
  trail: ["/audit", "/activity"],
};

/**
 * The dev server is shared: it is sometimes restarted or drops a connection while compiling. A request that never
 * reached it (connection reset or refused) is sent again; a read is also repeated after a timeout. A write that
 * timed out is never repeated, because it may have been applied.
 */
const DROPPED = /ECONNRESET|socket hang up|ECONNREFUSED|ERR_CONNECTION_RESET|ERR_CONNECTION_REFUSED|ERR_EMPTY_RESPONSE/;
async function retry<T>(fn: () => Promise<T>, read = false): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); } catch (e) {
      const message = String((e as Error).message);
      if (attempt >= 4 || !(DROPPED.test(message) || (read && /Timeout \d+ms exceeded/.test(message)))) throw e;
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}
function resilient(a: Actor): Actor {
  return {
    ...a,
    get: (p) => retry(() => a.get(p), true), post: (p, b, o) => retry(() => a.post(p, b, o)), patch: (p, b) => retry(() => a.patch(p, b)),
    put: (p, b) => retry(() => a.put(p, b)), del: (p) => retry(() => a.del(p)), raw: (m, p, b, h) => retry(() => a.raw(m, p, b, h), m === "GET"),
    expectError: (m, p, st, b) => retry(() => a.expectError(m, p, st, b), m === "GET"), open: (p) => retry(() => a.open(p), true),
  };
}

const customer = { name: `Leila Sim ${tag}`, email: `leila.sim.${ts}@example.tn`, phone: "+216 20 123 456", company: `Studio Sim ${tag}` };

test.describe.serial("Rental lifecycle — website request to closed order", () => {
  // The dev server is shared by three simulations and can take 10+ s per request: generous per-stage budget.
  test.setTimeout(1_800_000);

  let tech: Actor, wh: Actor, sales: Actor, rental: Actor, accountant: Actor, technician: Actor, gm: Actor;
  /** A website visitor: no session, only the public API. */
  let visitor: Actor;
  /** Everything the stages hand to each other. */
  const S: Record<string, any> = {};
  /** Judgment calls and role observations (reported, not asserted). */
  const notes: string[] = [];
  const note = (text: string) => { notes.push(text); test.info().annotations.push({ type: "observation", description: text }); };

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(600_000);
    // One at a time, with a retry: the dev server is shared and a sign-in can exceed its 60 s wait.
    const signIn = async (role: Parameters<typeof signInAs>[1]) => {
      for (let attempt = 1; ; attempt++) {
        try {
          const actor = await signInAs(browser, role);
          // RENTAL_SIM_SKIP_PAGES=1 runs the API flow only (quick re-runs while debugging); the full run opens every page.
          if (process.env.RENTAL_SIM_SKIP_PAGES) actor.open = async () => {};
          return resilient(actor);
        } catch (e) { if (attempt >= 5) throw e; }
      }
    };
    tech = await signIn("technical_manager");
    wh = await signIn("warehouse_manager");
    sales = await signIn("sales_manager");
    rental = await signIn("rental_manager");
    accountant = await signIn("accountant");
    technician = await signIn("technician");
    gm = await signIn("general_manager");
    visitor = { context: await browser.newContext() } as Actor;
  });

  test.afterAll(async () => {
    if (notes.length) console.log(`\nObservations:\n${notes.map((n) => ` - ${n}`).join("\n")}\n`);
    await Promise.all([tech, wh, sales, rental, accountant, technician, gm, visitor].filter(Boolean).map((a) => a.context.close()));
  });

  const warm = async (...groups: string[][]) => {
    for (const path of groups.flat()) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try { await rental.raw("GET", `/api/v1${path}`); break; } catch { /* still compiling: ask again */ }
      }
    }
  };

  const balance = async (equipmentId: string) => {
    const r = await wh.get(`/api/v1/inventory/balances?equipmentId=${equipmentId}`);
    const row = r.data.find((b: any) => (b.equipment_id ?? b.equipment?.id) === equipmentId) ?? r.data[0];
    return { total: Number(row?.quantity_total ?? 0), onHand: Number(row?.quantity_on_hand ?? 0) };
  };
  /** Free units of each item for a period, from the admin availability check. */
  const available = async (period: { startsAt: string; endsAt: string }, excludeSourceId?: string) => {
    const r = await rental.post("/api/v1/availability", {
      items: [S.chairs, S.tables, S.speakers].map((equipmentId: string) => ({ equipmentId, quantity: 1, ...period })), ...(excludeSourceId ? { excludeSourceId } : {}),
    });
    const by = new Map<string, number>(r.data.items.map((x: any) => [x.equipment_id, Number(x.available)]));
    return { chairs: by.get(S.chairs)!, tables: by.get(S.tables)!, speakers: by.get(S.speakers)! };
  };
  const reservations = (orderId: string) =>
    sqlQuery<{ equipment_id: string; quantity: number; status: string; asset_id: string | null }>(
      "select equipment_id, quantity, status, asset_id from public.inventory_reservations where source_type = 'RENTAL_ORDER' and source_id = $1 order by quantity desc", [orderId]);

  /** A phone booking taken by the rental manager for the same customer, driven to an order awaiting confirmation. */
  async function phoneOrder(items: { equipmentId: string; quantity: number }[], period: { startsAt: string; endsAt: string }) {
    const req = await rental.post("/api/v1/rentals/requests", {
      kind: "BOOKING", source: "PHONE", customerId: S.customerId, contactName: customer.name, contactEmail: customer.email, contactPhone: customer.phone, ...period, items,
    }, { idempotencyKey: randomUUID() });
    expect(req.data.source).toBe("PHONE");
    const q = await rental.post(`/api/v1/rentals/requests/${req.data.id}/quotation`, {}, { idempotencyKey: randomUUID() });
    await rental.post(`/api/v1/rental-quotations/${q.data.id}/send`, {});
    await rental.post(`/api/v1/rental-quotations/${q.data.id}/accept`, { acceptedByName: customer.name, method: "VERBAL" });
    const o = await rental.post(`/api/v1/rental-quotations/${q.data.id}/order`, {}, { idempotencyKey: randomUUID() });
    return { requestId: req.data.id as string, quotationId: q.data.id as string, orderId: o.data.id as string, orderNumber: o.data.orderNumber as string, status: o.data.status as string };
  }

  /* ═════════════════════════ 1. Catalog and stock ═════════════════════════ */

  test("1 · setup: category, priced equipment, stock received (technical_manager, warehouse_manager)", async () => {
    await warm(ROUTES.setup);
    const wRes = await wh.get("/api/v1/warehouses");
    const warehouse = wRes.data.find((w: any) => w.is_default) ?? wRes.data[0];
    S.warehouseId = warehouse.id;

    const cat = await tech.post("/api/v1/categories", { name: `Sim rental ${tag}`, description: "Lifecycle simulation" });
    S.categoryId = cat.data.id;

    // Technical manager owns catalog and pricing.
    const chairs = await tech.post("/api/v1/equipment", {
      name: `Sim chaise pliante ${tag}`, categoryId: S.categoryId, trackingType: "BULK", unit: "piece", replacementValue: money(CHAIR_REPLACEMENT), pricing: grid(CHAIR),
    }, { idempotencyKey: randomUUID() });
    S.chairs = chairs.data.id;
    expect(chairs.data.tracking_type).toBe("BULK");
    expect(mm(chairs.data.current_price.daily_price)).toBe(CHAIR.daily);
    expect(mm(chairs.data.current_price.weekend_price)).toBe(CHAIR.weekend);
    expect(mm(chairs.data.current_price.weekly_price)).toBe(CHAIR.weekly);
    expect(mm(chairs.data.current_price.deposit_amount)).toBe(CHAIR.deposit);

    const speakers = await tech.post("/api/v1/equipment", {
      name: `Sim enceinte active ${tag}`, categoryId: S.categoryId, trackingType: "SERIALIZED", unit: "piece", replacementValue: "1900.000", pricing: grid(SPEAKER),
    }, { idempotencyKey: randomUUID() });
    S.speakers = speakers.data.id;

    // Warehouse manager may create items but not price them.
    const tablesBody = { name: `Sim table ronde ${tag}`, categoryId: S.categoryId, trackingType: "BULK", unit: "piece", replacementValue: "180.000" };
    const refused = await wh.expectError("POST", "/api/v1/equipment", 403, { ...tablesBody, pricing: grid(TABLE) });
    expect(refused.code).toBe("FORBIDDEN");
    const leaked = await sqlQuery("select id from public.equipment where name = $1", [tablesBody.name]);
    expect(leaked.length, "a refused creation must not leave an unpriced item behind").toBe(0);
    const tables = await wh.post("/api/v1/equipment", tablesBody, { idempotencyKey: randomUUID() });
    S.tables = tables.data.id;
    expect(tables.data.current_price).toBeNull();
    await wh.expectError("POST", `/api/v1/equipment/${S.tables}/pricing`, 403, { ...grid(TABLE), validFrom: dateOf(at(0)) });
    await wh.expectError("POST", "/api/v1/catalog/price-rules", 403, { name: "x", ruleType: "VOLUME_DISCOUNT", equipmentId: S.tables, percentAdjustment: -50 });
    // An unpriced item cannot be quoted.
    await wh.expectError("POST", "/api/v1/catalog/price", [404, 409, 422], { equipmentId: S.tables, ...P1, quantity: 1 });
    const today = (await sqlQuery<{ d: string }>("select (now() at time zone 'Africa/Tunis')::date::text as d"))[0]!.d;
    const priced = await tech.post(`/api/v1/equipment/${S.tables}/pricing`, { ...grid(TABLE), validFrom: today });
    expect(mm(priced.data.daily_price)).toBe(TABLE.daily);

    // The price check the catalog page offers agrees with the grid.
    for (const [id, g] of [[S.chairs, CHAIR], [S.tables, TABLE], [S.speakers, SPEAKER]] as const) {
      for (const p of [P1, WEEKEND, WEEK, EIGHT_DAYS]) {
        const r = await tech.post("/api/v1/catalog/price", { equipmentId: id, ...p, quantity: 1 });
        expect(mm(r.data.unitPeriodPrice ?? r.data.unit_period_price), `price of ${id} for ${p.startsAt} → ${p.endsAt}`).toBe(periodPrice(g, p.startsAt, p.endsAt));
      }
    }

    // Stock: only the warehouse records receipts.
    const receipt = { equipmentId: S.chairs, warehouseId: S.warehouseId, movementType: "RECEIPT", quantity: 40, reason: "Initial stock" };
    await tech.expectError("POST", "/api/v1/inventory/movements", 403, receipt);
    await wh.post("/api/v1/inventory/movements", receipt);
    await wh.post("/api/v1/inventory/movements", { equipmentId: S.tables, warehouseId: S.warehouseId, movementType: "RECEIPT", quantity: 12, reason: "Initial stock" });
    S.assets = [];
    for (const n of [1, 2, 3]) {
      const a = await wh.post("/api/v1/inventory/assets", { equipmentId: S.speakers, warehouseId: S.warehouseId, assetTag: `SIM-SPK-${tag}-${n}`, serialNumber: `SN${ts}${n}`, condition: "GOOD", purchasePrice: "1900.000" });
      expect(a.data.status).toBe("IN_STOCK");
      S.assets.push({ id: a.data.id, tag: a.data.asset_tag });
    }
    await wh.expectError("POST", "/api/v1/inventory/assets", [409, 422], { equipmentId: S.speakers, warehouseId: S.warehouseId, assetTag: S.assets[0].tag });
    // A serialized item cannot receive anonymous bulk stock.
    const bulkOnSerialized = await wh.raw("POST", "/api/v1/inventory/movements", { equipmentId: S.speakers, warehouseId: S.warehouseId, movementType: "RECEIPT", quantity: 5, reason: "no tags" });
    expect([409, 422], `bulk receipt on a serialized item answered ${bulkOnSerialized.status}: ${bulkOnSerialized.text.slice(0, 200)}`).toContain(bulkOnSerialized.status);

    expect(await balance(S.chairs)).toEqual({ total: 40, onHand: 40 });
    expect(await balance(S.tables)).toEqual({ total: 12, onHand: 12 });
    expect(await balance(S.speakers)).toEqual({ total: 3, onHand: 3 });
    expect(await available(P1)).toEqual({ chairs: 40, tables: 12, speakers: 3 });

    const list = await tech.get(`/api/v1/equipment?categoryId=${S.categoryId}`);
    expect(list.total).toBe(3);
    const chairRow = list.data.find((e: any) => e.id === S.chairs);
    expect(chairRow.quantity_total).toBe(40);
    expect(mm(chairRow.daily_price)).toBe(CHAIR.daily);

    await tech.open("/rental/catalog");
    await tech.open("/rental/categories");
    await tech.open(`/rental/catalog/${S.speakers}`);
    await tech.open(`/rental/catalog/${S.chairs}?tab=pricing`);
    await wh.open(`/rental/catalog/${S.speakers}?tab=stock`);
    await wh.open(`/rental/catalog/${S.chairs}?tab=availability`);
    await wh.open("/operations/inventory");
    await wh.open("/operations/movements");
  });

  /* ═════════════════════════ 2. Website booking ═════════════════════════ */

  test("2 · website: availability, priced quote and booking request (public API)", async () => {
    await warm(ROUTES.website);
    await resetRateLimits();
    const cart = [{ equipmentId: S.chairs, quantity: 30 }, { equipmentId: S.tables, quantity: 10 }, { equipmentId: S.speakers, quantity: 2 }];
    const grids = new Map<string, Grid>([[S.chairs, CHAIR], [S.tables, TABLE], [S.speakers, SPEAKER]]);

    const av = await publicPost(visitor, "/api/v1/public/availability", { ...P1, items: cart });
    expect(av.data.allAvailable).toBe(true);
    for (const it of av.data.items) { expect(it.available).toBe(true); expect(it.maxQuantity, "stock counts are not exposed when the request can be met").toBeUndefined(); }
    const short = await publicPost(visitor, "/api/v1/public/availability", { ...P1, items: [{ equipmentId: S.chairs, quantity: 41 }, { equipmentId: S.speakers, quantity: 3 }] });
    expect(short.data.allAvailable).toBe(false);
    expect(short.data.items.find((i: any) => i.equipmentId === S.chairs)).toMatchObject({ requested: 41, available: false, maxQuantity: 40 });
    expect(short.data.items.find((i: any) => i.equipmentId === S.speakers)).toMatchObject({ requested: 3, available: true });

    // Quote: every amount recomputed here from the grid.
    const expectQuote = (q: any, period: { startsAt: string; endsAt: string }, items: { equipmentId: string; quantity: number }[]) => {
      let subtotal = 0, deposit = 0;
      for (const it of items) {
        const g = grids.get(it.equipmentId)!;
        const unit = periodPrice(g, period.startsAt, period.endsAt);
        const l = q.lines.find((x: any) => x.equipmentId === it.equipmentId);
        expect(l.quantity).toBe(it.quantity);
        expect(l.days).toBe(rentalDays(period.startsAt, period.endsAt));
        expect(l.unitPeriodPrice).toBe(money(unit));
        expect(l.lineTotal).toBe(money(unit * it.quantity));
        expect(l.depositPerUnit).toBe(money(g.deposit));
        expect(l.depositTotal).toBe(money(g.deposit * it.quantity));
        subtotal += unit * it.quantity; deposit += g.deposit * it.quantity;
      }
      const total = Math.round(subtotal * (1 + VAT / 100));
      expect(q.currency).toBe("TND");
      expect(q.subtotal).toBe(money(subtotal));
      expect(Number(q.vatRatePercent)).toBe(VAT);
      expect(q.vatAmount).toBe(money(total - subtotal));
      expect(q.total).toBe(money(total));
      expect(q.depositTotal).toBe(money(deposit));
      return { subtotal, total, deposit };
    };
    const quote = await publicPost(visitor, "/api/v1/public/quote", { ...P1, items: cart, customerType: "COMPANY" });
    const q1 = expectQuote(quote.data, P1, cart);
    expect(quote.data.days).toBe(3);
    expect(q1).toEqual({ subtotal: 847_500, total: 1_008_525, deposit: 850_000 });
    expectQuote((await publicPost(visitor, "/api/v1/public/quote", { ...WEEKEND, items: cart })).data, WEEKEND, cart);
    expectQuote((await publicPost(visitor, "/api/v1/public/quote", { ...WEEK, items: cart })).data, WEEK, cart);
    expectQuote((await publicPost(visitor, "/api/v1/public/quote", { ...EIGHT_DAYS, items: cart })).data, EIGHT_DAYS, cart);
    // The public quote never shows costs or replacement values.
    expect(JSON.stringify(quote.data)).not.toMatch(/replacement|internal|cost/i);

    // Booking request with prices smuggled into the body: the server must price from the catalog.
    const key = randomUUID();
    const body = {
      kind: "BOOKING", contact: { name: customer.name, email: customer.email, phone: customer.phone, company: customer.company, customerType: "COMPANY" },
      ...P1, deliveryRequired: true, deliveryAddress: { line1: "Rue du Lac Biwa 12", city: "Tunis", postalCode: "1053" }, venueName: "Les Berges du Lac", eventType: "Corporate", notes: "Access from 08:00",
      items: cart.map((i) => ({ ...i, unitPrice: "0.001", unitPeriodPrice: "0.001", lineTotal: "0.001" })),
      estimatedSubtotal: "0.001", estimatedTotal: "0.001", total: "0.001", depositTotal: "0", source: "ADMIN", status: "CONVERTED",
      idempotencyKey: key, website: "", consent: true,
    };
    const created = await publicPost(visitor, "/api/v1/public/rental-requests", body, key);
    expect(created.data).toMatchObject({ kind: "BOOKING", status: "NEW", currency: "TND", estimatedSubtotal: money(q1.subtotal), estimatedTotal: money(q1.total) });
    expect(created.data.requestNumber).toMatch(/^REQ-\d{4}-\d{5}$/);
    S.requestNumber = created.data.requestNumber;
    // A retry of the same submission (double click, network retry) is the same request.
    const replay = await publicPost(visitor, "/api/v1/public/rental-requests", body, key);
    expect(replay.data.requestNumber).toBe(S.requestNumber);
    expect((await sqlQuery("select id from public.rental_requests where contact_email = $1", [customer.email])).length).toBe(1);

    // Bots and invalid submissions are refused.
    const bad = async (patch: Record<string, unknown>) => {
      const k = randomUUID();
      const r = await visitor.context.request.post("http://localhost:3000/api/v1/public/rental-requests", {
        data: { ...body, items: cart, idempotencyKey: k, ...patch }, headers: { Origin: "http://localhost:8000", "Idempotency-Key": k }, failOnStatusCode: false,
      });
      return r.status();
    };
    expect(await bad({ website: "http://spam.example" })).toBe(422);
    expect(await bad({ consent: false })).toBe(422);
    expect(await bad({ startsAt: at(-3, 8), endsAt: at(-1, 17) })).toBe(422);
    expect(await bad({ deliveryRequired: true, deliveryAddress: undefined })).toBe(422);
    const foreign = await visitor.context.request.post("http://localhost:3000/api/v1/public/quote", { data: { ...P1, items: cart }, headers: { Origin: "https://evil.example" }, failOnStatusCode: false });
    expect(foreign.status()).toBe(403);

    // Sales sees it in the admin.
    const list = await sales.get(`/api/v1/rentals/requests?q=${S.requestNumber}`);
    expect(list.total).toBe(1);
    const row = list.data[0];
    S.requestId = row.id;
    expect(row).toMatchObject({ source: "WEBSITE", kind: "BOOKING", status: "NEW", contact_name: customer.name, company_name: customer.company, delivery_required: true, customer_id: null });
    expect(mm(row.estimated_subtotal)).toBe(q1.subtotal);
    expect(mm(row.estimated_total)).toBe(q1.total);
    const detail = await sales.get(`/api/v1/rentals/requests/${S.requestId}`);
    expect(detail.data.rental_request_items.length).toBe(3);
    for (const it of detail.data.rental_request_items) {
      const g = grids.get(it.equipment_id)!;
      expect(mm(it.unit_period_price)).toBe(periodPrice(g, P1.startsAt, P1.endsAt));
      expect(mm(it.line_total)).toBe(periodPrice(g, P1.startsAt, P1.endsAt) * it.quantity);
      expect(it.availability_ok).toBe(true);
    }
    expect(detail.data.availability.length).toBe(3);
    expect(detail.data.availability.every((a: any) => a.is_available)).toBe(true);

    // CRM lead created for follow-up; the customer record is created when sales identifies the contact.
    expect(detail.data.lead_id).toBeTruthy();
    S.leadId = detail.data.lead_id;
    const lead = await sales.get(`/api/v1/leads/${S.leadId}`);
    expect(lead.data).toMatchObject({ division: "RENTAL", source: "WEBSITE", status: "NEW", contact_email: customer.email });
    expect(mm(lead.data.estimated_value)).toBe(q1.total);

    // Acknowledgement e-mail logged.
    const ack = await sqlQuery<{ status: string; to_email: string }>("select status, to_email from public.email_logs where template = 'rentalRequestAck' and entity_id = $1", [S.requestId]);
    expect(ack.length).toBe(1);
    expect(ack[0]!.to_email).toBe(customer.email);

    await sales.open("/rental/requests");
    await sales.open(`/rental/requests/${S.requestId}`);
  });

  /* ═════════════════════════ 3. Sales: quotation ═════════════════════════ */

  test("3 · sales: assign, identify customer, quotation lines, totals, send, acceptance (sales_manager)", async () => {
    await warm(ROUTES.quotation);
    // Assign and start the review.
    const users = await sales.get("/api/v1/rentals/assignable-users");
    const me = users.data.find((u: any) => u.email === "sales_manager@wiievent.local");
    expect(me, "the sales manager can be assigned rental requests").toBeTruthy();
    const assigned = await sales.patch(`/api/v1/rentals/requests/${S.requestId}`, { assignedTo: me.id, internalNotes: "Called back, confirms dates." });
    expect(assigned.data.assigned_to).toBe(me.id);
    expect((await sales.patch(`/api/v1/rentals/requests/${S.requestId}`, { status: "REVIEWING" })).data.status).toBe("REVIEWING");

    // No quotation without a customer; then the customer is created from the request.
    const noCustomer = await sales.expectError("POST", `/api/v1/rentals/requests/${S.requestId}/quotation`, 409);
    expect(noCustomer.message).toMatch(/customer/i);
    const identified = await sales.post(`/api/v1/rentals/requests/${S.requestId}/identify-customer`, {});
    S.customerId = identified.data.customer_id;
    expect(S.customerId).toBeTruthy();
    const cust = await sales.get(`/api/v1/customers/${S.customerId}`);
    expect(cust.data).toMatchObject({ display_name: customer.company, email: customer.email, type: "COMPANY" });
    expect((await sales.get(`/api/v1/leads/${S.leadId}`)).data.customer_id).toBe(S.customerId);

    // Roles that must not quote.
    await technician.expectError("POST", `/api/v1/rentals/requests/${S.requestId}/quotation`, 403);
    await wh.expectError("POST", `/api/v1/rentals/requests/${S.requestId}/quotation`, 403);
    await accountant.expectError("GET", `/api/v1/rentals/requests/${S.requestId}`, 403);

    const made = await sales.post(`/api/v1/rentals/requests/${S.requestId}/quotation`, {});
    S.quotationId = made.data.id;
    expect(made.data.quotationNumber).toMatch(/^[A-Z]+-\d{4}-\d{5}$/);
    S.quotationNumber = made.data.quotationNumber;
    let q = (await sales.get(`/api/v1/rental-quotations/${S.quotationId}`)).data;
    expect(q).toMatchObject({ status: "DRAFT", version: 1, customer_id: S.customerId, request_id: S.requestId, delivery_required: true, currency: "TND" });
    expect(q.rental_quotation_items.length).toBe(3);
    expect(mm(q.net_total)).toBe(847_500);
    expect(mm(q.total)).toBe(lineTotals(30, 7500).total + lineTotals(10, 26_250).total + lineTotals(2, 180_000).total);
    expect(mm(q.deposit_amount)).toBe(850_000);
    const validity = (await sqlQuery<{ d: string }>("select (current_date + 15)::text as d"))[0]!.d;
    expect(q.valid_until).toBe(validity);
    expect((await sales.get(`/api/v1/rentals/requests/${S.requestId}`)).data).toMatchObject({ status: "QUOTED", converted_quotation_id: S.quotationId });
    expect((await sales.get(`/api/v1/leads/${S.leadId}`)).data.status).toBe("PROPOSAL");

    const lineOf = (equipmentId: string) => q.rental_quotation_items.find((l: any) => l.equipment_id === equipmentId);
    const base = `/api/v1/rental-quotations/${S.quotationId}`;

    // The customer wants 36 chairs: quantity change re-prices from the catalog and the deposit follows.
    q = (await sales.patch(`${base}/items/${lineOf(S.chairs).id}`, { quantity: 36 })).data;
    expect(Number(lineOf(S.chairs).quantity)).toBe(36);
    expect(mm(lineOf(S.chairs).unit_price)).toBe(7500);
    expect(mm(q.deposit_amount), "deposit follows the quantity (36 chairs × 5 + 10 tables × 20 + 2 speakers × 250)").toBe(880_000);
    // 10 % commercial discount on the tables, 5 TND off the speakers, a delivery fee and an optional technician.
    q = (await sales.patch(`${base}/items/${lineOf(S.tables).id}`, { discountPercent: 10 })).data;
    q = (await sales.patch(`${base}/items/${lineOf(S.speakers).id}`, { discountAmount: "5.000" })).data;
    q = (await sales.post(`${base}/items`, { description: "Livraison et installation — Les Berges du Lac", quantity: 1, days: 1, unitPrice: "80.000" })).data;
    q = (await sales.post(`${base}/items`, { description: "Technicien son (option)", quantity: 1, days: 1, unitPrice: "150.000", isOptional: true })).data;
    expect(q.rental_quotation_items.length).toBe(5);

    const expected = {
      chairs: lineTotals(36, 7500),
      tables: lineTotals(10, 26_250, 10),
      speakers: lineTotals(2, 180_000, 0, 5000),
      delivery: lineTotals(1, 80_000),
    };
    S.expectedLines = expected;
    const check = (l: any, e: ReturnType<typeof lineTotals>, label: string) => {
      expect({ gross: mm(l.gross), discount: mm(l.discount), net: mm(l.net), tax: mm(l.tax), total: mm(l.total) }, label).toEqual(e);
    };
    check(lineOf(S.chairs), expected.chairs, "chairs line");
    check(lineOf(S.tables), expected.tables, "tables line");
    check(lineOf(S.speakers), expected.speakers, "speakers line");
    check(q.rental_quotation_items.find((l: any) => l.description.startsWith("Livraison")), expected.delivery, "delivery line");
    const billable = Object.values(expected);
    const totals = { subtotal: sum(billable.map((l) => l.gross)), discount: sum(billable.map((l) => l.discount)), net: sum(billable.map((l) => l.net)), tax: sum(billable.map((l) => l.tax)), total: sum(billable.map((l) => l.total)) };
    expect(totals).toEqual({ subtotal: 972_500, discount: 31_250, net: 941_250, tax: 178_838, total: 1_120_088 });
    S.totals = totals;
    const headerTotals = (x: any) => ({ subtotal: mm(x.subtotal), discount: mm(x.discount_total), net: mm(x.net_total), tax: mm(x.tax_total), total: mm(x.total) });
    expect(headerTotals(q), "optional line is excluded from the totals").toEqual(totals);
    expect(mm(q.deposit_amount)).toBe(880_000);
    S.deposit = 880_000;

    // An added then removed catalog line leaves totals and deposit as they were.
    q = (await sales.post(`${base}/items`, { equipmentId: S.tables, quantity: 2 })).data;
    expect(mm(q.deposit_amount)).toBe(920_000);
    const extra = q.rental_quotation_items.filter((l: any) => l.equipment_id === S.tables).at(-1);
    q = (await sales.del(`${base}/items/${extra.id}`)).data;
    expect(headerTotals(q)).toEqual(totals);
    expect(mm(q.deposit_amount), "deleting a line takes its deposit off the quotation").toBe(880_000);

    // Other roles cannot touch or read the quotation.
    await wh.expectError("PATCH", `${base}/items/${lineOf(S.tables).id}`, 403, { discountPercent: 50 });
    await technician.expectError("GET", base, 403);
    await wh.expectError("GET", base, 403);
    await accountant.expectError("GET", base, 403);
    // Invalid input.
    await sales.expectError("PATCH", `${base}/items/${lineOf(S.tables).id}`, 422, { discountPercent: 120 });
    await sales.expectError("PATCH", `${base}/items/${lineOf(S.tables).id}`, 422, { quantity: 0 });
    // Acceptance before sending is not a valid step.
    await sales.expectError("POST", `${base}/accept`, 409, { acceptedByName: customer.name, method: "EMAIL" });

    // Draft PDF preview.
    await expectPdf(sales, (await sales.get(`${base}/pdf`)).data.url);

    // Send: freezes the lines, stores the PDF and logs the e-mail.
    const sent = await sales.post(`${base}/send`, { message: "Bonjour, voici notre offre." });
    expect(sent.data.warnings, "send must not report PDF or e-mail problems").toEqual([]);
    expect(sent.data.sentTo).toBe(customer.email);
    expect(sent.data.documentId).toBeTruthy();
    expect(sent.data.emailLogId).toBeTruthy();
    expect(sent.data.quotation).toMatchObject({ status: "SENT", sent_to_email: customer.email, document_id: sent.data.documentId });
    expect(sent.data.quotation.sent_at).toBeTruthy();
    const mail = await sqlQuery<{ to_email: string; template: string; status: string; subject: string }>("select to_email, template, status, subject from public.email_logs where id = $1", [sent.data.emailLogId]);
    expect(mail[0]).toMatchObject({ to_email: customer.email, template: "quotationSent" });
    expect(mail[0]!.subject).toContain(S.quotationNumber);
    const doc = await sqlQuery<{ kind: string; entity_id: string; size_bytes: string; number: string }>("select kind, entity_id, size_bytes, number from public.documents where id = $1", [sent.data.documentId]);
    expect(doc[0]).toMatchObject({ kind: "QUOTATION", entity_id: S.quotationId });
    await expectPdf(sales, (await sales.get(`${base}/pdf`)).data.url);

    // A sent quotation is frozen.
    const frozen = await sales.expectError("PATCH", `${base}/items/${lineOf(S.chairs).id}`, 409, { quantity: 1 });
    expect(frozen.code).toBe("DOCUMENT_IMMUTABLE");
    await sales.expectError("POST", `${base}/items`, 409, { description: "x", quantity: 1, unitPrice: "1" });
    await sales.expectError("PATCH", base, 409, { depositAmount: "0" });
    await sales.expectError("POST", `${base}/send`, 409, {});
    // No order before acceptance.
    await rental.expectError("POST", `${base}/order`, 409);

    // The customer accepts by e-mail.
    const accepted = await sales.post(`${base}/accept`, { acceptedByName: customer.name, method: "EMAIL", notes: "Accepted by e-mail" });
    expect(accepted.data).toMatchObject({ status: "ACCEPTED", accepted_by_name: customer.name, acceptance_method: "EMAIL" });
    expect(headerTotals(accepted.data)).toEqual(totals);
    expect((await sales.get(`/api/v1/leads/${S.leadId}`)).data.status).toBe("WON");
    await sales.expectError("POST", `${base}/reject`, 409, { reason: "changed mind" });

    // Roles that neither write quotations nor orders cannot create the order (sales does it in the next stage).
    for (const a of [technician, wh, accountant]) await a.expectError("POST", `${base}/order`, 403);

    await sales.open("/rental/quotations");
    await sales.open(`/rental/quotations/${S.quotationId}`);
    await sales.open(`/customers/${S.customerId}`);
  });

  /* ═════════════════════════ 4. Order and reservations ═════════════════════════ */

  test("4 · order: created by sales, deposit, confirmation, reservations, over-booking (sales_manager, rental_manager, accountant)", async () => {
    await warm(ROUTES.order);
    // The sales manager turns the accepted quotation into the order; confirming it stays with the rental manager.
    const made = await sales.post(`/api/v1/rental-quotations/${S.quotationId}/order`, {});
    S.orderId = made.data.id;
    S.orderNumber = made.data.orderNumber;
    expect(made.data.status, "a deposit is due, so the order waits for payment").toBe("PENDING_PAYMENT");
    expect((await rental.post(`/api/v1/rental-quotations/${S.quotationId}/order`, {})).data.id, "converting twice gives the same order").toBe(S.orderId);
    const O = `/api/v1/rental-orders/${S.orderId}`;
    S.O = O;

    let o = (await rental.get(O)).data;
    expect(o).toMatchObject({ status: "PENDING_PAYMENT", customer_id: S.customerId, quotation_id: S.quotationId, deposit_status: "PENDING", delivery_required: true });
    expect({ subtotal: mm(o.subtotal), discount: mm(o.discount_total), net: mm(o.net_total), tax: mm(o.tax_total), total: mm(o.total) }).toEqual(S.totals);
    expect(mm(o.deposit_required)).toBe(S.deposit);
    expect(o.rental_order_items.length, "the optional line is not ordered").toBe(4);
    expect(o.deposits.length).toBe(1);
    expect(o.deposits[0]).toMatchObject({ status: "PENDING" });
    expect(mm(o.deposits[0].amount)).toBe(S.deposit);
    expect((await sales.get(`/api/v1/rentals/requests/${S.requestId}`)).data).toMatchObject({ status: "CONVERTED", converted_order_id: S.orderId });
    expect((await sales.get(`/api/v1/rental-quotations/${S.quotationId}`)).data.converted_order_id).toBe(S.orderId);

    // Nothing is reserved before confirmation.
    expect(await reservations(S.orderId)).toEqual([]);
    expect(await available(P1)).toEqual({ chairs: 40, tables: 12, speakers: 3 });

    // Only the rental manager confirms.
    for (const a of [sales, wh, accountant, technician]) await a.expectError("POST", `${O}/confirm`, 403);

    // Deposit received by the accountant.
    await wh.expectError("POST", `${O}/deposit/payment`, 403, { amount: money(S.deposit) });
    await accountant.expectError("POST", `${O}/deposit/payment`, 422, { amount: "0" });
    // A receipt that is not the deposit amount must not mark the whole deposit as held.
    await accountant.expectError("POST", `${O}/deposit/payment`, [409, 422], { amount: "10.000" });
    expect((await rental.get(O)).data.deposit_status).toBe("PENDING");
    const dep = await accountant.post(`${O}/deposit/payment`, { amount: money(S.deposit), method: "BANK_TRANSFER", reference: `VIR-DEP-${tag}` }, { idempotencyKey: randomUUID() });
    const pay = await sqlQuery<{ direction: string; status: string; amount: string; rental_deposit_id: string }>("select direction, status, amount, rental_deposit_id from public.payments where id = $1", [dep.data.paymentId]);
    expect(pay[0]).toMatchObject({ direction: "INBOUND", status: "CONFIRMED", rental_deposit_id: dep.data.depositId });
    expect(mm(pay[0]!.amount)).toBe(S.deposit);
    o = (await rental.get(O)).data;
    expect(o.deposit_status).toBe("HELD");
    expect(o.deposits[0]).toMatchObject({ status: "HELD", method: "BANK_TRANSFER" });
    await accountant.expectError("POST", `${O}/deposit/payment`, 409, { amount: money(S.deposit) });

    // Confirm: stock is reserved, availability drops by exactly the ordered quantities.
    const confirmed = (await rental.post(`${O}/confirm`, {})).data;
    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.confirmed_at).toBeTruthy();
    for (const l of confirmed.rental_order_items) expect(l.reserved_quantity, `reserved for ${l.description}`).toBe(l.equipment_id ? Number(l.quantity) : 0);
    const res = await reservations(S.orderId);
    expect(res.map((r) => ({ e: r.equipment_id, q: r.quantity, s: r.status, a: r.asset_id }))).toEqual([
      { e: S.chairs, q: 36, s: "CONFIRMED", a: null }, { e: S.tables, q: 10, s: "CONFIRMED", a: null },
      { e: S.speakers, q: 1, s: "CONFIRMED", a: null }, { e: S.speakers, q: 1, s: "CONFIRMED", a: null },
    ]);
    expect(await available(P1)).toEqual({ chairs: 4, tables: 2, speakers: 1 });
    expect(await available(P1, S.orderId), "the order's own reservations are ignored when re-checking it").toEqual({ chairs: 40, tables: 12, speakers: 3 });
    expect(await available(AFTER_P1), "a period starting when this one ends is free").toEqual({ chairs: 40, tables: 12, speakers: 3 });
    const pub = await publicPost(visitor, "/api/v1/public/availability", { ...P1, items: [{ equipmentId: S.chairs, quantity: 5 }, { equipmentId: S.tables, quantity: 2 }] });
    expect(pub.data.items.find((i: any) => i.equipmentId === S.chairs)).toMatchObject({ available: false, maxQuantity: 4 });
    expect(pub.data.items.find((i: any) => i.equipmentId === S.tables)).toMatchObject({ available: true });
    const cal = (await rental.get(`/api/v1/rentals/availability-calendar?equipmentId=${S.chairs}&from=${dateOf(at(base - 1))}&to=${dateOf(at(base + 3))}`)).data.days;
    expect(cal.map((d: any) => [d.day, d.committed, d.available])).toEqual([
      [dateOf(at(base - 1)), 0, 40], [dateOf(at(base)), 36, 4], [dateOf(at(base + 1)), 36, 4], [dateOf(at(base + 2)), 36, 4], [dateOf(at(base + 3)), 0, 40],
    ]);
    await rental.expectError("POST", `${O}/confirm`, 409);

    // Over-booking the same period is refused as a whole, with the short lines listed.
    const over = await phoneOrder([{ equipmentId: S.chairs, quantity: 5 }], OVERLAP_P1);
    const refused = await rental.expectError("POST", `/api/v1/rental-orders/${over.orderId}/confirm`, 409);
    expect(refused.code).toBe("INSUFFICIENT_STOCK");
    expect(refused.message).toMatch(/requested 5, available 4/);
    expect((refused.details as any).lines).toEqual([expect.objectContaining({ equipmentId: S.chairs, requested: 5, available: 4 })]);
    expect(await reservations(over.orderId)).toEqual([]);
    expect((await rental.get(`/api/v1/rental-orders/${over.orderId}`)).data.status).toBe(over.status);
    await rental.post(`/api/v1/rental-orders/${over.orderId}/transition`, { status: "CANCELLED", reason: "Stock not available" });

    // Mixed order: 4 chairs fit, 3 tables do not → nothing at all is reserved.
    const mixed = await phoneOrder([{ equipmentId: S.chairs, quantity: 4 }, { equipmentId: S.tables, quantity: 3 }], P1);
    const mixedErr = await rental.expectError("POST", `/api/v1/rental-orders/${mixed.orderId}/confirm`, 409);
    expect((mixedErr.details as any).lines).toEqual([expect.objectContaining({ equipmentId: S.tables, requested: 3, available: 2 })]);
    expect(await reservations(mixed.orderId)).toEqual([]);
    expect(await available(P1)).toEqual({ chairs: 4, tables: 2, speakers: 1 });
    await rental.post(`/api/v1/rental-orders/${mixed.orderId}/transition`, { status: "CANCELLED", reason: "Stock not available" });

    // Serialized: 2 speakers are taken, a second order for 2 is refused, for 1 it fits.
    const twoSpeakers = await phoneOrder([{ equipmentId: S.speakers, quantity: 2 }], OVERLAP_P1);
    expect((await rental.expectError("POST", `/api/v1/rental-orders/${twoSpeakers.orderId}/confirm`, 409)).code).toBe("INSUFFICIENT_STOCK");
    await rental.post(`/api/v1/rental-orders/${twoSpeakers.orderId}/transition`, { status: "CANCELLED", reason: "Stock not available" });
    const side = await phoneOrder([{ equipmentId: S.speakers, quantity: 1 }], P1);
    S.sideOrderId = side.orderId;
    expect(side.status).toBe("PENDING_PAYMENT");
    expect((await rental.post(`/api/v1/rental-orders/${side.orderId}/confirm`, {})).data.status).toBe("CONFIRMED");
    note("An order can be confirmed (stock reserved) while its deposit is still PENDING: PENDING_PAYMENT does not block confirmation.");
    expect(await available(P1)).toEqual({ chairs: 4, tables: 2, speakers: 0 });

    // A period that starts when P1 ends is accepted in full; cancelling it gives the stock back.
    const next = await phoneOrder([{ equipmentId: S.chairs, quantity: 40 }, { equipmentId: S.speakers, quantity: 3 }], AFTER_P1);
    expect((await rental.post(`/api/v1/rental-orders/${next.orderId}/confirm`, {})).data.status).toBe("CONFIRMED");
    expect(await available(AFTER_P1)).toEqual({ chairs: 0, tables: 12, speakers: 0 });
    expect(await available(P1)).toEqual({ chairs: 4, tables: 2, speakers: 0 });
    const N = `/api/v1/rental-orders/${next.orderId}/transition`;
    await sales.expectError("POST", N, 403, { status: "CANCELLED", reason: "x" });
    await wh.expectError("POST", N, 403, { status: "CANCELLED", reason: "x" });
    await rental.expectError("POST", N, 422, { status: "CANCELLED" });
    const cancelled = (await rental.post(N, { status: "CANCELLED", reason: "Customer postponed the event" })).data;
    expect(cancelled).toMatchObject({ status: "CANCELLED", cancellation_reason: "Customer postponed the event" });
    expect((await reservations(next.orderId)).every((r) => r.status === "RELEASED")).toBe(true);
    expect(await available(AFTER_P1), "cancelling a confirmed order releases its stock").toEqual({ chairs: 40, tables: 12, speakers: 3 });
    await rental.expectError("POST", `/api/v1/rental-orders/${next.orderId}/confirm`, 409);

    await rental.open("/rental/orders");
    await rental.open(`/rental/orders/${S.orderId}`);
    await rental.open(`/rental/orders/${next.orderId}`);
    await accountant.open(`/rental/orders/${S.orderId}`);
    await rental.open(`/rental/catalog/${S.chairs}?tab=availability`);
  });

  /* ═════════════════════════ 5. Warehouse ═════════════════════════ */

  test("5 · warehouse: pick list, checkout with asset tags, delivery, dispatch (warehouse_manager)", async () => {
    await warm(ROUTES.warehouse);
    const O = S.O as string;
    let pl = (await wh.get(`${O}/pick-list`)).data;
    expect(pl.order).toMatchObject({ number: S.orderNumber, status: "CONFIRMED", customer: customer.company });
    const plLine = (equipmentId: string) => pl.lines.find((l: any) => l.equipmentId === equipmentId);
    expect(plLine(S.chairs)).toMatchObject({ quantity: 36, reservedQuantity: 36, onHand: 40 });
    expect(plLine(S.speakers).reservations.length).toBe(2);
    const chairsRes = plLine(S.chairs).reservations[0].id;
    const tablesRes = plLine(S.tables).reservations[0].id;
    const [spkResA, spkResB] = plLine(S.speakers).reservations.map((r: any) => r.id);

    // Nothing leaves before preparation starts; only the warehouse prepares.
    await wh.expectError("POST", `${O}/checkout`, 409, { reservationId: chairsRes, quantity: 36 });
    await wh.expectError("POST", `${O}/transition`, 409, { status: "DISPATCHED" });
    for (const a of [sales, accountant, technician]) await a.expectError("POST", `${O}/transition`, 403, { status: "PREPARING" });
    expect((await wh.post(`${O}/transition`, { status: "PREPARING" })).data.status).toBe("PREPARING");

    const pdf = await wh.get(`${O}/pick-list/pdf`);
    await expectPdf(wh, pdf.data.url);
    expect((await sqlQuery<{ kind: string }>("select kind from public.documents where id = $1", [pdf.data.documentId]))[0]?.kind).toBe("PICK_LIST");
    await technician.expectError("GET", `${O}/pick-list/pdf`, 403);

    pl = (await wh.get(`${O}/pick-list`)).data;
    expect(pl.checkout).toMatchObject({ status: "PICKING" });
    expect(plLine(S.speakers).availableAssets.map((a: any) => a.assetTag).sort()).toEqual(S.assets.map((a: any) => a.tag).sort());

    // Chairs leave in two loads; a third load beyond the reservation is refused.
    await technician.expectError("POST", `${O}/checkout`, 403, { reservationId: chairsRes, quantity: 1 });
    await wh.expectError("POST", `${O}/transition`, 409, { status: "DISPATCHED" });
    const load1 = await wh.post(`${O}/checkout`, { reservationId: chairsRes, quantity: 20 });
    expect(load1.data.allocation).toMatchObject({ quantity: 20, status: "CHECKED_OUT" });
    expect((await wh.expectError("POST", `${O}/checkout`, 409, { reservationId: chairsRes, quantity: 17 })).code).toBe("INSUFFICIENT_STOCK");
    await wh.post(`${O}/checkout`, { reservationId: chairsRes, quantity: 16 });
    await wh.expectError("POST", `${O}/checkout`, 409, { reservationId: chairsRes, quantity: 1 });
    expect((await wh.post(`${O}/checkout`, { reservationId: tablesRes })).data.allocation.quantity).toBe(10);

    // Speakers: each reservation is bound to a tagged asset; the same asset cannot leave twice.
    const noTag = await wh.raw("POST", `${O}/checkout`, { reservationId: spkResA });
    expect([409, 422], `a serialized unit must not leave without an asset tag (got ${noTag.status} ${noTag.text.slice(0, 200)})`).toContain(noTag.status);
    const a1 = await wh.post(`${O}/checkout`, { reservationId: spkResA, assetId: S.assets[0].id });
    expect(a1.data.allocation).toMatchObject({ asset_id: S.assets[0].id, quantity: 1, status: "CHECKED_OUT" });
    await wh.expectError("POST", `${O}/checkout`, 409, { reservationId: spkResB, assetId: S.assets[0].id });
    await wh.post(`${O}/checkout`, { reservationId: spkResB, assetId: S.assets[1].id });
    // A reservation of another order cannot be checked out through this one.
    const sidePl = (await wh.get(`/api/v1/rental-orders/${S.sideOrderId}/pick-list`)).data;
    const sideRes = sidePl.lines[0].reservations[0].id;
    await wh.expectError("POST", `${O}/checkout`, 404, { reservationId: sideRes, assetId: S.assets[2].id });

    pl = (await wh.get(`${O}/pick-list`)).data;
    expect(plLine(S.chairs).reservations[0]).toMatchObject({ allocated: 36, status: "FULFILLED" });
    expect(plLine(S.speakers).reservations.map((r: any) => r.assetTag).sort()).toEqual([S.assets[0].tag, S.assets[1].tag].sort());
    expect(await balance(S.chairs)).toEqual({ total: 40, onHand: 4 });
    expect(await balance(S.tables)).toEqual({ total: 12, onHand: 2 });
    expect(await balance(S.speakers)).toEqual({ total: 3, onHand: 1 });
    const assets = (await wh.get(`/api/v1/inventory/assets?equipmentId=${S.speakers}`)).data;
    const statusOf = (id: string) => assets.find((a: any) => a.id === id).status;
    expect([statusOf(S.assets[0].id), statusOf(S.assets[1].id), statusOf(S.assets[2].id)]).toEqual(["CHECKED_OUT", "CHECKED_OUT", "IN_STOCK"]);

    // The overlapping one-speaker order: tagged assets already out cannot be bound to it, the free one can.
    await wh.post(`/api/v1/rental-orders/${S.sideOrderId}/transition`, { status: "PREPARING" });
    const side = (await wh.get(`/api/v1/rental-orders/${S.sideOrderId}/pick-list`)).data;
    expect(side.lines[0].availableAssets.map((a: any) => a.assetTag), "only the free asset is offered").toEqual([S.assets[2].tag]);
    await wh.expectError("POST", `/api/v1/rental-orders/${S.sideOrderId}/checkout`, 409, { reservationId: sideRes, assetId: S.assets[0].id });
    await rental.post(`/api/v1/rental-orders/${S.sideOrderId}/transition`, { status: "CANCELLED", reason: "Customer cancelled the extra speaker" });
    expect(await available(P1)).toEqual({ chairs: 4, tables: 2, speakers: 1 });

    // Delivery planned from the order, delivery note printed.
    const planned = await wh.post("/api/v1/logistics/deliveries", {
      kind: "DELIVERY", startsAt: at(base, 6), endsAt: at(base, 8), rentalOrderId: S.orderId, contactName: customer.name, contactPhone: customer.phone, notes: "Service entrance",
    }, { idempotencyKey: randomUUID() });
    S.deliveryId = planned.data.id;
    expect(planned.data).toMatchObject({ status: "PLANNED", kind: "DELIVERY", rental_order_id: S.orderId });
    expect(planned.data.delivery_items.length).toBe(3);
    expect(planned.data.address, "delivery address copied from the order").toMatchObject({ line1: "Rue du Lac Biwa 12", city: "Tunis" });
    await expectPdf(wh, (await wh.get(`/api/v1/logistics/deliveries/${S.deliveryId}/pdf`)).data.url);

    // Dispatch and handover.
    const dispatched = (await wh.post(`${O}/transition`, { status: "DISPATCHED" })).data;
    expect(dispatched.status).toBe("DISPATCHED");
    expect(dispatched.dispatched_at).toBeTruthy();
    for (const l of dispatched.rental_order_items) expect(l.dispatched_quantity, `dispatched ${l.description}`).toBe(l.equipment_id ? Number(l.quantity) : 0);
    expect(dispatched.allocations.length).toBe(5);
    expect(dispatched.deliveries.map((d: any) => d.id)).toEqual([S.deliveryId]);
    expect((await wh.get(`${O}/pick-list`)).data.checkout.status).toBe("COMPLETED");
    for (const status of ["LOADING", "IN_TRANSIT", "DELIVERED"]) await wh.post(`/api/v1/logistics/deliveries/${S.deliveryId}/transition`, { status });
    await rental.expectError("POST", `${O}/transition`, 409, { status: "CANCELLED", reason: "too late" });
    await wh.expectError("POST", `${O}/transition`, 409, { status: "COMPLETED" });
    const active = (await wh.post(`${O}/transition`, { status: "ACTIVE" })).data;
    expect(active.status).toBe("ACTIVE");
    expect(new Date(active.return_due_at).toISOString()).toBe(P1.endsAt);

    await wh.open("/rental/orders");
    await wh.open(`/rental/orders/${S.orderId}`);
    await wh.open(`/operations/logistics?orderId=${S.orderId}`);
    await technician.open(`/rental/orders/${S.orderId}`);
  });

  /* ═════════════════════════ 6. Returns ═════════════════════════ */

  test("6 · returns: two vans, a damaged speaker, a damaged table, a missing chair, incidents, repairs (warehouse_manager, technical_manager)", async () => {
    await warm(ROUTES.returns);
    const O = S.O as string;
    await wh.expectError("POST", `${O}/transition`, 409, { status: "COMPLETED" });
    for (const a of [sales, accountant, technician]) await a.expectError("POST", `${O}/returns`, 403, {});

    const r1 = (await wh.post(`${O}/returns`, { returnedByName: "Chauffeur client", notes: "First van" })).data;
    expect(r1).toMatchObject({ status: "RECEIVED", late_days: 0 });
    let o = (await wh.get(O)).data;
    expect(o.status).toBe("RETURN_PENDING");
    const alloc = (name: (a: any) => boolean) => o.allocations.find(name);
    const chairsA = alloc((a) => a.equipmentId === S.chairs && a.quantity === 20).id;
    const chairsB = alloc((a) => a.equipmentId === S.chairs && a.quantity === 16).id;
    const tablesAll = alloc((a) => a.equipmentId === S.tables).id;
    const spkA = alloc((a) => a.assetTag === S.assets[0].tag).id;
    const spkB = alloc((a) => a.assetTag === S.assets[1].tag).id;
    const R1 = `${O}/returns/${r1.id}`;

    // First van: 20 chairs (one never came back), 6 of the 10 tables, one speaker with a torn woofer.
    const i1 = (await wh.post(`${R1}/inspect`, { allocationId: chairsA, quantityOk: 19, quantityMissing: 1, chargeToCustomer: true })).data;
    expect(i1).toMatchObject({ quantity_ok: 19, quantity_missing: 1, result: "MISSING" });
    await wh.post(`${R1}/inspect`, { allocationId: tablesAll, quantityOk: 6 });
    const i3 = (await wh.post(`${R1}/inspect`, {
      allocationId: spkA, quantityOk: 0, quantityDamaged: 1, condition: "DAMAGED", damageDescription: "Woofer torn", repairCostEstimate: "120.000", chargeToCustomer: true, chargeAmount: "120.000",
    })).data;
    expect(i3).toMatchObject({ quantity_damaged: 1, result: "DAMAGED", asset_id: S.assets[0].id });
    await wh.expectError("POST", `${R1}/inspect`, 409, { allocationId: chairsA, quantityOk: 1 });
    await wh.expectError("POST", `${R1}/inspect`, 409, { allocationId: tablesAll, quantityOk: 5 });
    await wh.expectError("POST", `${R1}/inspect`, 422, { allocationId: tablesAll, quantityOk: 0 });

    const f1 = (await wh.post(`${R1}/finalize`, {})).data;
    expect(f1.status).toBe("INSPECTED");
    expect({ damage: mm(f1.damage_charges), missing: mm(f1.missing_charges) }).toEqual({ damage: 120_000, missing: CHAIR_REPLACEMENT });
    expect(f1.late_fee, "the late fee is a share of the order net: not shown to the warehouse").toBeNull();
    expect((await sqlQuery<{ late_fee: string }>("select late_fee from public.rental_returns where id = $1", [r1.id]))[0]!.late_fee, "returned on time: no late fee").toBe("0.000");
    await wh.expectError("POST", `${R1}/finalize`, 409, {});
    await wh.expectError("POST", `${R1}/inspect`, 409, { allocationId: chairsB, quantityOk: 16 });

    o = (await wh.get(O)).data;
    const incident = (type: string) => o.incidents.find((i: any) => i.type === type);
    expect(o.incidents.length).toBe(2);
    expect(incident("DAMAGE")).toMatchObject({ quantity: 1, charge_to_customer: true, invoiced: false, description: "Woofer torn" });
    expect(mm(incident("DAMAGE").charge_amount)).toBe(120_000);
    expect(incident("MISSING_ITEM")).toMatchObject({ quantity: 1, charge_to_customer: true, severity: "HIGH" });
    expect(mm(incident("MISSING_ITEM").charge_amount), "a missing unit is charged at its replacement value").toBe(CHAIR_REPLACEMENT);
    const returned = () => Object.fromEntries(o.rental_order_items.filter((l: any) => l.equipment_id).map((l: any) => [l.equipment_id, l.returned_quantity]));
    expect(returned()).toEqual({ [S.chairs]: 20, [S.tables]: 6, [S.speakers]: 1 });
    expect(await balance(S.chairs), "39 owned after the write-off, 4 + 19 on hand").toEqual({ total: 39, onHand: 23 });
    expect(await balance(S.tables)).toEqual({ total: 12, onHand: 8 });
    expect(await balance(S.speakers), "the damaged speaker is not back on hand").toEqual({ total: 3, onHand: 1 });
    const assetStatus = async (id: string) => (await sqlQuery<{ status: string; condition: string }>("select status, condition from public.inventory_assets where id = $1", [id]))[0]!;
    expect(await assetStatus(S.assets[0].id)).toEqual({ status: "DAMAGED", condition: "DAMAGED" });
    const stillOut = await wh.expectError("POST", `${O}/transition`, 409, { status: "COMPLETED" });
    expect(stillOut.message).toMatch(/still checked out/);

    // Second van: the rest; one table has a cracked top (a bulk unit, no asset tag), charged 35 TND.
    const r2 = (await wh.post(`${O}/returns`, { returnedByName: "Chauffeur client", notes: "Second van" })).data;
    expect(r2.id).not.toBe(r1.id);
    expect(r2.status).toBe("RECEIVED");
    const R2 = `${O}/returns/${r2.id}`;
    await wh.post(`${R2}/inspect`, { allocationId: chairsB, quantityOk: 16 });
    await wh.post(`${R2}/inspect`, { allocationId: tablesAll, quantityOk: 3, quantityDamaged: 1, damageDescription: "Cracked top", repairCostEstimate: "20.000", chargeToCustomer: true, chargeAmount: "35.000" });
    await wh.post(`${R2}/inspect`, { allocationId: spkB, quantityOk: 1, condition: "GOOD" });
    const f2 = (await wh.post(`${R2}/finalize`, {})).data;
    expect({ damage: mm(f2.damage_charges), missing: mm(f2.missing_charges) }).toEqual({ damage: 35_000, missing: 0 });
    o = (await wh.get(O)).data;
    expect(o.incidents.length, "the second return adds the damaged table only").toBe(3);
    expect(o.incidents.filter((i: any) => i.type === "DAMAGE").map((i: any) => mm(i.charge_amount)).sort((a: number, b: number) => a - b), "damage charges recorded by the warehouse stay visible to it").toEqual([35_000, 120_000]);
    expect(o.returns.length).toBe(2);
    expect(returned()).toEqual({ [S.chairs]: 36, [S.tables]: 10, [S.speakers]: 2 });
    expect(o.allocations.every((a: any) => a.status === "RETURNED")).toBe(true);
    expect(await balance(S.chairs)).toEqual({ total: 39, onHand: 39 });
    expect(await balance(S.tables), "the damaged table is owned but not on the shelf").toEqual({ total: 12, onHand: 11 });
    expect(await balance(S.speakers)).toEqual({ total: 3, onHand: 2 });
    expect(await assetStatus(S.assets[1].id)).toEqual({ status: "IN_STOCK", condition: "GOOD" });

    // A manual incident, then resolved; sales cannot record incidents.
    await sales.expectError("POST", `${O}/incidents`, 403, { type: "OTHER", title: "x" });
    const manual = (await wh.post(`${O}/incidents`, { type: "OTHER", severity: "LOW", title: "Flight case scratched", chargeAmount: "0", chargeToCustomer: false }, { idempotencyKey: randomUUID() })).data;
    const resolved = (await wh.patch(`${O}/incidents/${manual.id}`, { resolved: true, resolution: "Cosmetic, no action" })).data;
    expect(resolved.resolved_at).toBeTruthy();

    // Repair of the damaged speaker: the technical manager schedules, starts and completes it; the unit is back in stock.
    await sales.expectError("POST", "/api/v1/inventory/maintenance", 403, { equipmentId: S.speakers, warehouseId: S.warehouseId, startsAt: at(1, 8), endsAt: at(3, 17) });
    const maint = (await tech.post("/api/v1/inventory/maintenance", {
      equipmentId: S.speakers, warehouseId: S.warehouseId, assetId: S.assets[0].id, kind: "REPAIR", startsAt: at(1, 8), endsAt: at(3, 17), description: `Woofer replacement after ${S.orderNumber}`,
    })).data;
    expect(maint.status).toBe("SCHEDULED");
    expect((await tech.post(`/api/v1/inventory/maintenance/${maint.id}/start`, {})).data.status).toBe("IN_PROGRESS");
    expect(await balance(S.speakers), "starting the repair of a unit that is already out for damage does not take a second unit off the shelf").toEqual({ total: 3, onHand: 2 });
    expect((await tech.post(`/api/v1/inventory/maintenance/${maint.id}/complete`, { outcome: "Woofer replaced", cost: "95.000", condition: "GOOD" })).data.status).toBe("COMPLETED");
    expect(await assetStatus(S.assets[0].id)).toEqual({ status: "IN_STOCK", condition: "GOOD" });
    expect(await balance(S.speakers), "the repaired speaker is back on hand").toEqual({ total: 3, onHand: 3 });

    // Repair of the damaged table: a bulk unit has no tag, it waits off the shelf until a Repair maintenance takes it.
    const waiting = async () => Number((await sqlQuery<{ n: number }>("select public.bulk_units_awaiting_repair($1, $2) as n", [S.tables, S.warehouseId]))[0]!.n);
    expect(await waiting()).toBe(1);
    const tableRepair = (await tech.post("/api/v1/inventory/maintenance", {
      equipmentId: S.tables, warehouseId: S.warehouseId, quantity: 1, kind: "REPAIR", startsAt: at(1, 8), endsAt: at(2, 17), description: `Table top replaced after ${S.orderNumber}`,
    })).data;
    expect((await tech.post(`/api/v1/inventory/maintenance/${tableRepair.id}/start`, {})).data.status).toBe("IN_PROGRESS");
    expect(await balance(S.tables), "the repair takes the unit that is already off the shelf, not a second one").toEqual({ total: 12, onHand: 11 });
    expect(await waiting()).toBe(0);
    expect((await tech.post(`/api/v1/inventory/maintenance/${tableRepair.id}/complete`, { outcome: "Top replaced", cost: "20.000" })).data.status).toBe("COMPLETED");
    expect(await balance(S.tables), "the repaired table is back on hand").toEqual({ total: 12, onHand: 12 });

    await wh.open("/rental/returns");
    await wh.open("/rental/returns?tab=incidents");
    await wh.open(`/rental/orders/${S.orderId}`);
    await tech.open(`/rental/catalog/${S.tables}?tab=stock`);
    await tech.open("/operations/maintenance");
    await tech.open(`/rental/catalog/${S.speakers}?tab=maintenance`);
  });

  /* ═════════════════════════ 7. Money ═════════════════════════ */

  test("7 · money: final invoice with charges, kept deposit deducted from it, payment of the balance (accountant)", async () => {
    await warm(ROUTES.money);
    const O = S.O as string;
    for (const a of [wh, sales, technician]) await a.expectError("POST", `${O}/invoices`, 403, { kind: "FINAL" });
    const made = (await accountant.post(`${O}/invoices`, { kind: "FINAL" }, { idempotencyKey: randomUUID() })).data;
    S.invoiceId = made.id;
    expect(made).toMatchObject({ kind: "FINAL", status: "DRAFT", url: `/finance/invoices/${made.id}` });
    const I = `/api/v1/invoices/${S.invoiceId}`;

    // Order lines plus the three chargeable incidents (speaker, missing chair, table), VAT 19 % on each.
    const charges = [lineTotals(1, 120_000), lineTotals(1, CHAIR_REPLACEMENT), lineTotals(1, 35_000)];
    const all = [...Object.values(S.expectedLines as Record<string, ReturnType<typeof lineTotals>>), ...charges];
    const exp = { net: sum(all.map((l) => l.net)), tax: sum(all.map((l) => l.tax)), total: sum(all.map((l) => l.total)) };
    expect(exp).toEqual({ net: 1_141_250, tax: 216_838, total: 1_358_088 });
    let inv = (await accountant.get(I)).data;
    expect(inv.invoice_items.length).toBe(7);
    expect({ net: mm(inv.net_total), tax: mm(inv.tax_total), total: mm(inv.total) }).toEqual(exp);
    expect(inv).toMatchObject({ customer_id: S.customerId, rental_order_id: S.orderId, division: "RENTAL", currency: "TND" });
    let o = (await accountant.get(O)).data;
    expect(o.final_invoice_id).toBe(S.invoiceId);
    expect(o.incidents.filter((i: any) => i.charge_to_customer).every((i: any) => i.invoiced)).toBe(true);
    const damage = o.incidents.find((i: any) => i.type === "DAMAGE");
    await wh.expectError("PATCH", `${O}/incidents/${damage.id}`, 409, { chargeAmount: "1.000" });

    // A second final invoice for the same order would bill the rental twice.
    const twice = await accountant.raw("POST", `${O}/invoices`, { kind: "FINAL" });
    if (twice.status === 201) await accountant.del(`/api/v1/invoices/${twice.json.data.id}`).catch(() => {});
    expect(twice.status, `second FINAL invoice for the same order: ${twice.text.slice(0, 200)}`).toBe(409);
    expect((await accountant.get(O)).data.final_invoice_id).toBe(S.invoiceId);

    // Issue: numbered, frozen, printable. The warehouse cannot issue.
    await wh.expectError("POST", `${I}/issue`, 403);
    const issued = (await accountant.post(`${I}/issue`, {})).data;
    expect(issued.status).toBe("ISSUED");
    expect(issued.invoice_number).toMatch(/^[A-Z]+-\d{4}-\d{5}$/);
    S.invoiceNumber = issued.invoice_number;
    await accountant.expectError("PATCH", `${I}/items/${inv.invoice_items[0].id}`, 409, { quantity: 1 });
    await accountant.expectError("POST", `${I}/issue`, 409);
    await expectPdf(accountant, (await accountant.get(`${I}/pdf`)).data.url);

    // Deposit: the damage and the missing chair (200 TND + VAT = 238) are kept, the rest is refunded.
    // What is kept is a payment on the final invoice: the customer is not charged for it a second time.
    const kept = sum(charges.map((c) => c.total));
    expect(kept).toBe(238_000);
    await wh.expectError("POST", `${O}/deposit/settle`, 403, { retainAmount: "0" });
    await accountant.expectError("POST", `${O}/deposit/settle`, 422, { retainAmount: money(S.deposit + 1) });
    const settled = (await accountant.post(`${O}/deposit/settle`, { retainAmount: money(kept), reason: "Speaker, table and missing chair", refundMethod: "BANK_TRANSFER" })).data;
    expect(settled.status).toBe("PARTIALLY_RETAINED");
    expect({ retained: mm(settled.retained_amount), refunded: mm(settled.refunded_amount) }).toEqual({ retained: kept, refunded: S.deposit - kept });
    const refund = await sqlQuery<{ amount: string; status: string }>("select amount, status from public.payments where rental_deposit_id = $1 and direction = 'OUTBOUND'", [settled.id]);
    expect(refund.length).toBe(1);
    expect(mm(refund[0]!.amount)).toBe(S.deposit - kept);
    o = (await accountant.get(O)).data;
    expect(o.deposit_status).toBe("PARTIALLY_RETAINED");
    await accountant.expectError("POST", `${O}/deposit/settle`, 409, { retainAmount: "0" });
    inv = (await accountant.get(I)).data;
    expect(inv.status, "the kept deposit is deducted from the final invoice").toBe("PARTIALLY_PAID");
    expect({ paid: mm(inv.paid_total), due: mm(inv.balance_due) }).toEqual({ paid: kept, due: exp.total - kept });
    expect(exp.total - kept, "what is left to pay is the rental itself").toBe(S.totals.total);
    const applied = await sqlQuery<{ amount: string; invoice_id: string; payment_id: string }>("select amount, invoice_id, payment_id from public.deposit_transactions where rental_deposit_id = $1 and type = 'APPLIED_TO_INVOICE'", [settled.id]);
    expect(applied.length).toBe(1);
    expect(applied[0]).toMatchObject({ invoice_id: S.invoiceId, payment_id: settled.payment_id });
    expect(mm(applied[0]!.amount)).toBe(kept);
    expect(inv.payment_allocations.map((a: any) => [a.payment?.id, mm(a.amount)])).toEqual([[settled.payment_id, kept]]);

    // Payment of the balance by bank transfer. The full invoice amount can no longer be collected.
    await wh.expectError("POST", "/api/v1/payments", 403, { amount: "1", customerId: S.customerId });
    const payment = (amount: number) => ({
      direction: "INBOUND", method: "BANK_TRANSFER", amount: money(amount), customerId: S.customerId, rentalOrderId: S.orderId, reference: `VIR-${S.invoiceNumber}`,
      allocations: [{ invoiceId: S.invoiceId, amount: money(amount) }],
    });
    const twicePaid = await accountant.expectError("POST", "/api/v1/payments", 409, payment(exp.total));
    expect(twicePaid.message).toMatch(/exceed invoice balance/i);
    await accountant.post("/api/v1/payments", payment(exp.total - kept), { idempotencyKey: randomUUID() });
    inv = (await accountant.get(I)).data;
    expect(inv.status).toBe("PAID");
    expect(mm(inv.paid_total)).toBe(exp.total);
    expect(mm(inv.balance_due)).toBe(0);
    await accountant.expectError("POST", "/api/v1/payments", 409, { direction: "INBOUND", amount: "1.000", customerId: S.customerId, allocations: [{ invoiceId: S.invoiceId, amount: "1.000" }] });

    const profit = (await accountant.get(`${O}/profitability`)).data;
    expect({ orderNet: mm(profit.orderNet), invoicedNet: mm(profit.invoicedNet), collected: mm(profit.collected), outstanding: mm(profit.outstanding), incidents: mm(profit.incidentCharges) })
      .toEqual({ orderNet: S.totals.net, invoicedNet: exp.net, collected: exp.total, outstanding: 0, incidents: 200_000 });

    await accountant.open(`/finance/invoices/${S.invoiceId}`);
    await accountant.open(`/rental/orders/${S.orderId}`);
    await accountant.open("/rental/orders");
  });

  /* ═════════════════════════ 8. Close ═════════════════════════ */

  test("8 · close: order completed, stock and availability restored, audit trail (warehouse_manager, general_manager)", async () => {
    await warm(ROUTES.trail);
    const O = S.O as string;
    await accountant.expectError("POST", `${O}/transition`, 403, { status: "COMPLETED" });
    const done = (await wh.post(`${O}/transition`, { status: "COMPLETED" })).data;
    expect(done.status).toBe("COMPLETED");
    expect(done.completed_at).toBeTruthy();
    expect(done.returns.every((r: any) => r.status === "CLOSED")).toBe(true);
    await rental.expectError("POST", `${O}/transition`, 409, { status: "CANCELLED", reason: "closed" });
    await wh.expectError("POST", `${O}/returns`, 409, {});

    // Stock: everything is back except the chair that was lost.
    expect(await balance(S.chairs)).toEqual({ total: 39, onHand: 39 });
    expect(await balance(S.tables)).toEqual({ total: 12, onHand: 12 });
    expect(await balance(S.speakers)).toEqual({ total: 3, onHand: 3 });
    const assets = await sqlQuery<{ status: string }>("select status from public.inventory_assets where equipment_id = $1", [S.speakers]);
    expect(assets.map((a) => a.status)).toEqual(["IN_STOCK", "IN_STOCK", "IN_STOCK"]);

    // No reservation of any of this run's orders still holds stock, and the period is bookable again.
    const dangling = await sqlQuery("select id, status, source_id from public.inventory_reservations where equipment_id = any($1::uuid[]) and status in ('HELD','CONFIRMED')", [`{${S.chairs},${S.tables},${S.speakers}}`]);
    expect(dangling).toEqual([]);
    expect(await available(P1), "equipment returned and order closed: the period is free again").toEqual({ chairs: 39, tables: 12, speakers: 3 });
    const cal = (await rental.get(`/api/v1/rentals/availability-calendar?equipmentId=${S.chairs}&from=${dateOf(at(base))}&to=${dateOf(at(base + 2))}`)).data.days;
    expect(cal.map((d: any) => [d.quantity_total, d.committed, d.available])).toEqual([[39, 0, 39], [39, 0, 39], [39, 0, 39]]);

    // Calendar shows the order in its period.
    const orders = (await rental.get(`/api/v1/rental-orders/calendar?from=${dateOf(at(base))}&to=${dateOf(at(base + 2))}`)).data;
    expect(orders.find((x: any) => x.id === S.orderId)).toMatchObject({ status: "COMPLETED", order_number: S.orderNumber });
    expect((await rental.get(`/api/v1/rental-orders?q=${S.orderNumber}`)).data[0]).toMatchObject({ id: S.orderId, status: "COMPLETED" });

    // Stock ledger tells the story of the chairs.
    const moves = await sqlQuery<{ movement_type: string; quantity: number }>("select movement_type, quantity from public.inventory_movements where equipment_id = $1 order by created_at, movement_type", [S.chairs]);
    const byType = (t: string) => sum(moves.filter((m) => m.movement_type === t).map((m) => m.quantity));
    expect({ receipt: byType("RECEIPT"), checkout: byType("CHECKOUT"), back: byType("RETURN"), writeOff: byType("WRITE_OFF") }).toEqual({ receipt: 40, checkout: 36, back: 36, writeOff: 1 });

    // Audit trail (row changes) and activity (who did what).
    const audit = await gm.get(`/api/v1/audit?table=rental_orders&rowId=${S.orderId}&pageSize=100&order=asc`);
    const statuses = audit.data.map((a: any) => a.new_data?.status).filter((s: string, i: number, arr: string[]) => s && s !== arr[i - 1]);
    expect(statuses).toEqual(["PENDING_PAYMENT", "CONFIRMED", "PREPARING", "DISPATCHED", "ACTIVE", "RETURN_PENDING", "COMPLETED"]);
    await expect.poll(async () => {
      const act = await gm.get(`/api/v1/activity?entityType=rental_order&entityId=${S.orderId}&pageSize=100`);
      return [...new Set(act.data.map((a: any) => a.action))].sort();
    }, { timeout: 30_000 }).toEqual(expect.arrayContaining([
      "rental.deposit.receive", "rental.deposit.settle", "rental.order.checkout", "rental.order.confirm", "rental.order.invoice", "rental.order.return.finalize",
      "rental.order.return.inspect", "rental.order.return.open", "rental.order.transition",
    ]));
    await accountant.expectError("GET", "/api/v1/audit", 403);

    await rental.open(`/rental/orders/${S.orderId}`);
    await rental.open("/rental/calendar");
    await rental.open("/rental/returns");
    await gm.open("/rental/orders");
  });

  /* ═════════════════════════ 9. Variations ═════════════════════════ */

  test("9 · variations: quotation-only request, rejection, revision, expired quotation, declined request, calendar and boards", async () => {
    await warm(ROUTES.website, ROUTES.quotation, ROUTES.order, ROUTES.warehouse);
    await resetRateLimits();
    // A visitor only asks for a price.
    const key = randomUUID();
    const mail = `devis.sim.${ts}@example.tn`;
    const asked = await publicPost(visitor, "/api/v1/public/rental-requests", {
      kind: "QUOTATION", contact: { name: `Karim Devis ${tag}`, email: mail, phone: "+216 98 765 432" }, ...WEEKEND,
      items: [{ equipmentId: S.chairs, quantity: 10 }], idempotencyKey: key, website: "", consent: true,
    }, key);
    expect(asked.data).toMatchObject({ kind: "QUOTATION", status: "NEW", estimatedSubtotal: money(10 * CHAIR.weekend!) });
    const row = (await sales.get(`/api/v1/rentals/requests?kind=QUOTATION&q=${asked.data.requestNumber}`)).data[0];
    expect(row).toMatchObject({ kind: "QUOTATION", source: "WEBSITE", delivery_required: false });
    const identified = (await sales.post(`/api/v1/rentals/requests/${row.id}/identify-customer`, {})).data;
    expect((await sales.get(`/api/v1/customers/${identified.customer_id}`)).data).toMatchObject({ type: "INDIVIDUAL", display_name: `Karim Devis ${tag}` });
    const v1 = (await sales.post(`/api/v1/rentals/requests/${row.id}/quotation`, {})).data;
    const Q1 = `/api/v1/rental-quotations/${v1.id}`;
    let q = (await sales.get(Q1)).data;
    expect(mm(q.net_total), "weekend rate applied").toBe(10 * CHAIR.weekend!);
    expect(mm(q.deposit_amount)).toBe(10 * CHAIR.deposit);

    // Period moved to a full week: lines and deposit follow the new period.
    q = (await sales.patch(Q1, { startsAt: WEEK.startsAt, endsAt: WEEK.endsAt })).data;
    expect(mm(q.net_total), "weekly rate after the period change").toBe(10 * CHAIR.weekly!);
    expect(q.rental_quotation_items[0].days).toBe(7);
    await sales.expectError("PATCH", Q1, 422, { startsAt: WEEK.endsAt, endsAt: WEEK.startsAt });

    // Sent, then rejected by the customer.
    await sales.post(`${Q1}/send`, {});
    const rejected = (await sales.post(`${Q1}/reject`, { reason: "Too expensive" })).data;
    expect(rejected).toMatchObject({ status: "REJECTED", rejection_reason: "Too expensive" });
    await sales.expectError("POST", `${Q1}/accept`, 409, { acceptedByName: "Karim", method: "VERBAL" });
    await rental.expectError("POST", `${Q1}/order`, 409);

    // Revised offer (v2) with a discount; sent; revised again while sent → v2 superseded.
    const v2 = (await sales.post(`${Q1}/revise`, {})).data;
    expect(v2.version).toBe(2);
    const Q2 = `/api/v1/rental-quotations/${v2.id}`;
    q = (await sales.get(Q2)).data;
    expect(q).toMatchObject({ status: "DRAFT", version: 2, supersedes_id: v1.id });
    expect(q.versions.map((v: any) => [v.version, v.status])).toEqual([[2, "DRAFT"], [1, "REJECTED"]]);
    q = (await sales.patch(`${Q2}/items/${q.rental_quotation_items[0].id}`, { discountPercent: 15 })).data;
    expect(mm(q.total)).toBe(lineTotals(10, CHAIR.weekly!, 15).total);
    await sales.post(`${Q2}/send`, {});
    const v3 = (await sales.post(`${Q2}/revise`, {})).data;
    expect(v3.version).toBe(3);
    expect((await sales.get(Q2)).data.status).toBe("SUPERSEDED");
    await sales.expectError("POST", `${Q2}/accept`, 409, { acceptedByName: "Karim", method: "VERBAL" });

    // Overdue quotation: validity ended yesterday.
    const Q3 = `/api/v1/rental-quotations/${v3.id}`;
    const yesterday = (await sqlQuery<{ d: string }>("select (current_date - 1)::text as d"))[0]!.d;
    await sales.patch(Q3, { validUntil: yesterday });
    await sales.post(`${Q3}/send`, {});
    const listed = (await sales.get(`/api/v1/rental-quotations?status=SENT&q=${v3.quotationNumber}`)).data;
    expect(listed.map((x: any) => x.id)).toEqual([v3.id]);
    // Past its validity it can no longer be accepted…
    const late = await sales.expectError("POST", `${Q3}/accept`, 409, { acceptedByName: "Karim", method: "VERBAL" });
    expect(late.message).toMatch(/expired on \d{2}\/\d{2}\/\d{4} and can no longer be accepted/);
    expect((await sales.get(Q3)).data.status).toBe("SENT");
    // …the daily job marks it EXPIRED (called here the way the job calls it)…
    const expiredNow = (await sqlQuery<{ n: number }>("select public.expire_overdue_quotations() as n"))[0]!.n;
    expect(Number(expiredNow)).toBeGreaterThanOrEqual(1);
    expect((await sales.get(Q3)).data.status).toBe("EXPIRED");
    expect((await sales.get(`/api/v1/rental-quotations?status=EXPIRED&q=${v3.quotationNumber}`)).data.map((x: any) => x.id)).toEqual([v3.id]);
    await sales.expectError("POST", `${Q3}/accept`, 409, { acceptedByName: "Karim", method: "VERBAL" });
    await sales.expectError("POST", `${Q3}/order`, 409);
    // …and the way forward is a new version with a fresh validity date.
    const v4 = (await sales.post(`${Q3}/revise`, {})).data;
    expect(v4.version).toBe(4);
    const q4 = (await sales.get(`/api/v1/rental-quotations/${v4.id}`)).data;
    expect(q4).toMatchObject({ status: "DRAFT", version: 4, supersedes_id: v3.id });
    expect(q4.valid_until > yesterday, "the new version is valid again").toBe(true);
    expect((await sales.get(Q3)).data.status, "the expired version stays in the history").toBe("EXPIRED");

    // A request the company declines: lead lost, and it can no longer be quoted.
    const declinedReq = (await sales.post("/api/v1/rentals/requests", {
      kind: "QUOTATION", source: "EMAIL", contactName: `Prospect décliné ${tag}`, contactEmail: `decline.sim.${ts}@example.tn`, ...P1, items: [{ equipmentId: S.tables, quantity: 30 }],
    }, { idempotencyKey: randomUUID() })).data;
    expect(declinedReq).toMatchObject({ source: "EMAIL", status: "NEW" });
    expect(declinedReq.rental_request_items[0].availability_ok, "30 tables requested, 12 owned").toBe(false);
    await sales.expectError("POST", `/api/v1/rentals/requests/${declinedReq.id}/decline`, 422, {});
    const declined = (await sales.post(`/api/v1/rentals/requests/${declinedReq.id}/decline`, { reason: "Not enough tables for that date" })).data;
    expect(declined).toMatchObject({ status: "DECLINED", declined_reason: "Not enough tables for that date" });
    expect((await sales.get(`/api/v1/leads/${declined.lead_id}`)).data).toMatchObject({ status: "LOST", lost_reason: "Not enough tables for that date" });
    await sales.expectError("PATCH", `/api/v1/rentals/requests/${declinedReq.id}`, 409, { status: "REVIEWING" });
    await sales.post(`/api/v1/rentals/requests/${declinedReq.id}/identify-customer`, {}).catch(() => {});
    const quoteDeclined = await sales.raw("POST", `/api/v1/rentals/requests/${declinedReq.id}/quotation`, {});
    expect(quoteDeclined.status, `quoting a declined request: ${quoteDeclined.text.slice(0, 200)}`).toBe(409);
    expect((await sales.get(`/api/v1/rentals/requests/${declinedReq.id}`)).data.status).toBe("DECLINED");
    // Nor can the request that already became an order be quoted again (it would fall back to QUOTED).
    const quoteConverted = await sales.raw("POST", `/api/v1/rentals/requests/${S.requestId}/quotation`, {});
    expect(quoteConverted.status, `quoting a converted request: ${quoteConverted.text.slice(0, 200)}`).toBe(409);
    expect((await sales.get(`/api/v1/rentals/requests/${S.requestId}`)).data).toMatchObject({ status: "CONVERTED", converted_quotation_id: S.quotationId, converted_order_id: S.orderId });

    // An order cancelled during preparation, after part of it was picked: the picked units are back on the shelf.
    const picked = await phoneOrder([{ equipmentId: S.chairs, quantity: 6 }, { equipmentId: S.speakers, quantity: 1 }], EIGHT_DAYS);
    const PK = `/api/v1/rental-orders/${picked.orderId}`;
    await rental.post(`${PK}/confirm`, {});
    await wh.post(`${PK}/transition`, { status: "PREPARING" });
    const pickedPl = (await wh.get(`${PK}/pick-list`)).data;
    const pickedLine = (equipmentId: string) => pickedPl.lines.find((l: any) => l.equipmentId === equipmentId);
    await wh.post(`${PK}/checkout`, { reservationId: pickedLine(S.chairs).reservations[0].id, quantity: 4 });
    await wh.post(`${PK}/checkout`, { reservationId: pickedLine(S.speakers).reservations[0].id, assetId: S.assets[2].id });
    expect(await balance(S.chairs)).toEqual({ total: 39, onHand: 35 });
    expect(await balance(S.speakers)).toEqual({ total: 3, onHand: 2 });
    expect((await rental.post(`${PK}/transition`, { status: "CANCELLED", reason: "Event cancelled the day before" })).data.status).toBe("CANCELLED");
    expect(await balance(S.chairs), "chairs picked for a cancelled order are back on hand").toEqual({ total: 39, onHand: 39 });
    expect(await balance(S.speakers), "the speaker picked for a cancelled order is back on hand").toEqual({ total: 3, onHand: 3 });
    expect((await sqlQuery<{ status: string }>("select status from public.inventory_assets where id = $1", [S.assets[2].id]))[0]!.status).toBe("IN_STOCK");
    expect(await available(EIGHT_DAYS), "nothing of the cancelled order still commits stock").toEqual({ chairs: 39, tables: 12, speakers: 3 });
    const stuck = await sqlQuery("select a.id from public.inventory_allocations a join public.inventory_reservations r on r.id = a.reservation_id where r.source_id = $1 and a.status = 'CHECKED_OUT'", [picked.orderId]);
    expect(stuck.length, "no allocation of a cancelled order stays checked out").toBe(0);

    // Filters and boards render with this data.
    expect((await sales.get(`/api/v1/rentals/requests?status=DECLINED&q=${declinedReq.request_number}`)).data.map((r: any) => r.id)).toEqual([declinedReq.id]);
    expect((await rental.get(`/api/v1/rental-orders?status=CANCELLED&q=${picked.orderNumber}`)).data.map((r: any) => r.id)).toEqual([picked.orderId]);
    await sales.open("/rental/requests?status=DECLINED");
    await sales.open(`/rental/requests/${declinedReq.id}`);
    await sales.open(`/rental/quotations/${v2.id}`);
    await sales.open(`/rental/quotations/${v3.id}`);
    await sales.open(`/rental/quotations/${v4.id}`);
    await sales.open("/rental/quotations?status=EXPIRED");
    await sales.open("/rental/quotations?status=REJECTED");
    await rental.open("/rental/calendar");
    await rental.open("/rental/calendar?view=week");
    await rental.open("/rental/returns");
    await rental.open("/rental/returns?tab=incidents");
    await rental.open("/rental/orders?status=CANCELLED");
  });

  /* ═════════════════════════ 10. Role boundaries ═════════════════════════ */

  test("10 · role boundaries: technician, warehouse_manager, accountant, sales_manager, anonymous", async () => {
    const O = S.O as string;
    const Q = `/api/v1/rental-quotations/${S.quotationId}`;

    // Technician: reads orders for the job, nothing commercial.
    await technician.expectError("GET", "/api/v1/rentals/requests", 403);
    await technician.expectError("GET", "/api/v1/rental-quotations", 403);
    await technician.expectError("GET", Q, 403);
    await technician.expectError("GET", `${Q}/pdf`, 403);
    await technician.expectError("POST", "/api/v1/rentals/requests", 403, { contactName: "x", contactPhone: "+216 20 000 000", ...P1, items: [{ equipmentId: S.chairs, quantity: 1 }] });
    await technician.expectError("POST", `${Q}/items`, 403, { description: "x", quantity: 1, unitPrice: "1" });
    await technician.expectError("GET", "/api/v1/invoices", 403);
    await technician.expectError("GET", `${O}/profitability`, 403);
    await technician.expectError("POST", "/api/v1/catalog/price", 403, { equipmentId: S.chairs, ...P1 });
    await technician.expectError("GET", `/api/v1/equipment/${S.chairs}/pricing`, 403);
    await technician.expectError("PATCH", O, 403, { notes: "x" });
    await technician.expectError("POST", `${O}/incidents`, 403, { type: "OTHER", title: "x" });

    // Operational roles read the order without its money: prices, discounts, totals, deposit amounts, invoices.
    const ORDER_MONEY = ["subtotal", "discount_total", "net_total", "tax_total", "total", "deposit_required"];
    const LINE_MONEY = ["unit_price", "discount_percent", "discount_amount", "tax_rate_percent", "net", "tax", "total"];
    const window = `from=${dateOf(at(base))}&to=${dateOf(at(base + 2))}`;
    for (const a of [technician, wh, tech]) {
      const seen = (await a.get(O)).data;
      expect(seen, `${a.role} still reads the operational order`).toMatchObject({ status: "COMPLETED", order_number: S.orderNumber, deposit_status: "PARTIALLY_RETAINED" });
      for (const k of ORDER_MONEY) expect(seen[k], `${a.role}: order ${k}`).toBeNull();
      expect(seen.rental_order_items.length).toBe(4);
      for (const l of seen.rental_order_items) {
        for (const k of LINE_MONEY) expect(l[k], `${a.role}: line ${k}`).toBeNull();
        expect(Number(l.quantity), `${a.role} sees quantities`).toBeGreaterThan(0);
      }
      expect(seen.deposits.length, `${a.role} sees that a deposit exists`).toBe(1);
      expect(seen.deposits[0]).toMatchObject({ status: "PARTIALLY_RETAINED", amount: null, retained_amount: null, refunded_amount: null });
      expect(seen.invoices).toEqual([]);
      expect(seen.returns.every((r: any) => r.late_fee === null)).toBe(true);
      for (const figure of [S.totals.total, S.totals.net]) expect(JSON.stringify(seen), `${a.role}: no order amount anywhere in the response`).not.toContain(String(figure / 1000));
      const listed = (await a.get(`/api/v1/rental-orders?q=${S.orderNumber}`)).data[0];
      expect(listed).toMatchObject({ id: S.orderId, total: null, net_total: null, deposit_required: null, status: "COMPLETED" });
      const onCalendar = (await a.get(`/api/v1/rental-orders/calendar?${window}`)).data.find((x: any) => x.id === S.orderId);
      expect(onCalendar).toMatchObject({ order_number: S.orderNumber, total: null });
      await a.expectError("GET", `${O}/profitability`, 403);
    }
    // The warehouse keeps the damage charges it recorded itself.
    expect((await wh.get(O)).data.incidents.filter((i: any) => i.type === "DAMAGE").map((i: any) => mm(i.charge_amount)).sort((x: number, y: number) => x - y)).toEqual([35_000, 120_000]);
    // Commercial and finance roles still see the money.
    for (const a of [sales, rental, accountant, gm]) {
      const full = (await a.get(O)).data;
      expect(mm(full.total), `${a.role} sees the order total`).toBe(S.totals.total);
      expect(mm(full.rental_order_items[0].unit_price), `${a.role} sees unit prices`).toBeGreaterThan(0);
      expect(mm(full.deposits[0].amount)).toBe(S.deposit);
      expect(mm((await a.get(`/api/v1/rental-orders?q=${S.orderNumber}`)).data[0].total)).toBe(S.totals.total);
    }
    // And the pages: no total block for the technician, one for the rental manager.
    await technician.open("/rental/orders");
    await technician.open(`/rental/orders/${S.orderId}`);
    if (!process.env.RENTAL_SIM_SKIP_PAGES) {
      const techPage = await technician.page.locator("body").innerText();
      expect(techPage).toContain(S.orderNumber);
      expect(techPage, "the technician's order page shows no totals").not.toMatch(/Total TTC|Net \(HT\)/);
      await rental.open(`/rental/orders/${S.orderId}`);
      expect(await rental.page.locator("body").innerText(), "the rental manager's order page shows the totals").toMatch(/Total TTC/);
    }
    await wh.open("/rental/orders");
    await wh.open("/rental/calendar");

    // Warehouse manager: physical flow only.
    await wh.expectError("GET", "/api/v1/rental-quotations", 403);
    await wh.expectError("GET", "/api/v1/rentals/requests", 403);
    await wh.expectError("PATCH", Q, 403, { depositAmount: "0" });
    await wh.expectError("POST", `${Q}/accept`, 403, { acceptedByName: "x" });
    await wh.expectError("GET", "/api/v1/invoices", 403);
    await wh.expectError("POST", `/api/v1/invoices/${S.invoiceId}/issue`, 403);
    await wh.expectError("PATCH", O, 403, { notes: "x" });
    await wh.expectError("GET", `${O}/profitability`, 403);

    // Accountant: reads the order, cannot change it.
    const acc = (await accountant.get(O)).data;
    expect(mm(acc.total)).toBe(S.totals.total);
    expect(acc.invoices.map((i: any) => i.id)).toEqual([S.invoiceId]);
    await accountant.expectError("PATCH", O, 403, { notes: "x" });
    await accountant.expectError("POST", `${O}/confirm`, 403);
    await accountant.expectError("POST", `${O}/transition`, 403, { status: "CANCELLED", reason: "x" });
    await accountant.expectError("POST", `${O}/checkout`, 403, { reservationId: randomUUID() });
    await accountant.expectError("POST", `${O}/incidents`, 403, { type: "OTHER", title: "x" });
    await accountant.expectError("GET", "/api/v1/rental-quotations", 403);
    await accountant.expectError("POST", "/api/v1/equipment", 403, { name: "x", categoryId: S.categoryId });
    await accountant.expectError("POST", "/api/v1/inventory/movements", 403, { equipmentId: S.chairs, warehouseId: S.warehouseId, movementType: "RECEIPT", quantity: 1 });

    // Sales: reads orders, does not run them or touch money.
    expect((await sales.get(O)).data.status).toBe("COMPLETED");
    await sales.expectError("PATCH", O, 403, { notes: "x" });
    await sales.expectError("POST", `${O}/deposit/settle`, 403, { retainAmount: "0" });
    await sales.expectError("POST", `${O}/invoices`, 403, { kind: "DEPOSIT" });
    await sales.expectError("POST", `/api/v1/equipment/${S.chairs}/pricing`, 403, { ...grid(CHAIR), validFrom: dateOf(at(0)) });
    await sales.expectError("POST", "/api/v1/inventory/movements", 403, { equipmentId: S.chairs, warehouseId: S.warehouseId, movementType: "ADJUSTMENT", quantity: 5, reason: "x" });

    // No session, no data.
    for (const path of ["/api/v1/rental-orders", `/api/v1/rental-orders/${S.orderId}`, "/api/v1/rental-quotations", "/api/v1/rentals/requests", "/api/v1/equipment", "/api/v1/inventory/balances"]) {
      const r = await visitor.context.request.get(`http://localhost:3000${path}`, { failOnStatusCode: false, maxRedirects: 0 });
      expect([401, 302, 307], `${path} without a session answered ${r.status()}`).toContain(r.status());
    }
  });
});
