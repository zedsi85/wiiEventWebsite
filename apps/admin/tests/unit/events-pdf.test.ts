import { describe, expect, it, vi } from "vitest";
import * as React from "react";
import { createElement } from "react";

// vitest compiles .tsx with the classic JSX runtime (Next uses the automatic one): expose React globally.
(globalThis as unknown as { React: typeof React }).React = React;

vi.mock("server-only", () => ({}));
vi.mock("@/server/pdf/generate", () => ({ registerGenerator: vi.fn(), companyIdentity: vi.fn() }));
vi.mock("@/server/pdf/storage", () => ({ renderAndStore: vi.fn() }));

describe("PROPOSAL PDF", () => {
  it("maps items to customer-facing lines (no cost or margin)", async () => {
    const { itemToLine } = await import("@/server/modules/events/documents");
    const line = itemToLine({ section_id: null, description: "Mur LED", quantity: 18, duration: 2, unit: "day", unit_price: 150, discount_percent: 10, discount: 540, net: 4860, is_optional: false, sort_order: 1 }, "TND");
    expect(line.description).toBe("Mur LED");
    expect(line.quantity).toBe("18 × 2 day");
    expect(line.discount).toBe("10 %");
    expect(Object.keys(line)).toEqual(["description", "quantity", "unitPrice", "discount", "total"]);
    expect(itemToLine({ section_id: null, description: "Fee", quantity: 1, duration: 1, unit: "flat", unit_price: 2000, discount_percent: 0, discount: 0, net: 2000, is_optional: false, sort_order: 1 }, "TND").quantity).toBe("1 flat");
  });

  it("renders a multi-section proposal to a PDF buffer", async () => {
    const { ProposalPdf } = await import("@/server/modules/events/documents");
    const { renderToBuffer } = await import("@react-pdf/renderer");
    const row = { description: "Sonorisation", quantity: "8 × 2 day", unitPrice: "180,000", discount: "", total: "2 880,000" };
    const buf = await renderToBuffer(createElement(ProposalPdf, {
      d: {
        company: { name: "Wii Event", legalName: "Wii Event SARL", address: "Tunis" }, number: "PRO-2027-0001", version: 2, status: "ISSUED", title: "Soirée annuelle", currency: "TND",
        issuedAt: "2027-08-01T10:00:00Z", validUntil: "2027-08-31", summary: "Une soirée mémorable.", paymentTerms: "30 % à la commande", terms: "Conditions générales…",
        customer: { name: "Banque Atlas", email: "events@banqueatlas.tn", phone: null },
        event: { title: "Soirée annuelle", startsAt: "2027-09-20T18:00:00Z", endsAt: "2027-09-20T23:00:00Z", venue: "Palais des Congrès", city: "Tunis", attendees: 300 },
        sections: [{ title: "Technique", description: null, rows: [row, row] }, { title: "Prestations", description: "Traiteur", rows: [row] }],
        options: [{ ...row, description: "DJ (option)" }],
        totals: { subtotal: 25000, discount: 0, net: 25000, tax: 4750, total: 29750 },
      },
    }) as never);
    expect(buf.byteLength).toBeGreaterThan(2000);
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
  }, 30_000);
});
