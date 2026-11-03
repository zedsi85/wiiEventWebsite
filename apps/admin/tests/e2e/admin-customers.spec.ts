import { test } from "@playwright/test";
import { expect, gotoStable, login } from "./helpers";

test("admin: login → dashboard → customers → create customer → open it", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await gotoStable(page, "/customers");
  await expect(page.getByRole("heading", { name: "Customers", exact: true })).toBeVisible();

  const name = `E2E Client ${Date.now()}`;
  const dialog = page.getByRole("dialog");
  // click until hydrated (the dialog trigger is a client component)
  await expect(async () => {
    await page.getByRole("button", { name: "New customer" }).click();
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await dialog.locator("#c-name").fill(name);
  await dialog.locator("#c-email").fill(`e2e-${Date.now()}@example.tn`);
  await dialog.locator("#c-phone").fill("+216 71 000 000");
  await dialog.getByRole("button", { name: "Create customer" }).click();

  await expect(page.getByText("Customer created")).toBeVisible();
  await expect(dialog).toBeHidden();

  // open it from the list (the dialog also navigates to the detail page; the list path is what we assert)
  await gotoStable(page, `/customers?q=${encodeURIComponent(name)}`);
  await expect(page.getByText("1–1 of 1")).toBeVisible();
  await expect(async () => {
    await page.getByText(name, { exact: true }).first().click();
    await page.waitForURL(/\/customers\/[0-9a-f-]{36}$/, { timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  await expect(page.getByRole("heading", { name })).toBeVisible();
});
