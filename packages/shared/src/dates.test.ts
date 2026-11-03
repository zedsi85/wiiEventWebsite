import { describe, expect, it } from "vitest";
import { intervalsOverlap, isWeekendInTunis, rentalDays, tunisDayEndUtc, tunisDayStartUtc } from "./dates";

describe("dates", () => {
  it("converts a Tunis calendar day to UTC bounds (UTC+1, no DST)", () => {
    expect(tunisDayStartUtc("2026-07-10")).toBe("2026-07-09T23:00:00.000Z");
    expect(tunisDayEndUtc("2026-07-10")).toBe("2026-07-10T23:00:00.000Z");
  });

  it("counts rental days per started calendar day", () => {
    expect(rentalDays("2026-07-03T08:00:00Z", "2026-07-05T17:00:00Z")).toBe(3);
    expect(rentalDays("2026-07-03T08:00:00Z", "2026-07-03T17:00:00Z")).toBe(1);
    expect(rentalDays(tunisDayStartUtc("2026-07-03"), tunisDayEndUtc("2026-07-05"))).toBe(3);
    expect(() => rentalDays("2026-07-05T00:00:00Z", "2026-07-03T00:00:00Z")).toThrow(RangeError);
  });

  it("detects weekends in Tunis", () => {
    expect(isWeekendInTunis("2026-07-04T10:00:00Z")).toBe(true); // Saturday
    expect(isWeekendInTunis("2026-07-06T10:00:00Z")).toBe(false);
  });

  it("checks half-open overlap", () => {
    const d = (s: string) => new Date(s);
    expect(intervalsOverlap(d("2026-01-01"), d("2026-01-03"), d("2026-01-03"), d("2026-01-05"))).toBe(false);
    expect(intervalsOverlap(d("2026-01-01"), d("2026-01-04"), d("2026-01-03"), d("2026-01-05"))).toBe(true);
  });
});
