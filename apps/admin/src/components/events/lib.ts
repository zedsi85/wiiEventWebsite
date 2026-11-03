/**
 * Client-safe helpers for the event production module (no server imports).
 * Unit-tested in tests/unit/events.test.ts.
 */
import { EVENT_PROJECT_TRANSITIONS, type EventProjectStatus } from "@wiievent/shared/enums";

/** Parse a PostgREST tstzrange string such as `["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")`. */
export function parseRange(value: string | null | undefined): { start: string | null; end: string | null } {
  if (!value || value === "empty") return { start: null, end: null };
  const inner = value.trim().replace(/^[[(]/, "").replace(/[\])]$/, "");
  const [a, b] = inner.split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
  const toIso = (s: string | undefined) => {
    if (!s || s === "infinity" || s === "-infinity") return null;
    const d = new Date(s.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  };
  return { start: toIso(a), end: toIso(b) };
}

/** `[start,end)` literal for RPC range arguments. */
export const toRange = (startIso: string, endIso: string) => `[${startIso},${endIso})`;

/**
 * Next statuses a user may pick from the project header. COMPLETED needs `events.projects.close`;
 * APPROVED is reached only by approving a proposal (never by a manual move).
 */
export function allowedProjectTransitions(status: EventProjectStatus, opts: { canClose: boolean }): EventProjectStatus[] {
  return (EVENT_PROJECT_TRANSITIONS[status] ?? []).filter((s) => s !== "APPROVED" && (s !== "COMPLETED" || opts.canClose));
}

export const needsReason = (s: string) => s === "CANCELLED" || s === "LOST";

/** Progress of a list of done/total flags as an integer percentage. */
export function progress(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((done / total) * 100);
}

/** Variance of an estimate vs actual (positive = over budget). Display-only. */
export function variance(estimated: number | string | null | undefined, actual: number | string | null | undefined): number {
  return Math.round((Number(actual ?? 0) - Number(estimated ?? 0)) * 1000) / 1000;
}

/** Monday-first grid of dates (YYYY-MM-DD) covering the month of `isoMonth` (YYYY-MM). Always whole weeks. */
export function monthGrid(isoMonth: string): string[] {
  const [y, m] = isoMonth.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(first); start.setUTCDate(1 - offset);
  const last = new Date(Date.UTC(y, m, 0));
  const endOffset = 6 - ((last.getUTCDay() + 6) % 7);
  const end = new Date(last); end.setUTCDate(last.getUTCDate() + endOffset);
  const days: string[] = [];
  for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  return days;
}

export function shiftMonth(isoMonth: string, delta: number): string {
  const [y, m] = isoMonth.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** Tunis calendar day (YYYY-MM-DD) of an instant. */
export function tunisDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export type DayPhase = "setup" | "event" | "dismantle" | null;

/** Which phase of a project covers a calendar day (event days win over setup/dismantling). */
export function phaseOnDay(day: string, p: { starts_at: string | null; ends_at: string | null; setup_starts_at: string | null; dismantle_ends_at: string | null }): DayPhase {
  if (!p.starts_at) return null;
  const evStart = tunisDay(p.starts_at);
  const evEnd = tunisDay(p.ends_at ?? p.starts_at);
  if (day >= evStart && day <= evEnd) return "event";
  if (p.setup_starts_at && day >= tunisDay(p.setup_starts_at) && day < evStart) return "setup";
  if (p.dismantle_ends_at && day > evEnd && day <= tunisDay(p.dismantle_ends_at)) return "dismantle";
  return null;
}

/** Group rows by a key, keeping the order of `keys` (missing keys get empty arrays). */
export function groupBy<T, K extends string>(rows: T[], keys: readonly K[], keyOf: (r: T) => K): Record<K, T[]> {
  const out = Object.fromEntries(keys.map((k) => [k, [] as T[]])) as Record<K, T[]>;
  for (const r of rows) { const k = keyOf(r); (out[k] ??= []).push(r); }
  return out;
}

/** Convert a datetime-local input value (interpreted in Africa/Tunis, UTC+1, no DST) to ISO. */
export function localInputToIso(v: string | null | undefined): string | undefined {
  if (!v) return undefined;
  const withSeconds = v.length === 16 ? `${v}:00` : v;
  return new Date(`${withSeconds}+01:00`).toISOString();
}

/** ISO → value for a datetime-local input in Africa/Tunis (UTC+1). */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 60 * 60 * 1000);
  return d.toISOString().slice(0, 16);
}
