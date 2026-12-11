import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { ADMIN_URL, expect, gotoStable, login, sqlQuery } from "./helpers";

/**
 * Invitation and password-reset links. The application creates the one-time link itself and emails it; the
 * link opens /auth/confirm, which signs the person in and sends them to choose a password.
 *
 * No email provider is configured locally, so the test asks the local auth server for a link of the same
 * kind (what the email would carry) instead of reading a mailbox.
 */
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")]));

async function linkFor(type: "invite" | "recovery", email: string): Promise<string> {
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ type, email }),
  });
  const json = (await res.json()) as { hashed_token?: string; msg?: string };
  if (!json.hashed_token) throw new Error(`generate_link ${type} failed: ${res.status} ${json.msg ?? ""}`);
  return `${ADMIN_URL}/auth/confirm?token_hash=${json.hashed_token}&type=${type}`;
}

async function choosePassword(page: Page, password: string) {
  await expect(page).toHaveURL(/\/system\/profile/, { timeout: 60_000 });
  await expect(page.locator("#pw-current"), "a link session is not asked for a current password").toHaveCount(0);
  await expect(async () => { // retried until the form is interactive (dev server)
    await page.locator("#pw-new").fill(password);
    await page.locator("#pw-confirm").fill(password);
    await page.getByRole("button", { name: "Set password" }).click();
    await expect(page.getByText("Password changed")).toBeVisible({ timeout: 15_000 });
  }).toPass({ timeout: 90_000 });
}

test("invitation link, then forgotten password, each ends with a password the person chose", async ({ browser }) => {
  test.setTimeout(420_000);
  const email = `invited-${Date.now()}@example.tn`;
  const first = "First-Secret-2026!";
  const second = "Second-Secret-2026!";

  // the owner invites a colleague by email
  const owner = await browser.newContext();
  const page = await owner.newPage();
  await login(page);
  await gotoStable(page, "/system/users");
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await page.getByRole("button", { name: "New user" }).click();
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await dialog.locator("#fullName").fill("Invited Colleague");
  await dialog.locator("#email").fill(email);
  await dialog.getByText("Accountant", { exact: true }).click();
  await dialog.getByRole("button", { name: "Send invitation" }).click();
  // locally there is no provider: the owner is told the email did not leave, and the account exists
  await expect(page.getByText(/Invitation sent|invitation email could not be sent/)).toBeVisible({ timeout: 45_000 });
  const [user] = await sqlQuery<{ id: string }>("select id from public.profiles where email = $1", [email]);
  expect(user, "the invited account exists").toBeTruthy();
  const logs = await sqlQuery<{ template: string; payload: unknown }>("select template, payload from public.email_logs where to_email = $1", [email]);
  expect(logs.map((l) => l.template)).toContain("user_invite");
  expect(JSON.stringify(logs), "one-time links are never stored").not.toContain("token_hash");

  // the owner can send a fresh link from the user's dialog
  const resend = await owner.request.post(`${ADMIN_URL}/api/v1/users/${user!.id}/access-link`, { data: {}, failOnStatusCode: false });
  expect(resend.status()).toBe(201);
  expect((await resend.json()).data.kind).toBe("invite");
  await owner.close();

  // the colleague opens the invitation and chooses a password
  const invite = await linkFor("invite", email);
  const c1 = await browser.newContext();
  const p1 = await c1.newPage();
  await p1.goto(invite);
  await expect(p1.getByRole("heading", { name: "Welcome to Wii Event" })).toBeVisible();
  await p1.getByRole("button", { name: "Continue" }).click();
  await choosePassword(p1, first);
  await c1.close();

  // the link works once
  const c2 = await browser.newContext();
  const p2 = await c2.newPage();
  await p2.goto(invite);
  await p2.getByRole("button", { name: "Continue" }).click();
  await expect(p2).toHaveURL(/\/login\?error=/, { timeout: 60_000 });
  await expect(p2.getByText(/invalid or has expired/)).toBeVisible();

  // they sign in with the password, later forget it and ask for a reset from the sign-in page
  await login(p2, email, first);
  await c2.close();
  const c3 = await browser.newContext();
  const p3 = await c3.newPage();
  await p3.goto(`${ADMIN_URL}/login`);
  await p3.getByRole("link", { name: "Forgot password?" }).click();
  await expect(p3).toHaveURL(/\/auth\/forgot-password/);
  await expect(async () => {
    await p3.locator("#email").fill(email);
    await p3.getByRole("button", { name: "Send reset link" }).click();
    await expect(p3.getByText(/reset link is on its way/)).toBeVisible({ timeout: 15_000 });
  }).toPass({ timeout: 90_000 });
  const resetLogs = await sqlQuery<{ template: string }>("select template from public.email_logs where to_email = $1 and template = 'password_reset'", [email]);
  expect(resetLogs.length, "a reset email was prepared for the known address").toBeGreaterThan(0);

  // an unknown address gets the same answer and no email
  await p3.goto(`${ADMIN_URL}/auth/forgot-password`);
  const ghost = `nobody-${Date.now()}@example.tn`;
  await expect(async () => {
    await p3.locator("#email").fill(ghost);
    await p3.getByRole("button", { name: "Send reset link" }).click();
    await expect(p3.getByText(/reset link is on its way/)).toBeVisible({ timeout: 15_000 });
  }).toPass({ timeout: 90_000 });
  expect((await sqlQuery("select 1 from public.email_logs where to_email = $1", [ghost])).length).toBe(0);

  // the reset link signs them in and lets them choose a new password without the old one
  await p3.goto(await linkFor("recovery", email));
  await expect(p3.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await p3.getByRole("button", { name: "Continue" }).click();
  await choosePassword(p3, second);
  await c3.close();

  const c4 = await browser.newContext();
  const p4 = await c4.newPage();
  await p4.goto(`${ADMIN_URL}/login`);
  await p4.locator("#email").fill(email);
  await p4.locator("#password").fill(first);
  await p4.getByRole("button", { name: "Sign in" }).click();
  await expect(p4.getByText("Invalid email or password.")).toBeVisible({ timeout: 30_000 });
  await login(p4, email, second);
  await c4.close();
});
