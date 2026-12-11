/**
 * Harness for the lifecycle simulations: several signed-in users (one per role), each with an HTTP client
 * that calls the same `/api/v1/*` routes the admin UI calls, with that user's session cookies.
 *
 * Local users (password = E2E_ADMIN_PASSWORD) are created with:
 *   node scripts/create-admin.mjs --email <role>@wiievent.local --password 'Admin12345!' --name "Sim <role>" --role <role>
 */
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_URL, login, sqlQuery } from "../helpers";

export type Role =
  | "super_admin" | "general_manager" | "sales_manager" | "rental_manager" | "event_manager" | "project_manager"
  | "warehouse_manager" | "logistics_manager" | "technical_manager" | "technician" | "finance_manager" | "accountant";

export const emailFor = (role: Role) => (role === "super_admin" ? ADMIN_EMAIL : `${role}@wiievent.local`);

export interface ApiError { status: number; code?: string; message?: string; details?: unknown; raw: string }

export class ApiFailure extends Error {
  constructor(public method: string, public path: string, public error: ApiError, public requestBody?: unknown) {
    super(`${method} ${path} → ${error.status} ${error.code ?? ""} ${error.message ?? error.raw.slice(0, 300)}${requestBody !== undefined ? `\n  request: ${JSON.stringify(requestBody).slice(0, 600)}` : ""}${error.details ? `\n  details: ${JSON.stringify(error.details).slice(0, 600)}` : ""}`);
  }
}

export interface Actor {
  role: Role;
  context: BrowserContext;
  page: Page;
  /** Calls that must succeed (2xx). Returns the parsed JSON body: `{ data }`, or `{ data, total, page, … }` for lists. */
  get<T = any>(path: string): Promise<T>;
  post<T = any>(path: string, body?: unknown, opts?: { idempotencyKey?: string }): Promise<T>;
  patch<T = any>(path: string, body?: unknown): Promise<T>;
  put<T = any>(path: string, body?: unknown): Promise<T>;
  del<T = any>(path: string): Promise<T>;
  /** Call that must fail with this HTTP status (403 for a permission check, 409/422 for a business rule). Returns the error. */
  expectError(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", path: string, status: number | number[], body?: unknown): Promise<ApiError>;
  /** Any call, no assertion. */
  raw(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; json: any; text: string }>;
  /** Opens an admin page and fails if it shows the error screen, a 404, or redirects to /login. */
  open(path: string): Promise<void>;
  /** Multipart upload (file field `file`). */
  upload<T = any>(path: string, file: { name: string; mimeType: string; buffer: Buffer }, fields?: Record<string, string>): Promise<T>;
}

async function send(context: BrowserContext, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await context.request.fetch(`${ADMIN_URL}${path}`, {
    method, headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
    data: body !== undefined ? JSON.stringify(body) : undefined, failOnStatusCode: false, timeout: 180_000,
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  return { status: res.status(), json, text };
}

const toError = (r: { status: number; json: any; text: string }): ApiError => ({ status: r.status, code: r.json?.error?.code, message: r.json?.error?.message, details: r.json?.error?.details, raw: r.text });

export async function signInAs(browser: Browser, role: Role): Promise<Actor> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, emailFor(role), ADMIN_PASSWORD);
  const ok = async (method: string, path: string, body?: unknown, headers?: Record<string, string>) => {
    const r = await send(context, method, path, body, headers);
    if (r.status < 200 || r.status >= 300) throw new ApiFailure(method, path, toError(r), body);
    return r.json;
  };
  return {
    role, context, page,
    get: (path) => ok("GET", path),
    post: (path, body, opts) => ok("POST", path, body ?? {}, opts?.idempotencyKey ? { "Idempotency-Key": opts.idempotencyKey } : undefined),
    patch: (path, body) => ok("PATCH", path, body ?? {}),
    put: (path, body) => ok("PUT", path, body ?? {}),
    del: (path) => ok("DELETE", path, {}),
    raw: (method, path, body, headers) => send(context, method, path, body, headers),
    async expectError(method, path, status, body) {
      const r = await send(context, method, path, body ?? (method === "GET" ? undefined : {}));
      const allowed = Array.isArray(status) ? status : [status];
      if (!allowed.includes(r.status)) throw new Error(`${role}: ${method} ${path} expected ${allowed.join("/")} but got ${r.status}: ${r.text.slice(0, 400)}`);
      return toError(r);
    },
    async open(path) {
      const res = await page.goto(`${ADMIN_URL}${path}`, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle").catch(() => {});
      const url = new URL(page.url());
      if (url.pathname.startsWith("/login")) throw new Error(`${role}: ${path} redirected to /login`);
      if (res && res.status() >= 400) throw new Error(`${role}: ${path} answered HTTP ${res.status()}`);
      const text = await page.locator("body").innerText();
      if (/Something went wrong|Application error|This page could not be found|Internal Server Error/i.test(text)) throw new Error(`${role}: ${path} shows an error screen: ${text.slice(0, 300)}`);
    },
    async upload(path, file, fields = {}) {
      const res = await context.request.post(`${ADMIN_URL}${path}`, { multipart: { ...fields, file }, failOnStatusCode: false });
      const text = await res.text();
      let json: any = null;
      try { json = JSON.parse(text); } catch { json = null; }
      if (!res.ok()) throw new ApiFailure("POST", path, toError({ status: res.status(), json, text }));
      return json;
    },
  };
}

/** Public website API (no session), as wiievent.com calls it. */
export async function publicPost(actor: Actor, path: string, body: unknown, idempotencyKey?: string) {
  const res = await actor.context.request.fetch(`${ADMIN_URL}${path}`, {
    method: "POST", data: JSON.stringify(body), failOnStatusCode: false,
    headers: { "Content-Type": "application/json", Origin: "http://localhost:8000", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { json = null; }
  if (!res.ok()) throw new ApiFailure("POST", path, toError({ status: res.status(), json, text }), body);
  return json;
}

/** Downloads a (signed) document URL and checks it is a real PDF. Returns its size in bytes. */
export async function expectPdf(actor: Actor, url: string): Promise<number> {
  const res = await actor.context.request.get(url, { failOnStatusCode: false });
  expect(res.status(), `PDF download ${url.slice(0, 120)}`).toBe(200);
  const buf = await res.body();
  expect(buf.subarray(0, 5).toString("latin1"), "file starts with %PDF-").toBe("%PDF-");
  expect(buf.length).toBeGreaterThan(1500);
  return buf.length;
}

/** The public endpoints are rate-limited per IP (10 submissions / 10 min); simulations clear the counters. */
export const resetRateLimits = () => sqlQuery("delete from public.rate_limits");

/** ISO timestamp `days` from now at `hour`:00 UTC. */
export function at(days: number, hour = 8): string {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
}

export { expect, sqlQuery };
