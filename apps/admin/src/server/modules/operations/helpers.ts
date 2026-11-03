/**
 * Pure helpers shared by the operations services, pages and client components.
 * No server-only imports: safe to use from "use client" files and unit tests.
 */
import { formatTunis, tunisDayEndUtc, tunisDayStartUtc } from "@wiievent/shared/dates";

export type StaffType = "EMPLOYEE" | "FREELANCER";
export type StaffSlug = "employee" | "freelancer";

export const staffTypeFromSlug = (slug: StaffSlug): StaffType => (slug === "employee" ? "EMPLOYEE" : "FREELANCER");
export const staffSlug = (type: StaffType | string): StaffSlug => (type === "EMPLOYEE" ? "employee" : "freelancer");
export const staffHref = (type: StaffType | string, id: string) => `/operations/staff/${staffSlug(type)}/${id}`;

export interface Range { start: string; end: string }

function normalizePgTimestamp(raw: string): string {
  let s = raw.trim().replace(/^"|"$/g, "");
  if (!s) return s;
  s = s.replace(" ", "T");
  if (/[+-]\d{2}$/.test(s)) s += ":00";
  return s;
}

/**
 * Parse a Postgres tstzrange literal as returned by PostgREST, e.g.
 * `["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")`, into ISO strings.
 * Returns null for empty/unbounded/invalid ranges.
 */
export function parseRange(value: unknown): Range | null {
  if (typeof value !== "string") return null;
  const body = value.trim().replace(/^[[(]/, "").replace(/[\])]$/, "");
  const comma = body.indexOf(",", body.startsWith('"') ? body.indexOf('"', 1) : 0);
  if (comma < 0) return null;
  const startRaw = normalizePgTimestamp(body.slice(0, comma));
  const endRaw = normalizePgTimestamp(body.slice(comma + 1));
  if (!startRaw || !endRaw) return null;
  const s = new Date(startRaw);
  const e = new Date(endRaw);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  return { start: s.toISOString(), end: e.toISOString() };
}

/** Half-open range literal for RPC arguments. */
export const toRange = (startIso: string, endIso: string) => `[${startIso},${endIso})`;

/** True when [aStart,aEnd) and [bStart,bEnd) overlap. */
export function rangesOverlap(a: Range, b: Range): boolean {
  return new Date(a.start) < new Date(b.end) && new Date(b.start) < new Date(a.end);
}

/* ───────── Calendar weeks (Africa/Tunis calendar days) ───────── */

function utcDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}
const isoOf = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(isoDate: string, n: number): string {
  const d = utcDate(isoDate);
  d.setUTCDate(d.getUTCDate() + n);
  return isoOf(d);
}

/** Monday of the week containing `isoDate`. */
export function startOfWeek(isoDate: string): string {
  const d = utcDate(isoDate);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(isoDate, -dow);
}

export function weekDays(anchorIsoDate: string): string[] {
  const start = startOfWeek(anchorIsoDate);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** Today's calendar date in Tunis (yyyy-MM-dd). */
export const todayTunis = (now: Date = new Date()) => formatTunis(now, "yyyy-MM-dd");

/** Does the range touch the Tunis calendar day `isoDate`? */
export function rangeTouchesDay(r: Range, isoDate: string): boolean {
  return rangesOverlap(r, { start: tunisDayStartUtc(isoDate), end: tunisDayEndUtc(isoDate) });
}

/** UTC bounds for the Tunis calendar days [from, to] inclusive. */
export function dayBounds(from: string, to: string): Range {
  return { start: tunisDayStartUtc(from), end: tunisDayEndUtc(to) };
}

/** Value for `<input type="datetime-local">` in Tunis time. */
export const toLocalInput = (iso: string | null | undefined) => (iso ? formatTunis(iso, "yyyy-MM-dd'T'HH:mm") : "");

/**
 * Convert a `datetime-local` value (wall clock in Africa/Tunis, UTC+1 without DST) to an ISO instant.
 */
export function fromLocalInput(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return undefined;
  const [, y, mo, d, h, mi] = m.map(Number) as unknown as [number, number, number, number, number, number];
  // Tunisia has observed UTC+01:00 all year since 2009.
  return new Date(Date.UTC(y, mo - 1, d, h - 1, mi)).toISOString();
}

/* ───────── Addresses ───────── */

export interface PostalAddress { line1?: string; line2?: string; city?: string; postalCode?: string; country?: string; notes?: string; label?: string; address?: string }

export function formatAddress(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value !== "object") return "";
  const a = value as PostalAddress;
  const cityLine = [a.postalCode, a.city].filter(Boolean).join(" ");
  return [a.label, a.line1 ?? a.address, a.line2, cityLine, a.country && a.country !== "TN" ? a.country : undefined].filter((p) => p && String(p).trim()).join(", ");
}

/** Build an address object from free form inputs; undefined when nothing was entered. */
export function addressFrom(input: { line1?: string; line2?: string; city?: string; postalCode?: string; notes?: string }): PostalAddress | undefined {
  const out: PostalAddress = {};
  for (const [k, v] of Object.entries(input)) if (typeof v === "string" && v.trim()) (out as Record<string, string>)[k] = v.trim();
  if (!Object.keys(out).length) return undefined;
  return { country: "TN", ...out };
}

/* ───────── Expiry warnings (vehicles, licences) ───────── */

export type ExpiryState = "expired" | "soon" | "ok" | "unknown";

export function expiryState(isoDate: string | null | undefined, today: string = todayTunis(), warnDays = 30): ExpiryState {
  if (!isoDate) return "unknown";
  if (isoDate < today) return "expired";
  if (isoDate <= addDays(today, warnDays)) return "soon";
  return "ok";
}

/* ───────── Purchase orders ───────── */

export type PoStatus = "DRAFT" | "SENT" | "CONFIRMED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED";

export interface PoActions { edit: boolean; send: boolean; confirm: boolean; receive: boolean; cancel: boolean }

/** Which actions the purchase-order screen offers for a status (mirrors app.check_po_transition). */
export function poActions(status: PoStatus | string, lineCount: number): PoActions {
  return {
    edit: status === "DRAFT",
    send: status === "DRAFT" && lineCount > 0,
    confirm: status === "SENT",
    receive: status === "CONFIRMED" || status === "PARTIALLY_RECEIVED",
    cancel: status === "DRAFT" || status === "SENT" || status === "CONFIRMED",
  };
}

/** Outstanding quantity per line (never negative). */
export function outstanding(quantity: number | string, received: number | string): number {
  return Math.max(0, Number(quantity) - Number(received));
}

/* ───────── Errors ───────── */

/**
 * Prefer the database's own message for WE005 conflicts: the generic AppError text
 * ("Staff member already assigned…") is wrong for vehicle/driver double-booking.
 */
export function conflictMessage(code: string | undefined, message: string, details: unknown): string {
  if (code === "STAFF_DOUBLE_BOOKED" || code === "ASSET_UNAVAILABLE") {
    const d = details as { message?: string } | null | undefined;
    if (d && typeof d.message === "string" && d.message) return d.message;
  }
  return message;
}

export const fullName = (p: { first_name?: string | null; last_name?: string | null } | null | undefined) => (p ? `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() : "");
