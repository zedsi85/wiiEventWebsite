import { describe, expect, it } from "vitest";
import { crm, finance, procurement } from "./index";

describe("update schemas leave unsent fields unchanged", () => {
  it("a notes-only bill edit carries no VAT, status or other default", () => {
    expect(finance.updateBill.parse({ description: "Catering, final" })).toEqual({ description: "Catering, final" });
  });
  it("a tax-id-only customer edit carries nothing else", () => {
    expect(crm.updateCustomer.parse({ taxId: "1234567A" })).toEqual({ taxId: "1234567A" });
  });
  it("a quantity-only purchase-order line edit keeps its discount untouched", () => {
    const parsed = procurement.updatePurchaseOrderItem.parse({ quantity: 3 }) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual(["quantity"]);
  });
  it("sent fields are still validated", () => {
    expect(() => finance.updateBill.parse({ taxTotal: "-1" })).toThrow();
  });
});
