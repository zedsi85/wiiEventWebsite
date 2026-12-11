import "server-only";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { throwIfError } from "@/server/http/errors";

export type Db = TypedSupabaseClient;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date in Africa/Tunis (YYYY-MM-DD). */
export function todayTunis(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Default reporting range: current calendar year. */
export function resolveRange(from?: string | null, to?: string | null): { from: string; to: string } {
  const year = todayTunis().slice(0, 4);
  const f = from && ISO_DATE.test(from) ? from : `${year}-01-01`;
  const t = to && ISO_DATE.test(to) ? to : `${year}-12-31`;
  if (f > t) throw errors.validation("`from` must be on or before `to`");
  return { from: f, to: t };
}

/** Postgres numeric → number for writes (validated decimal strings). */
export const n = (v: string | number | null | undefined): number => (v === null || v === undefined || v === "" ? 0 : Number(v));
export const nOrNull = (v: string | number | null | undefined): number | null => (v === null || v === undefined || v === "" ? null : Number(v));

/** Escape a user string for PostgREST `or()` ilike filters. */
export function ilike(q: string): string {
  return q.replace(/[,()%*\\]/g, " ").trim();
}

/** Allowed upload MIME types for receipts / bill scans (bucket `documents`). */
export const UPLOAD_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export async function readUpload(req: Request): Promise<File> {
  let form: FormData;
  try { form = await req.formData(); } catch { throw errors.validation("Expected multipart/form-data with a `file` field"); }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw errors.validation("A file is required");
  if (!UPLOAD_TYPES.has(file.type)) throw errors.validation("Only PDF, PNG, JPEG or WebP files are accepted");
  if (file.size > MAX_UPLOAD_BYTES) throw errors.validation("File is larger than 15 MB");
  return file;
}

export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  return base.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || "file";
}

/**
 * `throwIfError` plus a mapping for SQLSTATE 22023 (invalid parameter raised by our SQL
 * functions, e.g. "Retained amount must be between 0 and the deposit amount") → 422.
 */
export function check<T>(result: { data: T; error: { code?: string; message?: string; details?: string; hint?: string } | null }): T {
  if (result.error && (result.error.code === "22023" || result.error.code === "22P02")) throw errors.validation(result.error.message ?? "Invalid value");
  return throwIfError(result);
}

/** Non-null result of an RPC returning a row. */
export function row<T>(value: T | null | undefined, entity = "Record"): T {
  if (value === null || value === undefined) throw errors.notFound(entity);
  return value;
}

/**
 * RPC to a function that is newer than the generated database types (20261211000027_finance_rules.sql).
 * Same call as `db.rpc`, without the compile-time function catalogue.
 */
export function rpcUntyped<T>(db: Db, fn: string, args?: Record<string, unknown>): PromiseLike<{ data: T; error: { code?: string; message?: string; details?: string; hint?: string } | null }> {
  return (db as unknown as { rpc: (f: string, a?: Record<string, unknown>) => PromiseLike<{ data: T; error: { code?: string; message?: string; details?: string; hint?: string } | null }> }).rpc(fn, args);
}
