import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError, errors, fromPostgresError, isAppError } from "@wiievent/shared/errors";

export interface ApiErrorBody {
  error: { code: string; message: string; details: unknown; requestId?: string };
}

/** Translate anything thrown in a handler into a consistent JSON error response. */
export function toErrorResponse(e: unknown, requestId?: string): NextResponse<ApiErrorBody> {
  const err = normalizeError(e);
  const body: ApiErrorBody = { error: { code: err.code, message: err.message, details: err.details ?? null, requestId } };
  const headers: Record<string, string> = {};
  if (err.code === "RATE_LIMITED" && typeof (err.details as { retryAfterSeconds?: number })?.retryAfterSeconds === "number") {
    headers["Retry-After"] = String((err.details as { retryAfterSeconds: number }).retryAfterSeconds);
  }
  if (err.status >= 500) console.error(`[api] ${requestId ?? "-"} ${err.code}:`, e);
  return NextResponse.json(body, { status: err.status, headers });
}

export function normalizeError(e: unknown): AppError {
  if (isAppError(e)) return e;
  if (e instanceof ZodError) {
    return errors.validation("Validation failed", e.issues.map((i) => ({ path: i.path.join("."), message: i.message, code: i.code })));
  }
  if (typeof e === "object" && e !== null && "code" in e) {
    const pg = fromPostgresError(e as { code?: string; message?: string; details?: string; hint?: string });
    if (pg) return pg;
    const anyE = e as { code?: string; message?: string };
    if (anyE.code === "PGRST116") return errors.notFound();
    if (anyE.code === "PGRST301" || anyE.code === "401") return errors.unauthenticated();
  }
  if (e instanceof Error) {
    if (/JWT|not authenticated|Auth session missing/i.test(e.message)) return errors.unauthenticated();
    return errors.internal(process.env.NODE_ENV === "production" ? "Internal error" : e.message);
  }
  return errors.internal();
}

/** Throw a Supabase PostgREST error as an AppError (keeps call sites terse). */
export function throwIfError<T>(result: { data: T; error: { code?: string; message?: string; details?: string; hint?: string } | null }): T {
  if (result.error) {
    const mapped = fromPostgresError(result.error);
    if (mapped) throw mapped;
    if (result.error.code === "PGRST116") throw errors.notFound();
    throw errors.internal(result.error.message ?? "Database error", { code: result.error.code, details: result.error.details, hint: result.error.hint });
  }
  return result.data;
}
