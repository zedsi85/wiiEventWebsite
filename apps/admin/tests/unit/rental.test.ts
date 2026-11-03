import { describe, expect, it } from "vitest";
import { rental } from "@wiievent/validation";
import {
  addDays, coversDay, insufficientLines, isOverdue, monthGrid, orderActions, orderStepIndex, parseRange, searchTerm, startOfWeek, toRange, weekDays,
} from "@/components/rental/utils";

describe("rental utils", () => {
  it("parses tstzrange literals from PostgREST", () => {
    expect(parseRange('["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")')).toEqual({ start: "2027-06-10T08:00:00.000Z", end: "2027-06-12T18:00:00.000Z" });
    expect(parseRange("[2027-06-10T08:00:00Z,2027-06-11T08:00:00Z)")).toEqual({ start: "2027-06-10T08:00:00.000Z", end: "2027-06-11T08:00:00.000Z" });
    expect(parseRange(null)).toBeNull();
    expect(parseRange("empty")).toBeNull();
    expect(toRange("a", "b")).toBe("[a,b)");
  });

  it("sanitises search terms for PostgREST or-filters", () => {
    expect(searchTerm("  chaise, (blanche)%  ")).toBe("chaise blanche");
    expect(searchTerm("   ")).toBeNull();
    expect(searchTerm(undefined)).toBeNull();
  });

  it("flags overdue returns only for orders still out", () => {
    const now = new Date("2027-06-15T00:00:00Z");
    expect(isOverdue({ status: "ACTIVE", ends_at: "2027-06-12T18:00:00Z", return_due_at: null }, now)).toBe(true);
    expect(isOverdue({ status: "DISPATCHED", ends_at: "2027-06-20T18:00:00Z" }, now)).toBe(false);
    expect(isOverdue({ status: "COMPLETED", ends_at: "2027-06-12T18:00:00Z" }, now)).toBe(false);
  });

  it("maps statuses to stepper positions and actions", () => {
    expect(orderStepIndex("DRAFT")).toBe(0);
    expect(orderStepIndex("COMPLETED")).toBe(7);
    expect(orderStepIndex("CANCELLED")).toBe(-1);
    expect(orderActions("PENDING_PAYMENT")).toEqual(["confirm", "cancel"]);
    expect(orderActions("PREPARING")).toContain("checkout");
    expect(orderActions("DISPATCHED")).not.toContain("cancel");
    expect(orderActions("COMPLETED")).toEqual([]);
  });

  it("extracts INSUFFICIENT_STOCK lines from error details", () => {
    expect(insufficientLines({ lines: [{ equipmentId: "e", requested: 3, available: 2 }] })).toHaveLength(1);
    expect(insufficientLines({ hint: '{"equipmentId":"e","warehouseId":"w","requested":3,"available":1}' })).toEqual([{ equipmentId: "e", requested: 3, available: 1 }]);
    expect(insufficientLines({ hint: "not json" })).toEqual([]);
    expect(insufficientLines(null)).toEqual([]);
  });

  it("builds Monday-first calendar grids", () => {
    expect(startOfWeek("2027-06-10")).toBe("2027-06-07"); // Thursday → Monday
    const grid = monthGrid("2027-06-18");
    expect(grid).toHaveLength(6);
    expect(grid[0]![0]).toBe("2027-05-31");
    expect(grid.flat()).toContain("2027-06-30");
    expect(weekDays("2027-06-13")).toEqual(["2027-06-07", "2027-06-08", "2027-06-09", "2027-06-10", "2027-06-11", "2027-06-12", "2027-06-13"]);
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
  });

  it("computes the Tunis days covered by a period (end at midnight excluded)", () => {
    expect(coversDay("2027-06-10T08:00:00Z", "2027-06-12T18:00:00Z", "2027-06-12")).toBe(true);
    expect(coversDay("2027-06-10T08:00:00Z", "2027-06-12T18:00:00Z", "2027-06-13")).toBe(false);
    // 23:00 UTC is midnight in Tunis: the next Tunis day is the end, exclusive
    expect(coversDay("2027-06-10T08:00:00Z", "2027-06-11T23:00:00Z", "2027-06-12")).toBe(false);
    expect(coversDay("2027-06-09T23:30:00Z", "2027-06-10T10:00:00Z", "2027-06-10")).toBe(true);
  });
});

describe("rental validation", () => {
  const base = { contactName: "A", contactEmail: "a@b.tn", startsAt: "2027-06-10T08:00:00Z", endsAt: "2027-06-12T18:00:00Z", items: [{ equipmentId: "00000000-0000-4000-8000-000000000301", quantity: 2 }] };
  it("accepts an admin request and defaults the source", () => {
    const r = rental.createRequest.parse(base);
    expect(r.source).toBe("ADMIN");
    expect(r.kind).toBe("QUOTATION");
  });
  it("rejects inverted periods, missing contact channel and empty items", () => {
    expect(rental.createRequest.safeParse({ ...base, endsAt: "2027-06-09T08:00:00Z" }).success).toBe(false);
    expect(rental.createRequest.safeParse({ ...base, contactEmail: undefined }).success).toBe(false);
    expect(rental.createRequest.safeParse({ ...base, items: [] }).success).toBe(false);
  });
  it("distinguishes catalog and free quotation lines", () => {
    const eq = rental.addQuotationItem.parse({ equipmentId: "00000000-0000-4000-8000-000000000301", quantity: 3 });
    expect("unitPrice" in eq).toBe(false);
    const free = rental.addQuotationItem.parse({ description: "Transport", quantity: 1, unitPrice: 120 });
    expect(free).toMatchObject({ description: "Transport", unitPrice: "120", days: 1 });
    expect(rental.addQuotationItem.safeParse({ quantity: 1 }).success).toBe(false);
  });
  it("requires a reason to cancel and at least one inspected unit", () => {
    expect(rental.transitionOrder.safeParse({ status: "CANCELLED" }).success).toBe(false);
    expect(rental.transitionOrder.safeParse({ status: "CANCELLED", reason: "Client cancelled" }).success).toBe(true);
    expect(rental.inspectAllocation.safeParse({ allocationId: "00000000-0000-4000-8000-000000000301", quantityOk: 0 }).success).toBe(false);
  });
});
