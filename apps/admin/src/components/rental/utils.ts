/**
 * Pure, client-safe helpers for the rental domain (no server-only imports).
 * Used by the rental service, pages and unit tests.
 */

export const ORDER_FLOW = ["DRAFT", "PENDING_PAYMENT", "CONFIRMED", "PREPARING", "DISPATCHED", "ACTIVE", "RETURN_PENDING", "COMPLETED"] as const;

/** Parse a Postgres tstzrange literal such as `["2027-06-10 08:00:00+00","2027-06-12 18:00:00+00")`. */
export function parseRange(value: string | null | undefined): { start: string | null; end: string | null } | null {
  if (!value || value === "empty") return null;
  const inner = value.trim().replace(/^[[(]/, "").replace(/[\])]$/, "");
  const idx = inner.indexOf(",");
  if (idx < 0) return null;
  const clean = (s: string) => {
    const t = s.trim().replace(/^"|"$/g, "");
    if (!t) return null;
    const d = new Date(t.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
    return Number.isNaN(d.getTime()) ? t : d.toISOString();
  };
  return { start: clean(inner.slice(0, idx)), end: clean(inner.slice(idx + 1)) };
}

/** Half-open range literal for RPC arguments. */
export function toRange(startIso: string, endIso: string): string {
  return `[${startIso},${endIso})`;
}

/** Strip characters that would break a PostgREST `or=(...)` filter. */
export function searchTerm(q: string | undefined | null): string | null {
  if (!q) return null;
  const t = q.replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ").trim();
  return t ? t : null;
}

export function isOverdue(order: { status: string; return_due_at?: string | null; ends_at: string }, now: Date = new Date()): boolean {
  if (!["DISPATCHED", "ACTIVE"].includes(order.status)) return false;
  const due = new Date(order.return_due_at ?? order.ends_at);
  return due.getTime() < now.getTime();
}

/** Index of the status in the happy-path stepper (-1 for CANCELLED / off-path states). */
export function orderStepIndex(status: string): number {
  if (status === "PENDING_APPROVAL") return 1;
  return (ORDER_FLOW as readonly string[]).indexOf(status);
}

export type OrderAction =
  | "confirm" | "prepare" | "checkout" | "dispatch" | "activate" | "openReturn" | "inspect" | "finalizeReturn" | "complete" | "cancel";

/** Workflow actions available for an order status (permissions are checked separately). */
export function orderActions(status: string): OrderAction[] {
  switch (status) {
    case "DRAFT": case "PENDING_APPROVAL": case "PENDING_PAYMENT": return ["confirm", "cancel"];
    case "CONFIRMED": return ["prepare", "cancel"];
    case "PREPARING": return ["checkout", "dispatch", "cancel"];
    case "DISPATCHED": return ["activate", "openReturn"];
    case "ACTIVE": return ["openReturn"];
    case "RETURN_PENDING": return ["openReturn", "inspect", "finalizeReturn", "complete"];
    default: return [];
  }
}

export interface InsufficientLine { equipmentId: string; name?: string; requested: number; available: number }

/** Extract the per-line shortage details attached to an INSUFFICIENT_STOCK error. */
export function insufficientLines(details: unknown): InsufficientLine[] {
  if (!details || typeof details !== "object") return [];
  const d = details as { lines?: unknown; hint?: unknown };
  if (Array.isArray(d.lines)) return d.lines as InsufficientLine[];
  if (typeof d.hint === "string") {
    try {
      const h = JSON.parse(d.hint) as { equipmentId?: string; requested?: number; available?: number };
      if (h.equipmentId) return [{ equipmentId: h.equipmentId, requested: Number(h.requested ?? 0), available: Number(h.available ?? 0) }];
    } catch { /* not JSON */ }
  }
  return [];
}

/* ───────────── Calendar ───────────── */

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
}
/** Monday-based weekday (0 = Monday). */
export function weekday(iso: string): number {
  return (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
}
export function startOfWeek(iso: string): string {
  return addDays(iso, -weekday(iso));
}
export function startOfMonth(iso: string): string {
  return `${iso.slice(0, 7)}-01`;
}

/** 6×7 grid of ISO days covering the month of `iso` (Monday first). */
export function monthGrid(iso: string): string[][] {
  const first = startOfWeek(startOfMonth(iso));
  const weeks: string[][] = [];
  for (let w = 0; w < 6; w++) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(first, w * 7 + i)));
  return weeks;
}
export function weekDays(iso: string): string[] {
  const first = startOfWeek(iso);
  return Array.from({ length: 7 }, (_, i) => addDays(first, i));
}

/** Calendar day in Africa/Tunis for an instant (Tunisia is UTC+1 without DST). */
export function tunisDay(instant: string): string {
  const d = new Date(new Date(instant).getTime() + 60 * 60 * 1000);
  return isoDay(d);
}

/** True when the period [start, end) touches the Tunis calendar day `iso`. */
export function coversDay(startsAt: string, endsAt: string, iso: string): boolean {
  const s = tunisDay(startsAt);
  // An end exactly at midnight does not occupy that day.
  const endInstant = new Date(new Date(endsAt).getTime() - 1).toISOString();
  const e = tunisDay(endInstant);
  return s <= iso && iso <= e;
}

export const STATUS_COLOURS: Record<string, string> = {
  DRAFT: "bg-neutral-150 text-neutral-700 border-neutral-300",
  PENDING_APPROVAL: "bg-voltage-050 text-voltage-700 border-voltage-200",
  PENDING_PAYMENT: "bg-warning-050 text-[#9A6412] border-warning-500/40",
  CONFIRMED: "bg-success-050 text-[#1E8A5B] border-success-500/40",
  PREPARING: "bg-voltage-050 text-voltage-700 border-voltage-200",
  DISPATCHED: "bg-pulse-050 text-pulse-600 border-pulse-400/40",
  ACTIVE: "bg-pulse-050 text-pulse-600 border-pulse-400/40",
  RETURN_PENDING: "bg-warning-050 text-[#9A6412] border-warning-500/40",
  COMPLETED: "bg-neutral-100 text-neutral-500 border-line",
  CANCELLED: "bg-danger-050 text-danger-500 border-danger-500/30",
};

/* ───────────── Form helpers (Tunis is UTC+1 all year, no DST) ───────────── */

/** `datetime-local` value (Tunis wall clock) → ISO string with offset. */
export function localInputToIso(value: string): string {
  return new Date(`${value.length === 16 ? value + ":00" : value}+01:00`).toISOString();
}
/** ISO instant → `datetime-local` value in Tunis wall clock. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 60 * 60 * 1000);
  return d.toISOString().slice(0, 16);
}

interface AddressJson { line1?: string; line2?: string; city?: string; postalCode?: string; country?: string; notes?: string }
/** One-line rendering of a jsonb delivery/billing address. */
export function formatAddress(a: unknown): string | null {
  if (!a || typeof a !== "object") return null;
  const x = a as AddressJson;
  const parts = [x.line1, x.line2, [x.postalCode, x.city].filter(Boolean).join(" "), x.country].filter((p) => p && String(p).trim());
  return parts.length ? parts.join(", ") : null;
}
