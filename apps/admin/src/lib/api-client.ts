"use client";

import { AppError, type ErrorCode } from "@wiievent/shared/errors";

interface ErrorBody { error?: { code?: string; message?: string; details?: unknown } }

async function request<T>(method: string, url: string, body?: unknown, init?: { idempotencyKey?: string }): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (init?.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: "same-origin" });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!res.ok) {
    const err = (json as ErrorBody | null)?.error;
    throw new AppError((err?.code as ErrorCode) ?? "INTERNAL_ERROR", err?.message ?? `Request failed (${res.status})`, err?.details);
  }
  return json as T;
}

export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, body?: unknown, init?: { idempotencyKey?: string }) => request<T>("POST", url, body ?? {}, init),
  patch: <T>(url: string, body?: unknown) => request<T>("PATCH", url, body ?? {}),
  put: <T>(url: string, body?: unknown) => request<T>("PUT", url, body ?? {}),
  delete: <T>(url: string) => request<T>("DELETE", url, {}),
};

export function errorMessage(e: unknown): string {
  if (e instanceof AppError) {
    if (e.code === "VALIDATION_ERROR" && Array.isArray(e.details)) {
      const first = (e.details as { path?: string; message?: string }[])[0];
      if (first) return `${first.path ? first.path + ": " : ""}${first.message}`;
    }
    return e.message;
  }
  return e instanceof Error ? e.message : "Something went wrong";
}
