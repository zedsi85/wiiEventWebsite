/**
 * Pure helpers for the public website API (no I/O, unit-tested in tests/unit/public.test.ts).
 */
import { dec, roundMoney, toMoneyString } from "@wiievent/shared/money";

/* ───────────────────────── Catalog mapping ───────────────────────── */

export interface PricingRow {
  currency: string; daily_price: number | string; weekend_price: number | string | null; weekly_price: number | string | null;
  deposit_amount: number | string; valid_from: string; valid_to: string | null; is_active: boolean;
}

/** Today's date (YYYY-MM-DD) in Tunis. */
export function tunisToday(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Same rule as app.current_pricing(): active TND row valid today, most recent valid_from wins. */
export function pickCurrentPricing<T extends PricingRow>(rows: T[] | null | undefined, today: string, currency = "TND"): T | null {
  const valid = (rows ?? []).filter((r) => r.is_active && r.currency === currency && r.valid_from <= today && (r.valid_to == null || r.valid_to >= today));
  valid.sort((a, b) => (a.valid_from < b.valid_from ? 1 : a.valid_from > b.valid_from ? -1 : 0));
  return valid[0] ?? null;
}

const m = (v: number | string | null | undefined, currency = "TND") => (v == null ? null : toMoneyString(v, currency));

export function toPublicPricing(row: PricingRow | null) {
  if (!row) return null;
  return { currency: row.currency, daily: m(row.daily_price, row.currency)!, weekend: m(row.weekend_price, row.currency), weekly: m(row.weekly_price, row.currency), deposit: m(row.deposit_amount, row.currency)! };
}

export interface ImageRow { id: string; alt_text: string | null; is_primary: boolean; sort_order: number }

/**
 * Address of an equipment photo for the website. It never changes for a given image, so browsers and the
 * CDN can cache it and a cart saved in the browser keeps showing its photos. The bytes stay in a private
 * bucket and are served by `GET /api/v1/public/images/{id}`.
 */
export function publicImageUrl(appUrl: string, imageId: string): string {
  return `${appUrl.replace(/\/+$/, "")}/api/v1/public/images/${imageId}`;
}

/** Photos are immutable (a replacement is a new image with a new id): cached for a day by browsers and the CDN. */
export const PUBLIC_IMAGE_CACHE_CONTROL = "public, max-age=86400, s-maxage=86400";

/** Primary image first, then by sort order. */
export function orderImages<T extends ImageRow>(rows: T[] | null | undefined): T[] {
  return [...(rows ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order);
}

/** Make free text safe for a PostgREST `or=(…ilike…)` filter. */
export function sanitizeSearch(q: string | undefined): string | undefined {
  if (!q) return undefined;
  const s = q.replace(/[%*_,()"'\\:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return s || undefined;
}

/* ───────────────────────── Availability & quote ───────────────────────── */

export interface AvailabilityRow { equipment_id: string; requested: number; available: number; is_available: boolean }

/** Expose availability without leaking stock: the max quantity is only given when the request cannot be met. */
export function mapAvailability(requested: { equipmentId: string; quantity: number }[], rows: AvailabilityRow[]) {
  const byId = new Map(rows.map((r) => [r.equipment_id, r]));
  const items = requested.map((it) => {
    const r = byId.get(it.equipmentId);
    const free = Math.max(0, r?.available ?? 0);
    const ok = Boolean(r?.is_available) && free >= it.quantity;
    return ok ? { equipmentId: it.equipmentId, requested: it.quantity, available: true } : { equipmentId: it.equipmentId, requested: it.quantity, available: false, maxQuantity: free };
  });
  return { allAvailable: items.every((i) => i.available), items };
}

export interface PricedLine {
  equipmentId: string; name: string; quantity: number; days: number; minRentalDays: number;
  unitPeriodPrice: number | string; depositPerUnit: number | string;
}

/**
 * Preview totals with the same rounding as submit_rental_request():
 * line = round(unit × qty, 3) ; subtotal = Σ lines ; total = round(subtotal × (1 + rate/100), 3).
 */
export function buildQuote(lines: PricedLine[], vatRatePercent: number | string, currency = "TND") {
  let subtotal = dec(0);
  let deposit = dec(0);
  const out = lines.map((l) => {
    const lineTotal = roundMoney(dec(l.unitPeriodPrice).times(l.quantity), currency);
    const depositTotal = roundMoney(dec(l.depositPerUnit).times(l.quantity), currency);
    subtotal = subtotal.plus(lineTotal);
    deposit = deposit.plus(depositTotal);
    return {
      equipmentId: l.equipmentId, name: l.name, quantity: l.quantity, days: l.days, minRentalDays: l.minRentalDays, meetsMinimum: l.days >= l.minRentalDays,
      unitPeriodPrice: toMoneyString(l.unitPeriodPrice, currency), lineTotal: toMoneyString(lineTotal, currency),
      depositPerUnit: toMoneyString(l.depositPerUnit, currency), depositTotal: toMoneyString(depositTotal, currency),
    };
  });
  const total = roundMoney(subtotal.times(dec(1).plus(dec(vatRatePercent).div(100))), currency);
  return {
    currency,
    days: lines[0]?.days ?? 0,
    lines: out,
    subtotal: toMoneyString(subtotal, currency),
    vatRatePercent: dec(vatRatePercent).toString(),
    vatAmount: toMoneyString(total.minus(subtotal), currency),
    total: toMoneyString(total, currency),
    depositTotal: toMoneyString(deposit, currency),
  };
}

/** `[start,end)` literal for tstzrange RPC arguments. */
export const periodLiteral = (startsAt: string, endsAt: string) => `[${startsAt},${endsAt})`;
