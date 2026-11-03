import { describe, expect, it } from "vitest";
import { EVENT_PROJECT_TRANSITIONS, RENTAL_ORDER_TRANSITIONS, canTransition, humanize } from "./enums";

describe("transitions", () => {
  it("allows the documented rental order path", () => {
    const path = ["DRAFT", "PENDING_APPROVAL", "PENDING_PAYMENT", "CONFIRMED", "PREPARING", "DISPATCHED", "ACTIVE", "RETURN_PENDING", "COMPLETED"] as const;
    for (let i = 0; i < path.length - 1; i++) expect(canTransition(RENTAL_ORDER_TRANSITIONS, path[i]!, path[i + 1]!)).toBe(true);
    expect(canTransition(RENTAL_ORDER_TRANSITIONS, "COMPLETED", "DRAFT")).toBe(false);
    expect(canTransition(RENTAL_ORDER_TRANSITIONS, "DISPATCHED", "CANCELLED")).toBe(false);
  });
  it("allows the documented event lifecycle", () => {
    expect(canTransition(EVENT_PROJECT_TRANSITIONS, "APPROVED", "PRE_PRODUCTION")).toBe(true);
    expect(canTransition(EVENT_PROJECT_TRANSITIONS, "EVENT_LIVE", "COMPLETED")).toBe(false);
  });
  it("humanizes", () => expect(humanize("RETURN_PENDING")).toBe("Return pending"));
});
