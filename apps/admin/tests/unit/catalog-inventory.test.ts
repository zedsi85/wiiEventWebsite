import { describe, expect, it } from "vitest";
import { catalog, inventory } from "@wiievent/validation";
import { addDays, movementEffect, parseTstzRange, pickCurrentPrice, slugify, suggestSku, toCsv, toTstzRange, tunisToday } from "@/components/catalog/utils";

describe("slugify", () => {
  it("folds accents and collapses separators like app.slugify", () => {
    expect(slugify("Chaise Napoléon — Blanche")).toBe("chaise-napoleon-blanche");
    expect(slugify("  LED Par 64 (RGBW)  ")).toBe("led-par-64-rgbw");
    expect(slugify("Écran géant P3.9")).toBe("ecran-geant-p3-9");
  });
  it("produces slugs accepted by the database check", () => {
    for (const s of ["Tente 10×20 m", "--x--", "Ça va ?", "Mixer Yamaha QL5"]) {
      const out = slugify(s);
      expect(out).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });
  it("respects the max length without a trailing hyphen", () => {
    const s = slugify("a".repeat(10) + " " + "b".repeat(10), 11);
    expect(s).toBe("aaaaaaaaaa");
  });
});

describe("suggestSku", () => {
  it("uses up to three word stems", () => {
    expect(suggestSku("Chaise Napoléon blanche")).toBe("CHA-NAP-BLA");
    expect(suggestSku("LED Par 64")).toBe("LED-PAR-64");
    expect(suggestSku("Mixer de la régie")).toBe("MIX-REG");
    expect(suggestSku("")).toBe("ITEM");
    expect(suggestSku("Table ronde", 2)).toBe("TAB-RON-2");
  });
});

describe("tstzrange helpers", () => {
  it("parses PostgREST range literals", () => {
    const r = parseTstzRange('["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")');
    expect(r).toEqual({ start: "2027-06-10T08:00:00.000Z", end: "2027-06-12T18:00:00.000Z", lowerInclusive: true, upperInclusive: false });
  });
  it("handles offsets, unquoted bounds and infinity", () => {
    expect(parseTstzRange("[2027-01-01 01:00:00+01,)")).toEqual({ start: "2027-01-01T00:00:00.000Z", end: null, lowerInclusive: true, upperInclusive: false });
    expect(parseTstzRange('(,"2027-01-02 00:00:00+00"]')?.end).toBe("2027-01-02T00:00:00.000Z");
    expect(parseTstzRange("empty")).toBeNull();
    expect(parseTstzRange(null)).toBeNull();
  });
  it("builds half-open literals", () => {
    expect(toTstzRange("2027-01-01T00:00:00Z", "2027-01-02T00:00:00Z")).toBe("[2027-01-01T00:00:00Z,2027-01-02T00:00:00Z)");
  });
});

describe("pickCurrentPrice", () => {
  const rows = [
    { id: "a", currency: "TND", daily_price: 10, valid_from: "2026-01-01", valid_to: null, is_active: true },
    { id: "b", currency: "TND", daily_price: 12, valid_from: "2026-06-01", valid_to: null, is_active: true },
    { id: "c", currency: "TND", daily_price: 15, valid_from: "2027-01-01", valid_to: null, is_active: true },
    { id: "d", currency: "TND", daily_price: 99, valid_from: "2026-07-01", valid_to: null, is_active: false },
    { id: "e", currency: "EUR", daily_price: 4, valid_from: "2026-07-01", valid_to: null, is_active: true },
    { id: "f", currency: "TND", daily_price: 11, valid_from: "2026-08-01", valid_to: "2026-08-31", is_active: true },
  ];
  it("returns the latest active row valid on the date", () => {
    expect(pickCurrentPrice(rows, "2026-03-01")?.id).toBe("a");
    expect(pickCurrentPrice(rows, "2026-07-15")?.id).toBe("b");
    expect(pickCurrentPrice(rows, "2026-08-15")?.id).toBe("f");
    expect(pickCurrentPrice(rows, "2026-09-15")?.id).toBe("b");
    expect(pickCurrentPrice(rows, "2027-02-01")?.id).toBe("c");
    expect(pickCurrentPrice(rows, "2025-01-01")).toBeNull();
    expect(pickCurrentPrice(rows, "2026-07-15", "EUR")?.id).toBe("e");
  });
});

describe("misc helpers", () => {
  it("escapes CSV fields", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"'], [null, 3]])).toBe('a,b\r\n"x,y","say ""hi"""\r\n,3\r\n');
  });
  it("adds days across month ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("formats today in Tunis", () => {
    expect(tunisToday(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
  it("mirrors balance effects of movements", () => {
    expect(movementEffect("WRITE_OFF", 2)).toEqual({ total: -2, onHand: -2 });
    expect(movementEffect("CHECKOUT", 3)).toEqual({ total: 0, onHand: -3 });
    expect(movementEffect("ADJUSTMENT", -1)).toEqual({ total: -1, onHand: -1 });
  });
});

describe("schemas", () => {
  it("rejects negative receipts and accepts negative adjustments with a reason", () => {
    const base = { equipmentId: crypto.randomUUID(), warehouseId: crypto.randomUUID() };
    expect(inventory.recordMovement.safeParse({ ...base, movementType: "RECEIPT", quantity: -2 }).success).toBe(false);
    expect(inventory.recordMovement.safeParse({ ...base, movementType: "ADJUSTMENT", quantity: -2 }).success).toBe(false);
    expect(inventory.recordMovement.safeParse({ ...base, movementType: "ADJUSTMENT", quantity: -2, reason: "count" }).success).toBe(true);
    expect(inventory.recordMovement.safeParse({ ...base, movementType: "CHECKOUT", quantity: 2 }).success).toBe(false);
  });
  it("normalises money and refuses inverted validity", () => {
    const p = catalog.createPricing.parse({ dailyPrice: 45, validFrom: "2026-11-01" });
    expect(p.dailyPrice).toBe("45");
    expect(p.currency).toBe("TND");
    expect(catalog.createPricing.safeParse({ dailyPrice: "1", validFrom: "2026-11-02", validTo: "2026-11-01" }).success).toBe(false);
  });
  it("refuses transfers to the same warehouse", () => {
    const wh = crypto.randomUUID();
    expect(inventory.createTransfer.safeParse({ fromWarehouseId: wh, toWarehouseId: wh, items: [{ equipmentId: crypto.randomUUID(), quantity: 1 }] }).success).toBe(false);
  });
});
