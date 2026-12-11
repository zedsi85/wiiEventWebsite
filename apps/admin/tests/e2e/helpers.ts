import { expect, type Page } from "@playwright/test";
import postgres from "postgres";

export const ADMIN_URL = process.env.E2E_ADMIN_URL ?? "http://localhost:3000";
export const WEBSITE_URL = process.env.E2E_WEBSITE_URL ?? "http://localhost:8000";
export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@wiievent.local";
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "Admin12345!";
/** Database of the local Supabase stack (for assertions the admin API does not cover). */
export const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export async function login(page: Page, email: string = ADMIN_EMAIL, password: string = ADMIN_PASSWORD) {
  await page.goto(`${ADMIN_URL}/login`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 120_000 });
}

/** page.goto that tolerates a client-side navigation racing it (dev server, router.replace on mount). */
export async function gotoStable(page: Page, url: string) {
  await page.waitForLoadState("networkidle").catch(() => {});
  for (let attempt = 0; ; attempt++) {
    try { await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForLoadState("networkidle").catch(() => {}); return; }
    catch (e) {
      if (attempt >= 3 || !/ERR_ABORTED|interrupted/i.test(String(e))) throw e;
      await page.waitForTimeout(500);
    }
  }
}

export async function sqlQuery<T extends Record<string, unknown>>(text: string, params: (string | number)[] = []): Promise<T[]> {
  const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
  try { return (await sql.unsafe(text, params)) as unknown as T[]; } finally { await sql.end(); }
}

/** YYYY-MM-DD `days` from today. */
export function dateIn(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export { expect };
