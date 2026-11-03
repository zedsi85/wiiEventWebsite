/**
 * Public website API — SQL level. The public routes run with the service-role client,
 * so these tests call the same functions under the service_role claim, and check that
 * anonymous database sessions cannot reach them directly.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Sql } from "postgres";
import { asService, asUser, connect, createBulkEquipment, createUser, uuid, type Fixture } from "./helpers";

let sql: Sql;
let fx: Fixture;

const CHAIRS = "00000000-0000-4000-8000-000000000301";
const SPEAKERS = "00000000-0000-4000-8000-000000000305";
const STARTS = "2027-07-14T08:00:00Z"; // Wednesday
const ENDS = "2027-07-16T18:00:00Z"; // 3 billable days

beforeAll(async () => {
  sql = connect(4);
  fx = await createBulkEquipment(sql, { quantity: 5, name: "Public test light", dailyPrice: "25.000" });
});
afterAll(async () => { await sql.end(); });

describe("public catalog data", () => {
  it("prices a cart line from the catalog (price_rental_line) like the quote endpoint", async () => {
    const [line] = await asService(sql, (tx) => tx`select * from public.price_rental_line(${CHAIRS}::uuid, ${`[${STARTS},${ENDS})`}::tstzrange, 20, null, 'TND')`);
    expect(line!.days).toBe(3);
    expect(line!.unit_period_price).toBe("12.000");
    expect(line!.deposit_per_unit).toBe("10.000");
    const [tax] = await sql`select rate_percent from public.tax_rates where is_default and is_active`;
    expect(tax!.rate_percent).toBe("19.000");
  });

  it("checks availability for a cart and reports shortfalls", async () => {
    const rows = await asService(sql, (tx) => tx`select * from public.check_availability_many(${tx.json([
      { equipmentId: fx.equipmentId, warehouseId: fx.warehouseId, quantity: 3, startsAt: STARTS, endsAt: ENDS },
      { equipmentId: fx.equipmentId, warehouseId: fx.warehouseId, quantity: 9, startsAt: STARTS, endsAt: ENDS },
    ])})`);
    expect(rows[0]!.is_available).toBe(true);
    expect(rows[1]!.is_available).toBe(false);
    expect(rows[1]!.available).toBe(5);
  });

  it("is_public settings are the only ones a role-less session sees; anonymous sessions see none", async () => {
    const nobody = await createUser(sql, [], "nobody");
    const rows = await asUser(sql, nobody, (tx) => tx`select key from public.settings order by key`);
    const keys = rows.map((r) => r.key);
    expect(keys).toContain("company.identity");
    expect(keys).not.toContain("numbering.invoice");
    // the config endpoint reads `is_public` rows with the service client — the same set
    const pub = await asService(sql, (tx) => tx`select key from public.settings where is_public order by key`);
    expect(pub.map((r) => r.key)).toEqual(keys);
    await expect(asUser(sql, null, (tx) => tx`select key from public.settings`)).rejects.toMatchObject({ code: "42501" });
  });
});

describe("website rental request", () => {
  const key = uuid();
  let requestId: string;

  it("creates a WEBSITE request priced from the catalog, with items and a CRM lead", async () => {
    const [r] = await asService(sql, (tx) => tx`select * from public.submit_rental_request(${tx.json({
      kind: "BOOKING", source: "WEBSITE", contactName: "Amel Website", contactEmail: `amel-${key.slice(0, 8)}@example.tn`, contactPhone: "+216 20 000 000",
      companyName: "Studio Amel", customerType: "COMPANY", startsAt: STARTS, endsAt: ENDS, deliveryRequired: true,
      deliveryAddress: { line1: "Rue du Lac 12", city: "Tunis", country: "TN" }, venueName: "Les Berges du Lac", eventType: "Launch",
      notes: "Évènement test", idempotencyKey: key, ip: "203.0.113.7", userAgent: "vitest", metadata: { channel: "website", consent: true },
      items: [{ equipmentId: CHAIRS, quantity: 20 }, { equipmentId: SPEAKERS, quantity: 2 }],
    })})`);
    requestId = r!.id;
    expect(r!.source).toBe("WEBSITE");
    expect(r!.status).toBe("NEW");
    expect(r!.request_number).toMatch(/\S+/);
    expect(r!.estimated_subtotal).toBe("780.000"); // 20×12 + 2×270
    expect(r!.estimated_total).toBe("928.200"); // +19 %
    expect(r!.ip_address).toBe("203.0.113.7");
    expect(r!.metadata).toMatchObject({ channel: "website", consent: true });
    expect(r!.lead_id).toBeTruthy();
    const items = await sql`select equipment_id, quantity, availability_ok from public.rental_request_items where request_id = ${requestId} order by sort_order`;
    expect(items.map((i) => [i.equipment_id, i.quantity, i.availability_ok])).toEqual([[CHAIRS, 20, true], [SPEAKERS, 2, true]]);
    const [lead] = await sql`select source, division from public.leads where id = ${r!.lead_id}`;
    expect(lead).toMatchObject({ source: "WEBSITE", division: "RENTAL" });
  });

  it("replays idempotently: same key returns the same request, nothing duplicated", async () => {
    const [again] = await asService(sql, (tx) => tx`select * from public.submit_rental_request(${tx.json({
      kind: "BOOKING", contactName: "Amel Website", contactEmail: "other@example.tn", startsAt: STARTS, endsAt: ENDS, idempotencyKey: key,
      items: [{ equipmentId: CHAIRS, quantity: 1 }],
    })})`);
    expect(again!.id).toBe(requestId);
    const [{ n }] = await sql`select count(*)::int n from public.rental_requests where idempotency_key = ${key}` as unknown as [{ n: number }];
    expect(n).toBe(1);
    const [{ items }] = await sql`select count(*)::int items from public.rental_request_items where request_id = ${requestId}` as unknown as [{ items: number }];
    expect(items).toBe(2);
  });

  it("records a QUOTATION request kind", async () => {
    const [q] = await asService(sql, (tx) => tx`select * from public.submit_rental_request(${tx.json({
      kind: "QUOTATION", source: "WEBSITE", contactName: "Quote Only", contactPhone: "+216 22 111 222", startsAt: STARTS, endsAt: ENDS,
      idempotencyKey: uuid(), items: [{ equipmentId: fx.equipmentId, quantity: 2 }],
    })})`);
    expect(q!.kind).toBe("QUOTATION");
    expect(q!.estimated_subtotal).toBe("150.000"); // 2 × 3 × 25
  });

  it("denies anonymous database sessions (the website must go through the API)", async () => {
    await expect(asUser(sql, null, (tx) => tx`select * from public.submit_rental_request(${tx.json({
      contactName: "Bot", contactEmail: "bot@example.tn", startsAt: STARTS, endsAt: ENDS, items: [{ equipmentId: CHAIRS, quantity: 1 }],
    })})`)).rejects.toMatchObject({ code: "42501" });
    await expect(asUser(sql, null, (tx) => tx`select * from public.rental_requests limit 1`)).rejects.toMatchObject({ code: "42501" });
  });
});

describe("website event brief", () => {
  const key = uuid();
  let briefId: string;

  it("creates a WEBSITE brief and an EVENT_PRODUCTION lead", async () => {
    const [b] = await asService(sql, (tx) => tx`select * from public.submit_event_brief(${tx.json({
      source: "WEBSITE", contactName: "Karim Brief", contactEmail: `karim-${key.slice(0, 8)}@example.tn`, contactPhone: "+216 98 765 432", companyName: "Karim & Co",
      customerType: "COMPANY", title: "Lancement produit Karim", eventType: "PRODUCT_LAUNCH", eventDate: "2027-10-02", startTime: "18:30", durationHours: 4,
      locationName: "Cité de la Culture", city: "Tunis", venueNeeded: false, expectedAttendees: 250, objectives: "Lancer la nouvelle gamme",
      soundRequirements: "Line array", ledRequirements: "Mur LED 6×3", estimatedBudget: 40000, currency: "TND", idempotencyKey: key, ip: "203.0.113.8",
      metadata: { channel: "website", consent: true },
    })})`);
    briefId = b!.id;
    expect(b!.source).toBe("WEBSITE");
    expect(b!.status).toBe("NEW");
    expect(b!.event_type).toBe("PRODUCT_LAUNCH");
    expect(b!.estimated_budget).toBe("40000.000");
    expect(b!.brief_number).toMatch(/\S+/);
    const [lead] = await sql`select division, source, estimated_value from public.leads where id = ${b!.lead_id}`;
    expect(lead).toMatchObject({ division: "EVENT_PRODUCTION", source: "WEBSITE", estimated_value: "40000.000" });
  });

  it("replays idempotently", async () => {
    const [again] = await asService(sql, (tx) => tx`select id from public.submit_event_brief(${tx.json({ contactName: "x", contactEmail: "x@example.tn", title: "Other", idempotencyKey: key })})`);
    expect(again!.id).toBe(briefId);
  });

  it("denies anonymous database sessions", async () => {
    await expect(asUser(sql, null, (tx) => tx`select * from public.submit_event_brief(${tx.json({ contactName: "Bot", contactEmail: "bot@example.tn", title: "Spam" })})`))
      .rejects.toMatchObject({ code: "42501" });
  });
});
