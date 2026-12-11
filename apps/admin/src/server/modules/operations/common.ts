import "server-only";
import type { TypedSupabaseClient } from "@wiievent/database";
import { AppError, errors, fromPostgresError } from "@wiievent/shared/errors";

export type Db = TypedSupabaseClient;

interface PgError { code?: string; message?: string; details?: string; hint?: string }

/** Strip characters that would break a PostgREST `or=(…)` filter. */
export function searchTerm(q: string | undefined): string | undefined {
  const s = q?.replace(/[,()*%\\]/g, " ").replace(/\s+/g, " ").trim();
  return s ? s : undefined;
}

/** Decimal string (validated) → number for numeric columns; keeps null/undefined semantics. */
export function num(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  return Number(v);
}

/**
 * Map a PostgREST error to an AppError. Exclusion violations (23P01) and WE005 are
 * reported with the message that matches the resource (staff vs vehicle/driver).
 */
export function opsError(e: PgError, overlapMessage?: string): AppError {
  if ((e.code === "23P01" || e.code === "WE005") && overlapMessage) {
    return new AppError("STAFF_DOUBLE_BOOKED", e.code === "WE005" && e.message ? e.message : overlapMessage, { message: e.code === "WE005" && e.message ? e.message : overlapMessage });
  }
  const mapped = fromPostgresError(e);
  if (mapped) return mapped;
  // invalid_parameter_value raised by the workflow functions (over-receipt, missing supplier…): the user can fix it.
  if (e.code === "22023") return errors.validation(e.message ?? "Invalid value", { message: e.message });
  if (e.code === "PGRST116") return errors.notFound();
  return errors.internal(e.message ?? "Database error", { code: e.code, details: e.details, hint: e.hint });
}

/**
 * Like throwIfError, with the operations-specific overlap mapping. The data of a
 * successful `.single()` / list query is never null; `.maybeSingle()` callers still
 * check for a missing row at runtime.
 */
export function must<T>(result: { data: T; error: PgError | null }, overlapMessage?: string): NonNullable<T> {
  if (result.error) throw opsError(result.error, overlapMessage);
  return result.data as NonNullable<T>;
}

export const STAFF_OVERLAP = "Staff member already has an overlapping assignment";
export const VEHICLE_OVERLAP = "Vehicle or driver is already scheduled for an overlapping window";

export interface StaffRef { id: string; staff_type: "EMPLOYEE" | "FREELANCER"; display_name: string; number: string; title: string | null; phone: string | null; email: string | null }

/** Resolve polymorphic staff ids (employees + freelancers) through the staff_directory view. */
export async function staffLookup(db: Db, ids: (string | null | undefined)[]): Promise<Map<string, StaffRef>> {
  const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  const map = new Map<string, StaffRef>();
  if (!unique.length) return map;
  const { data, error } = await db.from("staff_directory").select("id,staff_type,display_name,number,title,phone,email").in("id", unique);
  if (error) throw opsError(error);
  for (const r of data ?? []) {
    if (!r.id) continue;
    map.set(r.id, { id: r.id, staff_type: (r.staff_type ?? "EMPLOYEE") as StaffRef["staff_type"], display_name: r.display_name ?? "—", number: r.number ?? "", title: r.title, phone: r.phone, email: r.email });
  }
  return map;
}
