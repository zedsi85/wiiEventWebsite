/**
 * Pure catalog/inventory helpers shared by the server module and client components.
 * No server-only imports here.
 */

const ACCENTS_FROM = "àáâãäåçèéêëìíîïñòóôõöùúûüýÿÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ";
const ACCENTS_TO = "aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY";

/** Mirrors SQL `public.unaccent_lite`. */
export function unaccentLite(input: string): string {
  let out = "";
  for (const ch of input) {
    const i = ACCENTS_FROM.indexOf(ch);
    out += i >= 0 ? ACCENTS_TO[i] : ch;
  }
  return out;
}

/** Mirrors SQL `app.slugify`: lowercase, accents folded, non-alphanumerics collapsed to "-". */
export function slugify(input: string, maxLength = 80): string {
  const s = unaccentLite(input).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return s.slice(0, maxLength).replace(/-+$/g, "");
}

/**
 * SKU suggestion from a name: up to three word stems, uppercase, plus an optional numeric suffix.
 * "Chaise Napoléon blanche" → "CHA-NAP-BLA".
 */
export function suggestSku(name: string, suffix?: number): string {
  const words = unaccentLite(name).toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  const meaningful = words.filter((w) => w.length > 2 || /\d/.test(w));
  const parts = (meaningful.length ? meaningful : words).slice(0, 3).map((w) => (/\d/.test(w) ? w.slice(0, 6) : w.slice(0, 3)));
  const base = parts.join("-") || "ITEM";
  return suffix && suffix > 1 ? `${base}-${suffix}` : base;
}

export interface ParsedRange { start: string | null; end: string | null; lowerInclusive: boolean; upperInclusive: boolean }

/**
 * Parse a PostgreSQL range literal as returned by PostgREST, e.g.
 * `["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")`. Bounds are returned as ISO strings
 * (null for infinite/empty bounds).
 */
export function parseTstzRange(value: string | null | undefined): ParsedRange | null {
  if (!value) return null;
  const v = value.trim();
  if (v === "empty") return null;
  const lowerInclusive = v.startsWith("[");
  const upperInclusive = v.endsWith("]");
  const inner = v.slice(1, -1);
  const comma = findTopLevelComma(inner);
  if (comma < 0) return null;
  const clean = (s: string) => {
    const t = s.trim().replace(/^"|"$/g, "");
    if (!t || t === "infinity" || t === "-infinity") return null;
    return toIso(t);
  };
  return { start: clean(inner.slice(0, comma)), end: clean(inner.slice(comma + 1)), lowerInclusive, upperInclusive };
}

function findTopLevelComma(s: string): number {
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '"') quoted = !quoted;
    else if (s[i] === "," && !quoted) return i;
  }
  return -1;
}

/** "2027-06-10 08:00:00+00" → "2027-06-10T08:00:00.000Z" (keeps unparsable input as-is). */
function toIso(pg: string): string {
  let s = pg.replace(" ", "T");
  if (/[+-]\d{2}$/.test(s)) s += ":00";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? pg : d.toISOString();
}

/** Half-open range literal for RPC arguments. */
export function toTstzRange(startIso: string, endIso: string): string {
  return `[${startIso},${endIso})`;
}

export interface PriceRowLike {
  id?: string;
  currency: string;
  daily_price: number | string;
  valid_from: string;
  valid_to: string | null;
  is_active: boolean;
}

/** Mirrors SQL `app.current_pricing`: active row valid on `on` with the latest valid_from. */
export function pickCurrentPrice<T extends PriceRowLike>(rows: readonly T[] | null | undefined, on: string, currency = "TND"): T | null {
  let best: T | null = null;
  for (const r of rows ?? []) {
    if (!r.is_active || r.currency !== currency) continue;
    if (r.valid_from > on) continue;
    if (r.valid_to && r.valid_to < on) continue;
    if (!best || r.valid_from > best.valid_from) best = r;
  }
  return best;
}

/** Today's date in Africa/Tunis as YYYY-MM-DD. */
export function tunisToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Add days to a YYYY-MM-DD string. */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** RFC 4180 CSV. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}

/** Signed delta a movement applies to [total, onHand] (mirrors app.apply_inventory_movement). */
export function movementEffect(type: string, quantity: number): { total: number; onHand: number } {
  switch (type) {
    case "RECEIPT": case "TRANSFER_IN": case "ADJUSTMENT": return { total: quantity, onHand: quantity };
    case "CHECKOUT": case "MAINTENANCE_OUT": return { total: 0, onHand: -quantity };
    case "RETURN": case "MAINTENANCE_IN": return { total: 0, onHand: quantity };
    case "TRANSFER_OUT": case "WRITE_OFF": return { total: -quantity, onHand: -quantity };
    default: return { total: 0, onHand: 0 };
  }
}
