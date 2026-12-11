import { test } from "@playwright/test";
import { expect, signInAs } from "./harness";

test("harness: each role signs in, reads what it may and is refused what it may not", async ({ browser }) => {
  const accountant = await signInAs(browser, "accountant");
  const invoices = await accountant.get("/api/v1/invoices");
  expect(Array.isArray(invoices.data)).toBe(true);
  const denied = await accountant.expectError("POST", "/api/v1/equipment", 403, { name: "x" });
  expect(denied.code).toBe("FORBIDDEN");
  await accountant.open("/finance/invoices");

  const admin = await signInAs(browser, "super_admin");
  const eq = await admin.get("/api/v1/equipment?pageSize=1");
  expect(eq.total).toBeGreaterThan(0);
});
