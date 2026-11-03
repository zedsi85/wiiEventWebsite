import { describe, expect, it } from "vitest";
import { logistics, procurement, workforce } from "@wiievent/validation";
import {
  addDays, addressFrom, conflictMessage, expiryState, formatAddress, fromLocalInput, outstanding, parseRange, poActions, rangeTouchesDay, rangesOverlap,
  staffHref, staffSlug, staffTypeFromSlug, startOfWeek, toLocalInput, toRange, weekDays,
} from "@/server/modules/operations/helpers";

describe("tstzrange parsing", () => {
  it("parses PostgREST quoted ranges", () => {
    expect(parseRange('["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")')).toEqual({ start: "2027-06-10T08:00:00.000Z", end: "2027-06-12T18:00:00.000Z" });
  });
  it("parses offsets with minutes and unquoted bounds", () => {
    expect(parseRange("[2027-06-10T09:00:00+01:00,2027-06-10T10:30:00+01:00)")).toEqual({ start: "2027-06-10T08:00:00.000Z", end: "2027-06-10T09:30:00.000Z" });
  });
  it("rejects garbage and unbounded ranges", () => {
    expect(parseRange(null)).toBeNull();
    expect(parseRange("empty")).toBeNull();
    expect(parseRange('["2027-06-10 08:00:00+00",)')).toBeNull();
  });
  it("builds half-open literals and checks overlap", () => {
    expect(toRange("2027-01-01T00:00:00Z", "2027-01-02T00:00:00Z")).toBe("[2027-01-01T00:00:00Z,2027-01-02T00:00:00Z)");
    const a = { start: "2027-01-01T08:00:00Z", end: "2027-01-01T10:00:00Z" };
    expect(rangesOverlap(a, { start: "2027-01-01T10:00:00Z", end: "2027-01-01T12:00:00Z" })).toBe(false);
    expect(rangesOverlap(a, { start: "2027-01-01T09:59:00Z", end: "2027-01-01T12:00:00Z" })).toBe(true);
  });
});

describe("calendar weeks", () => {
  it("starts weeks on Monday", () => {
    expect(startOfWeek("2026-11-03")).toBe("2026-11-02"); // Tuesday → Monday
    expect(startOfWeek("2026-11-08")).toBe("2026-11-02"); // Sunday → previous Monday
    expect(weekDays("2026-12-31")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("matches ranges to Tunis calendar days", () => {
    // 23:30 UTC on the 2nd is 00:30 on the 3rd in Tunis (UTC+1)
    const r = { start: "2026-11-02T23:30:00Z", end: "2026-11-03T01:00:00Z" };
    expect(rangeTouchesDay(r, "2026-11-03")).toBe(true);
    expect(rangeTouchesDay(r, "2026-11-02")).toBe(false);
  });
  it("round-trips datetime-local values in Tunis time", () => {
    expect(fromLocalInput("2026-11-03T09:30")).toBe("2026-11-03T08:30:00.000Z");
    expect(toLocalInput("2026-11-03T08:30:00.000Z")).toBe("2026-11-03T09:30");
    expect(fromLocalInput("")).toBeUndefined();
  });
});

describe("misc helpers", () => {
  it("maps staff slugs", () => {
    expect(staffTypeFromSlug("employee")).toBe("EMPLOYEE");
    expect(staffSlug("FREELANCER")).toBe("freelancer");
    expect(staffHref("EMPLOYEE", "x")).toBe("/operations/staff/employee/x");
  });
  it("formats addresses", () => {
    expect(formatAddress({ line1: "Rue du Lac", city: "Tunis", postalCode: "1053", country: "TN" })).toBe("Rue du Lac, 1053 Tunis");
    expect(formatAddress("Free text")).toBe("Free text");
    expect(formatAddress(null)).toBe("");
    expect(addressFrom({ line1: " ", city: "" })).toBeUndefined();
    expect(addressFrom({ line1: "Rue 1", city: "Sousse" })).toEqual({ country: "TN", line1: "Rue 1", city: "Sousse" });
  });
  it("computes expiry warnings", () => {
    expect(expiryState("2026-11-01", "2026-11-03")).toBe("expired");
    expect(expiryState("2026-11-20", "2026-11-03")).toBe("soon");
    expect(expiryState("2027-06-01", "2026-11-03")).toBe("ok");
    expect(expiryState(null, "2026-11-03")).toBe("unknown");
  });
  it("offers purchase-order actions per status", () => {
    expect(poActions("DRAFT", 0)).toMatchObject({ edit: true, send: false, cancel: true });
    expect(poActions("DRAFT", 2).send).toBe(true);
    expect(poActions("SENT", 2)).toMatchObject({ edit: false, confirm: true, receive: false });
    expect(poActions("PARTIALLY_RECEIVED", 2)).toMatchObject({ receive: true, cancel: false });
    expect(poActions("RECEIVED", 2)).toEqual({ edit: false, send: false, confirm: false, receive: false, cancel: false });
    expect(outstanding("10.00", "4")).toBe(6);
    expect(outstanding(2, 5)).toBe(0);
  });
  it("prefers the database message for double-booking conflicts", () => {
    expect(conflictMessage("STAFF_DOUBLE_BOOKED", "generic", { message: "Vehicle or driver is already scheduled" })).toBe("Vehicle or driver is already scheduled");
    expect(conflictMessage("CONFLICT", "generic", { message: "x" })).toBe("generic");
  });
});

describe("validation schemas", () => {
  it("requires a project or an order when assigning staff", () => {
    const base = { staffType: "EMPLOYEE", staffId: "00000000-0000-4000-8000-000000000601", roleTitle: "Tech", startsAt: "2027-01-01T08:00:00Z", endsAt: "2027-01-01T18:00:00Z" };
    expect(workforce.assignStaff.safeParse(base).success).toBe(false);
    const ok = workforce.assignStaff.parse({ ...base, eventProjectId: "00000000-0000-4000-8000-000000000999" });
    expect(ok.rateKind).toBe("DAILY");
    expect(ok.status).toBe("PLANNED");
    expect(workforce.assignStaff.safeParse({ ...base, eventProjectId: "00000000-0000-4000-8000-000000000999", endsAt: "2027-01-01T07:00:00Z" }).success).toBe(false);
  });
  it("requires a reason to reject a timesheet", () => {
    expect(workforce.updateTimesheet.safeParse({ status: "REJECTED" }).success).toBe(false);
    expect(workforce.updateTimesheet.safeParse({ status: "REJECTED", rejectionReason: "Wrong day" }).success).toBe(true);
    expect(workforce.createTimesheet.safeParse({ staffType: "EMPLOYEE", staffId: "00000000-0000-4000-8000-000000000601", workDate: "2027-01-01", hours: 25 }).success).toBe(false);
  });
  it("normalises purchase-order lines and only allows workflow targets", () => {
    const line = procurement.createPurchaseOrderItem.parse({ description: "Chairs", quantity: "3", unitCost: 12.5 });
    expect(line).toMatchObject({ quantity: 3, unitCost: "12.5", discountPercent: 0, discountAmount: "0", category: "SUPPLIER", unit: "unit" });
    expect(procurement.transitionPurchaseOrder.safeParse({ status: "PARTIALLY_RECEIVED" }).success).toBe(false);
    expect(procurement.createPurchaseOrder.safeParse({}).success).toBe(false);
  });
  it("validates deliveries and vehicles", () => {
    expect(logistics.planDelivery.safeParse({ startsAt: "2027-01-01T08:00:00Z", endsAt: "2027-01-01T10:00:00Z" }).success).toBe(false);
    expect(logistics.transitionDelivery.safeParse({ status: "PLANNED" }).success).toBe(false);
    expect(logistics.createDriver.parse({ staffType: "EMPLOYEE", staffId: "00000000-0000-4000-8000-000000000603", licenseCategories: ["b", "c"] }).licenseCategories).toEqual(["B", "C"]);
  });
});
