import { describe, expect, it } from "vitest";
import { events } from "@wiievent/validation";
import {
  allowedProjectTransitions, groupBy, isoToLocalInput, localInputToIso, monthGrid, needsReason, parseRange, phaseOnDay, progress, shiftMonth, toRange, tunisDay, variance,
} from "@/components/events/lib";

describe("events helpers", () => {
  it("parses PostgREST tstzrange strings", () => {
    expect(parseRange('["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")')).toEqual({ start: "2027-06-10T08:00:00.000Z", end: "2027-06-12T18:00:00.000Z" });
    expect(parseRange("[2027-06-10 09:30:00+01,2027-06-10 10:00:00+01)")).toEqual({ start: "2027-06-10T08:30:00.000Z", end: "2027-06-10T09:00:00.000Z" });
    expect(parseRange(null)).toEqual({ start: null, end: null });
    expect(parseRange("empty")).toEqual({ start: null, end: null });
    expect(toRange("2027-01-01T00:00:00Z", "2027-01-02T00:00:00Z")).toBe("[2027-01-01T00:00:00Z,2027-01-02T00:00:00Z)");
  });

  it("offers only allowed manual transitions (never APPROVED; COMPLETED only with close permission)", () => {
    expect(allowedProjectTransitions("NEGOTIATION", { canClose: false })).toEqual(["PROPOSAL_PREPARATION", "LOST", "CANCELLED"]);
    expect(allowedProjectTransitions("FINANCIAL_CLOSURE", { canClose: false })).toEqual([]);
    expect(allowedProjectTransitions("FINANCIAL_CLOSURE", { canClose: true })).toEqual(["COMPLETED"]);
    expect(allowedProjectTransitions("EVENT_LIVE", { canClose: true })).toEqual(["DISMANTLING"]);
    expect(allowedProjectTransitions("COMPLETED", { canClose: true })).toEqual([]);
    expect(needsReason("LOST")).toBe(true);
    expect(needsReason("PRODUCTION")).toBe(false);
  });

  it("builds Monday-first month grids of whole weeks", () => {
    const g = monthGrid("2027-09"); // 1 Sept 2027 is a Wednesday
    expect(g[0]).toBe("2027-08-30");
    expect(g.length % 7).toBe(0);
    expect(g).toContain("2027-09-30");
    expect(g[g.length - 1]).toBe("2027-10-03");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2027-12", 1)).toBe("2028-01");
  });

  it("assigns setup / event / dismantling phases per Tunis day", () => {
    const p = { setup_starts_at: "2027-09-19T07:00:00Z", starts_at: "2027-09-20T18:00:00Z", ends_at: "2027-09-20T23:30:00Z", dismantle_ends_at: "2027-09-21T10:00:00Z" };
    expect(phaseOnDay("2027-09-18", p)).toBeNull();
    expect(phaseOnDay("2027-09-19", p)).toBe("setup");
    // 23:30Z is 00:30 on the 21st in Tunis: the event spans two Tunis days
    expect(tunisDay("2027-09-20T23:30:00Z")).toBe("2027-09-21");
    expect(phaseOnDay("2027-09-21", p)).toBe("event");
    expect(phaseOnDay("2027-09-22", p)).toBeNull();
    expect(phaseOnDay("2027-09-20", { ...p, starts_at: null })).toBeNull();
  });

  it("converts datetime-local values in Africa/Tunis (UTC+1)", () => {
    expect(localInputToIso("2027-09-20T19:00")).toBe("2027-09-20T18:00:00.000Z");
    expect(localInputToIso("")).toBeUndefined();
    expect(isoToLocalInput("2027-09-20T18:00:00.000Z")).toBe("2027-09-20T19:00");
    expect(isoToLocalInput(null)).toBe("");
  });

  it("groups, measures progress and variance", () => {
    const g = groupBy([{ s: "TODO" }, { s: "DONE" }, { s: "TODO" }], ["TODO", "IN_PROGRESS", "DONE"] as const, (r) => r.s as "TODO" | "DONE");
    expect(g.TODO).toHaveLength(2);
    expect(g.IN_PROGRESS).toEqual([]);
    expect(progress(1, 3)).toBe(33);
    expect(progress(0, 0)).toBe(0);
    expect(variance("1000.000", "1250.500")).toBe(250.5);
    expect(variance(500, null)).toBe(-500);
  });
});

describe("events validation", () => {
  it("requires a contact channel and ordered dates on briefs; defaults source to ADMIN", () => {
    expect(events.createBrief.safeParse({ contactName: "A", title: "T" }).success).toBe(false);
    const ok = events.createBrief.parse({ contactName: "A", contactPhone: "+216 20 000 000", title: "T", estimatedBudget: 25000, expectedAttendees: "300" });
    expect(ok.source).toBe("ADMIN");
    expect(ok.estimatedBudget).toBe("25000");
    expect(ok.expectedAttendees).toBe(300);
    expect(events.createBrief.safeParse({ contactName: "A", contactEmail: "a@b.tn", title: "T", eventDate: "2027-05-02", eventEndDate: "2027-05-01" }).success).toBe(false);
  });

  it("requires a reason to cancel or lose a project", () => {
    expect(events.transitionProject.safeParse({ status: "CANCELLED" }).success).toBe(false);
    expect(events.transitionProject.safeParse({ status: "LOST", reason: "Budget" }).success).toBe(true);
    expect(events.transitionProject.safeParse({ status: "PRE_PRODUCTION" }).success).toBe(true);
  });

  it("validates proposal items as decimal strings with sane defaults", () => {
    const it = events.createItem.parse({ description: "Mur LED", unitPrice: 150, quantity: "18", duration: 2 });
    expect(it).toMatchObject({ category: "OTHER", quantity: 18, duration: 2, unit: "unit", unitCost: "0", unitPrice: "150", discountPercent: 0, isOptional: false });
    expect(events.createItem.safeParse({ description: "x", quantity: 0 }).success).toBe(false);
    expect(events.createItem.safeParse({ description: "x", unitPrice: "-1" }).success).toBe(false);
    expect(events.createItem.safeParse({ description: "x", discountPercent: 120 }).success).toBe(false);
  });

  it("validates approval, staff assignment windows and deposit percentages", () => {
    expect(events.approveProposal.parse({ acceptedByName: "Leila" }).method).toBe("SIGNED_DOCUMENT");
    expect(events.approveProposal.safeParse({ acceptedByName: "" }).success).toBe(false);
    const base = { staffType: "FREELANCER", staffId: "00000000-0000-4000-8000-000000000611" };
    expect(events.assignStaff.safeParse({ ...base, startsAt: "2027-09-20T10:00:00Z", endsAt: "2027-09-20T09:00:00Z" }).success).toBe(false);
    expect(events.assignStaff.parse({ ...base, startsAt: "2027-09-20T08:00:00Z", endsAt: "2027-09-20T20:00:00Z" }).rateKind).toBe("DAILY");
    expect(events.createProjectInvoice.parse({ kind: "DEPOSIT" }).percent).toBe(30);
    expect(events.createProjectInvoice.safeParse({ kind: "DEPOSIT", percent: 0 }).success).toBe(false);
  });
});
