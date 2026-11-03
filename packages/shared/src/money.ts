/**
 * Exact money arithmetic for WiiEvent.
 *
 * - TND has 3 decimal places (millimes). Other currencies default to 2.
 * - All arithmetic goes through decimal.js; nothing is ever a JS float.
 * - Over the wire and in the database amounts are decimal strings ("1250.500").
 */
import Decimal from "decimal.js";

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export type MoneyInput = Decimal.Value;
export type CurrencyCode = "TND" | "EUR" | "USD" | (string & {});

export const DEFAULT_CURRENCY: CurrencyCode = "TND";

const CURRENCY_SCALE: Record<string, number> = { TND: 3, EUR: 2, USD: 2, GBP: 2, MAD: 2, DZD: 2, LYD: 3 };

export function currencyScale(currency: CurrencyCode = DEFAULT_CURRENCY): number {
  return CURRENCY_SCALE[currency] ?? 2;
}

export function dec(value: MoneyInput | null | undefined): Decimal {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  return value instanceof Decimal ? value : new Decimal(value);
}

export function isValidDecimalString(value: unknown): value is string {
  return typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim());
}

/** Round half-up to the currency's scale. */
export function roundMoney(value: MoneyInput, currency: CurrencyCode = DEFAULT_CURRENCY): Decimal {
  return dec(value).toDecimalPlaces(currencyScale(currency), Decimal.ROUND_HALF_UP);
}

/** Canonical string representation with fixed scale, e.g. "1250.500". */
export function toMoneyString(value: MoneyInput, currency: CurrencyCode = DEFAULT_CURRENCY): string {
  return roundMoney(value, currency).toFixed(currencyScale(currency));
}

export function sumMoney(values: Iterable<MoneyInput>, currency: CurrencyCode = DEFAULT_CURRENCY): Decimal {
  let total = new Decimal(0);
  for (const v of values) total = total.plus(dec(v));
  return roundMoney(total, currency);
}

export interface LineInput {
  quantity: MoneyInput;
  unitPrice: MoneyInput;
  /** Percentage, 0–100. Applied before the fixed discount. */
  discountPercent?: MoneyInput;
  /** Fixed amount subtracted from the line after the percentage discount. */
  discountAmount?: MoneyInput;
  /** Tax rate as a percentage, e.g. 19 for 19 %. */
  taxRatePercent?: MoneyInput;
  /** Whether unitPrice already includes tax. */
  taxInclusive?: boolean;
}

export interface LineTotals {
  gross: string;
  discount: string;
  net: string;
  tax: string;
  total: string;
}

/**
 * Compute a line item. Every intermediate value is rounded to the currency scale
 * so that what is stored equals what is shown and totals are reproducible.
 */
export function computeLine(input: LineInput, currency: CurrencyCode = DEFAULT_CURRENCY): LineTotals {
  const qty = dec(input.quantity);
  const unit = dec(input.unitPrice);
  const pct = dec(input.discountPercent ?? 0);
  const fixed = dec(input.discountAmount ?? 0);
  const rate = dec(input.taxRatePercent ?? 0).div(100);

  if (qty.isNegative()) throw new RangeError("quantity cannot be negative");
  if (pct.isNegative() || pct.greaterThan(100)) throw new RangeError("discountPercent must be within 0–100");
  if (fixed.isNegative()) throw new RangeError("discountAmount cannot be negative");
  if (rate.isNegative()) throw new RangeError("taxRatePercent cannot be negative");

  let gross = roundMoney(qty.times(unit), currency);
  if (input.taxInclusive && !rate.isZero()) {
    // Convert to net-of-tax base first.
    gross = roundMoney(gross.div(rate.plus(1)), currency);
  }
  const pctDiscount = roundMoney(gross.times(pct).div(100), currency);
  let discount = roundMoney(pctDiscount.plus(fixed), currency);
  if (discount.greaterThan(gross)) discount = gross;
  const net = roundMoney(gross.minus(discount), currency);
  const tax = roundMoney(net.times(rate), currency);
  const total = roundMoney(net.plus(tax), currency);

  return {
    gross: toMoneyString(gross, currency),
    discount: toMoneyString(discount, currency),
    net: toMoneyString(net, currency),
    tax: toMoneyString(tax, currency),
    total: toMoneyString(total, currency),
  };
}

export interface DocumentTotals {
  subtotal: string;
  discount: string;
  net: string;
  tax: string;
  total: string;
}

export function computeDocumentTotals(lines: LineTotals[], currency: CurrencyCode = DEFAULT_CURRENCY): DocumentTotals {
  return {
    subtotal: toMoneyString(sumMoney(lines.map((l) => l.gross), currency), currency),
    discount: toMoneyString(sumMoney(lines.map((l) => l.discount), currency), currency),
    net: toMoneyString(sumMoney(lines.map((l) => l.net), currency), currency),
    tax: toMoneyString(sumMoney(lines.map((l) => l.tax), currency), currency),
    total: toMoneyString(sumMoney(lines.map((l) => l.total), currency), currency),
  };
}

/** Margin in percent of selling price: (price − cost) / price × 100. Returns "0" when price is 0. */
export function marginPercent(sellingPrice: MoneyInput, cost: MoneyInput): string {
  const price = dec(sellingPrice);
  if (price.isZero()) return "0.00";
  return price.minus(dec(cost)).div(price).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function formatMoney(value: MoneyInput, currency: CurrencyCode = DEFAULT_CURRENCY, locale = "fr-TN"): string {
  const scale = currencyScale(currency);
  const n = roundMoney(value, currency);
  // Intl handles grouping/locale; we pass a Number only for display (never for arithmetic).
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: scale,
    maximumFractionDigits: scale,
  }).format(Number(n.toFixed(scale)));
  return `${formatted} ${currency}`;
}

export { Decimal };
