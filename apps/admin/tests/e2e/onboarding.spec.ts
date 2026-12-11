import { test } from "@playwright/test";
import { ADMIN_URL, expect, gotoStable, login } from "./helpers";

/**
 * Bringing a new colleague on board, the way the owner will do it for an accountant:
 * System › Users → New user with the Accountant role and a temporary password → the accountant signs in,
 * replaces the password, and reaches the finance pages but nothing they should not.
 */
test("onboarding: create an accountant, they sign in, change their password and see finance only", async ({ browser }) => {
  test.setTimeout(300_000);
  const email = `accountant-${Date.now()}@example.tn`;
  const temporary = "Temporary-2026!";
  const chosen = "Chosen-Secret-2026!";

  const owner = await browser.newContext();
  const page = await owner.newPage();
  await login(page);
  await gotoStable(page, "/system/users");
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await page.getByRole("button", { name: "New user" }).click();
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await dialog.locator("#fullName").fill("Amel Comptable");
  await dialog.locator("#email").fill(email);
  await dialog.locator("#jobTitle").fill("Accountant");
  await dialog.getByText("Accountant", { exact: true }).click();
  await dialog.getByText("Set a password now").click();
  await dialog.locator("#password").fill(temporary);
  await dialog.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByText("User created")).toBeVisible({ timeout: 30_000 });
  await owner.close();

  // the accountant signs in with the temporary password
  const theirs = await browser.newContext();
  const acc = await theirs.newPage();
  await login(acc, email, temporary);
  await gotoStable(acc, "/system/profile");
  await expect(acc.getByText("Accountant", { exact: true }).first()).toBeVisible();

  // a wrong current password is refused, the right one is accepted
  await expect(async () => { // retried until the form is interactive (dev server)
    await acc.locator("#pw-current").fill("not-the-password");
    await acc.locator("#pw-new").fill(chosen);
    await acc.locator("#pw-confirm").fill(chosen);
    await acc.getByRole("button", { name: "Change password" }).click();
    await expect(acc.getByText("The current password is incorrect")).toBeVisible({ timeout: 15_000 });
  }).toPass({ timeout: 90_000 });
  expect(new URL(acc.url()).search, "passwords never end up in the address bar").toBe("");
  await acc.locator("#pw-current").fill(temporary);
  await acc.locator("#pw-new").fill(chosen);
  await acc.locator("#pw-confirm").fill(chosen);
  await acc.getByRole("button", { name: "Change password" }).click();
  await expect(acc.getByText("Password changed")).toBeVisible({ timeout: 30_000 });

  // what the accountant reaches
  await gotoStable(acc, "/finance/invoices");
  await expect(acc.getByRole("heading", { name: /invoices/i }).first()).toBeVisible();
  await gotoStable(acc, "/system/documents");
  await expect(acc.getByRole("heading", { name: "Documents", exact: true })).toBeVisible();
  const users = await theirs.request.get(`${ADMIN_URL}/api/v1/users`, { failOnStatusCode: false });
  expect(users.status(), "an accountant cannot list users").toBe(403);
  const audit = await theirs.request.get(`${ADMIN_URL}/api/v1/audit`, { failOnStatusCode: false });
  expect(audit.status(), "an accountant cannot read the audit log").toBe(403);
  await theirs.close();

  // the old password no longer works, the new one does
  const again = await browser.newContext();
  const p2 = await again.newPage();
  await p2.goto(`${ADMIN_URL}/login`);
  await p2.locator("#email").fill(email);
  await p2.locator("#password").fill(temporary);
  await p2.getByRole("button", { name: "Sign in" }).click();
  await expect(p2.getByText("Invalid email or password.")).toBeVisible({ timeout: 30_000 });
  await login(p2, email, chosen);
  await again.close();
});
