import { describe, expect, it } from "vitest";
import { computeDocumentTotals, computeLine, marginPercent, roundMoney, sumMoney, toMoneyString } from "./money";

describe("money", () => {
  it("rounds half-up to 3 decimals for TND", () => {
    expect(toMoneyString("1.2345")).toBe("1.235");
    expect(toMoneyString("1.2344")).toBe("1.234");
    expect(toMoneyString(0.1 + 0.2)).toBe("0.300");
  });

  it("uses 2 decimals for EUR", () => {
    expect(toMoneyString("1.005", "EUR")).toBe("1.01");
  });

  it("computes a line with percentage + fixed discount and 19% VAT", () => {
    const line = computeLine({ quantity: 20, unitPrice: "12.500", discountPercent: 10, discountAmount: "5", taxRatePercent: 19 });
    expect(line.gross).toBe("250.000");
    expect(line.discount).toBe("30.000");
    expect(line.net).toBe("220.000");
    expect(line.tax).toBe("41.800");
    expect(line.total).toBe("261.800");
  });

  it("never lets discount exceed gross", () => {
    const line = computeLine({ quantity: 1, unitPrice: "10", discountAmount: "50" });
    expect(line.net).toBe("0.000");
  });

  it("handles tax-inclusive prices", () => {
    const line = computeLine({ quantity: 1, unitPrice: "119", taxRatePercent: 19, taxInclusive: true });
    expect(line.net).toBe("100.000");
    expect(line.tax).toBe("19.000");
    expect(line.total).toBe("119.000");
  });

  it("sums document totals from rounded lines", () => {
    const a = computeLine({ quantity: 3, unitPrice: "33.333", taxRatePercent: 19 });
    const b = computeLine({ quantity: 1, unitPrice: "0.001", taxRatePercent: 19 });
    const t = computeDocumentTotals([a, b]);
    expect(t.net).toBe("100.000");
    expect(t.tax).toBe("19.000");
    expect(t.total).toBe("119.000");
  });

  it("computes margin and rejects invalid input", () => {
    expect(marginPercent("25000", "17500")).toBe("30.00");
    expect(marginPercent("0", "10")).toBe("0.00");
    expect(() => computeLine({ quantity: -1, unitPrice: 1 })).toThrow(RangeError);
    expect(sumMoney(["1.1", "2.2", 3.3]).toFixed(3)).toBe("6.600");
    expect(roundMoney("2.5005").toFixed(3)).toBe("2.501");
  });
});
