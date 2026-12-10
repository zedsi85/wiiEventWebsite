import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { catalog, publicApi } from "@wiievent/validation";
import {
  buildQuote, mapAvailability, orderImages, periodLiteral, pickCurrentPricing, publicImageUrl, sanitizeSearch, toPublicPricing, tunisToday,
  PUBLIC_IMAGE_CACHE_CONTROL,
} from "@/server/modules/public/lib";
import { fitWithin, renameForType, UPLOAD_MAX_EDGE } from "@/lib/image-file";

const EQ = "00000000-0000-4000-8000-000000000301";
const EQ2 = "00000000-0000-4000-8000-000000000305";
const future = (days: number, hour = 8) => { const d = new Date(Date.now() + days * 86_400_000); d.setUTCHours(hour, 0, 0, 0); return d.toISOString(); };

function rentalBody(over: Record<string, unknown> = {}) {
  return {
    kind: "BOOKING",
    contact: { name: "Leila Ben Ali", email: "leila@example.tn", phone: "+216 20 123 456", company: "", customerType: "COMPANY" },
    startsAt: future(30), endsAt: future(32, 18),
    deliveryRequired: false,
    items: [{ equipmentId: EQ, quantity: 20 }],
    idempotencyKey: randomUUID(),
    website: "",
    consent: true,
    ...over,
  };
}

function briefBody(over: Record<string, unknown> = {}) {
  return {
    contact: { name: "Karim", email: "karim@example.tn", phone: "+216 98 765 432" },
    title: "Soirée de gala", eventType: "CORPORATE", eventDate: "2027-09-20", startTime: "19:00", expectedAttendees: "300", estimatedBudget: 25000,
    idempotencyKey: randomUUID(), website: "", consent: true, ...over,
  };
}

const issuePaths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) => (r.error?.issues ?? []).map((i) => i.path.join("."));

describe("public schemas — rental request", () => {
  it("accepts a valid booking and normalises optional text", () => {
    const r = publicApi.rentalRequest.parse(rentalBody());
    expect(r.kind).toBe("BOOKING");
    expect(r.contact.company).toBeUndefined();
    expect(r.items[0]!.quantity).toBe(20);
  });

  it("rejects a filled honeypot", () => {
    const r = publicApi.rentalRequest.safeParse(rentalBody({ website: "http://spam.example" }));
    expect(r.success).toBe(false);
    expect(issuePaths(r)).toContain("website");
  });

  it("requires explicit consent", () => {
    expect(issuePaths(publicApi.rentalRequest.safeParse(rentalBody({ consent: false })))).toContain("consent");
    const { consent: _c, ...noConsent } = rentalBody();
    expect(issuePaths(publicApi.rentalRequest.safeParse(noConsent))).toContain("consent");
  });

  it("requires a uuid idempotency key", () => {
    expect(issuePaths(publicApi.rentalRequest.safeParse(rentalBody({ idempotencyKey: "abc" })))).toContain("idempotencyKey");
  });

  it("rejects inverted, past and over-long periods", () => {
    expect(issuePaths(publicApi.rentalRequest.safeParse(rentalBody({ startsAt: future(10), endsAt: future(9) })))).toContain("endsAt");
    expect(issuePaths(publicApi.rentalRequest.safeParse(rentalBody({ startsAt: future(-10), endsAt: future(-9) })))).toContain("endsAt");
    expect(issuePaths(publicApi.rentalRequest.safeParse(rentalBody({ startsAt: future(1), endsAt: future(200) })))).toContain("endsAt");
  });

  it("requires a delivery address when delivery is requested", () => {
    expect(issuePaths(publicApi.rentalRequest.safeParse(rentalBody({ deliveryRequired: true })))).toContain("deliveryAddress");
    const ok = publicApi.rentalRequest.safeParse(rentalBody({ deliveryRequired: true, deliveryAddress: { line1: "Rue du Lac 12", city: "Tunis" } }));
    expect(ok.success).toBe(true);
    expect(ok.data?.deliveryAddress?.country).toBe("TN");
  });

  it("rejects duplicate items, empty carts and non-positive quantities", () => {
    expect(issuePaths(publicApi.rentalRequest.safeParse(rentalBody({ items: [{ equipmentId: EQ, quantity: 1 }, { equipmentId: EQ, quantity: 2 }] })))).toContain("items.1.equipmentId");
    expect(publicApi.rentalRequest.safeParse(rentalBody({ items: [] })).success).toBe(false);
    expect(publicApi.rentalRequest.safeParse(rentalBody({ items: [{ equipmentId: EQ, quantity: 0 }] })).success).toBe(false);
  });

  it("validates contact e-mail and phone", () => {
    const r = publicApi.rentalRequest.safeParse(rentalBody({ contact: { name: "A B", email: "not-an-email", phone: "call me" } }));
    expect(issuePaths(r)).toEqual(expect.arrayContaining(["contact.email", "contact.phone"]));
  });

  it("never accepts client prices (unknown keys are stripped)", () => {
    const r = publicApi.rentalRequest.parse(rentalBody({ items: [{ equipmentId: EQ, quantity: 1, unitPrice: "0.001" }], total: "1" }));
    expect(r.items[0]).toEqual({ equipmentId: EQ, quantity: 1 });
    expect("total" in r).toBe(false);
  });
});

describe("public schemas — event brief, availability, catalog", () => {
  it("accepts a valid brief and coerces numbers", () => {
    const b = publicApi.eventBrief.parse(briefBody());
    expect(b.expectedAttendees).toBe(300);
    expect(b.estimatedBudget).toBe("25000");
    expect(b.venueNeeded).toBe(false);
  });

  it("rejects honeypot, missing consent and bad dates on briefs", () => {
    expect(issuePaths(publicApi.eventBrief.safeParse(briefBody({ website: "x" })))).toContain("website");
    expect(issuePaths(publicApi.eventBrief.safeParse(briefBody({ consent: undefined })))).toContain("consent");
    expect(issuePaths(publicApi.eventBrief.safeParse(briefBody({ eventEndDate: "2027-09-19" })))).toContain("eventEndDate");
    expect(issuePaths(publicApi.eventBrief.safeParse(briefBody({ startTime: "7pm" })))).toContain("startTime");
    expect(issuePaths(publicApi.eventBrief.safeParse(briefBody({ eventType: "RAVE" })))).toContain("eventType");
  });

  it("validates availability and quote bodies", () => {
    expect(publicApi.availabilityRequest.safeParse({ startsAt: future(5), endsAt: future(6), items: [{ equipmentId: EQ, quantity: "3" }] }).success).toBe(true);
    expect(publicApi.quoteRequest.safeParse({ startsAt: future(5), endsAt: future(6), items: [{ equipmentId: "nope", quantity: 1 }] }).success).toBe(false);
    expect(publicApi.quoteRequest.safeParse({ startsAt: future(5), endsAt: future(6), items: [{ equipmentId: EQ, quantity: 1 }], customerType: "COMPANY" }).success).toBe(true);
  });

  it("caps catalog page size and validates the category slug", () => {
    expect(publicApi.catalogQuery.parse({}).pageSize).toBe(12);
    expect(publicApi.catalogQuery.safeParse({ pageSize: "500" }).success).toBe(false);
    expect(publicApi.catalogQuery.safeParse({ category: "Bad Slug" }).success).toBe(false);
    expect(publicApi.catalogQuery.parse({ q: "  " }).q).toBeUndefined();
  });
});

describe("equipment photo addresses", () => {
  const id = "00000000-0000-4000-8000-0000000000aa";

  it("builds a permanent address that does not depend on storage paths or expiring tokens", () => {
    expect(publicImageUrl("https://admin.wiievent.com", id)).toBe(`https://admin.wiievent.com/api/v1/public/images/${id}`);
    expect(publicImageUrl("https://admin.wiievent.com/", id)).toBe(`https://admin.wiievent.com/api/v1/public/images/${id}`);
    expect(publicImageUrl("http://localhost:3000", id)).not.toMatch(/token|sign/);
  });

  it("is publicly cacheable for a day", () => {
    expect(PUBLIC_IMAGE_CACHE_CONTROL).toContain("public");
    expect(PUBLIC_IMAGE_CACHE_CONTROL).toContain("max-age=86400");
    expect(PUBLIC_IMAGE_CACHE_CONTROL).toContain("s-maxage=86400");
  });

  it("accepts only a uuid as image id", () => {
    expect(publicApi.imageParam.safeParse({ id }).success).toBe(true);
    expect(publicApi.imageParam.safeParse({ id: "../../etc/passwd" }).success).toBe(false);
  });
});

describe("photo preparation before upload", () => {
  it("scales the longest edge down to the limit and keeps the aspect ratio", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200, scaled: true });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600, scaled: true });
    expect(fitWithin(6000, 100, 1600)).toEqual({ width: 1600, height: 27, scaled: true });
  });

  it("never enlarges a small photo", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600, scaled: false });
    expect(fitWithin(UPLOAD_MAX_EDGE, 900)).toEqual({ width: UPLOAD_MAX_EDGE, height: 900, scaled: false });
  });

  it("keeps at least one pixel on the short edge", () => {
    expect(fitWithin(100_000, 10, 1600)).toEqual({ width: 1600, height: 1, scaled: true });
  });

  it("renames the file for the encoded type", () => {
    expect(renameForType("IMG_0042.HEIC", "image/webp")).toBe("IMG_0042.webp");
    expect(renameForType("table.haute.png", "image/jpeg")).toBe("table.haute.jpg");
    expect(renameForType("noext", "image/png")).toBe("noext.png");
    expect(renameForType(".jpg", "image/webp")).toBe("photo.webp");
  });

  it("keeps the server limit below the 4.5 MB request cap of the hosting platform", () => {
    expect(catalog.IMAGE_MAX_BYTES).toBeLessThan(4.5 * 1024 * 1024);
  });
});

describe("catalog & quote helpers", () => {
  const row = (o: Partial<{ valid_from: string; valid_to: string | null; is_active: boolean; currency: string; daily_price: number }>) => ({
    currency: "TND", daily_price: 10, weekend_price: null, weekly_price: 50, deposit_amount: 20, valid_from: "2026-01-01", valid_to: null, is_active: true, ...o,
  });

  it("picks the current TND price like app.current_pricing()", () => {
    const rows = [row({ valid_from: "2026-01-01", daily_price: 10 }), row({ valid_from: "2026-10-01", daily_price: 12 }), row({ valid_from: "2027-01-01", daily_price: 99 }),
      row({ valid_from: "2026-11-01", is_active: false, daily_price: 1 }), row({ valid_from: "2026-11-01", currency: "EUR", daily_price: 2 })];
    expect(pickCurrentPricing(rows, "2026-11-03")?.daily_price).toBe(12);
    expect(pickCurrentPricing([row({ valid_to: "2026-06-30" })], "2026-11-03")).toBeNull();
    expect(toPublicPricing(pickCurrentPricing(rows, "2026-11-03"))).toEqual({ currency: "TND", daily: "12.000", weekend: null, weekly: "50.000", deposit: "20.000" });
  });

  it("orders images primary-first and sanitises search terms", () => {
    const imgs = [{ id: "2", alt_text: null, is_primary: false, sort_order: 0 }, { id: "1", alt_text: null, is_primary: true, sort_order: 5 }];
    expect(orderImages(imgs).map((i) => i.id)).toEqual(["1", "2"]);
    expect(sanitizeSearch("led,(wall)%")).toBe("led wall");
    expect(sanitizeSearch(" ,, ")).toBeUndefined();
  });

  it("hides stock unless the request cannot be met", () => {
    const res = mapAvailability([{ equipmentId: EQ, quantity: 10 }, { equipmentId: EQ2, quantity: 30 }], [
      { equipment_id: EQ, requested: 10, available: 400, is_available: true }, { equipment_id: EQ2, requested: 30, available: 16, is_available: false },
    ]);
    expect(res.allAvailable).toBe(false);
    expect(res.items[0]).toEqual({ equipmentId: EQ, requested: 10, available: true });
    expect(res.items[1]).toEqual({ equipmentId: EQ2, requested: 30, available: false, maxQuantity: 16 });
    expect(mapAvailability([{ equipmentId: EQ, quantity: 1 }], []).items[0]).toMatchObject({ available: false, maxQuantity: 0 });
  });

  it("builds the quote with the same rounding as submit_rental_request (20 chairs + 10 speakers, 3 days, 19 %)", () => {
    const q = buildQuote([
      { equipmentId: EQ, name: "Chaise", quantity: 20, days: 3, minRentalDays: 1, unitPeriodPrice: 12, depositPerUnit: 10 },
      { equipmentId: EQ2, name: "Enceinte", quantity: 10, days: 3, minRentalDays: 4, unitPeriodPrice: "270.000", depositPerUnit: "300" },
    ], 19);
    expect(q.subtotal).toBe("2940.000");
    expect(q.vatAmount).toBe("558.600");
    expect(q.total).toBe("3498.600");
    expect(q.depositTotal).toBe("3200.000");
    expect(q.lines[1]).toMatchObject({ lineTotal: "2700.000", meetsMinimum: false, minRentalDays: 4 });
    expect(q.days).toBe(3);
  });

  it("formats period literals and Tunis dates", () => {
    expect(periodLiteral("2027-01-01T00:00:00Z", "2027-01-02T00:00:00Z")).toBe("[2027-01-01T00:00:00Z,2027-01-02T00:00:00Z)");
    expect(tunisToday(new Date("2026-11-03T23:30:00Z"))).toBe("2026-11-04"); // UTC+1
  });
});
