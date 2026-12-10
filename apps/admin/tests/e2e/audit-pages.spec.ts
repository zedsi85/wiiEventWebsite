import { test } from "@playwright/test";
import { expect, gotoStable, login } from "./helpers";

test("admin: Overview › Activity and System › Audit logs load and show entries", async ({ page }) => {
  await login(page);

  await gotoStable(page, "/activity");
  await expect(page.getByRole("heading", { name: "Activity", exact: true })).toBeVisible();
  await expect(page.locator("ol > li").first()).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/admin-activity.png`, fullPage: false });

  await gotoStable(page, "/system/audit");
  await expect(page.getByRole("heading", { name: "Audit logs", exact: true })).toBeVisible();
  await expect(page.getByText(/\d+ entries/)).toBeVisible();
  const firstRow = page.locator("tbody tr").first();
  await expect(firstRow).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/admin-audit.png`, fullPage: false });

  // the change detail opens
  await expect(async () => {
    await firstRow.getByRole("button", { name: "View" }).click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await expect(page.getByRole("dialog").getByText("Column")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/admin-audit-diff.png`, fullPage: false });
});
