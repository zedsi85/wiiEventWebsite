import { test } from "@playwright/test";
import { NAVIGATION } from "../../src/config/navigation";
import { expect } from "./helpers";
import { signInAs, type Role } from "./lifecycle/harness";

/**
 * Opens every page each role can reach from its sidebar, plus one detail page per list, and fails on:
 * the error screen, a 404, a redirect to /login, an HTTP 5xx from any API call, or an uncaught script error.
 * This is the test that would have caught "permission denied for table audit_logs".
 */
const ROLES: Role[] = (process.env.CRAWL_ROLES?.split(",") as Role[] | undefined) ?? [
  "super_admin", "general_manager", "sales_manager", "rental_manager", "event_manager", "project_manager",
  "warehouse_manager", "logistics_manager", "technical_manager", "technician", "finance_manager", "accountant",
];
const ALL_HREFS = NAVIGATION.flatMap((g) => g.items.map((i) => i.href));
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

for (const role of ROLES) {
  test(`crawl: every page ${role} can open from the sidebar loads without error`, async ({ browser }) => {
    test.setTimeout(900_000);
    const actor = await signInAs(browser, role);
    const page = actor.page;
    const problems: string[] = [];
    let current = "";
    page.on("pageerror", (e) => problems.push(`${current}: script error: ${String(e).slice(0, 200)}`));
    page.on("response", (r) => {
      const u = new URL(r.url());
      if (u.pathname.startsWith("/api/") && r.status() >= 500) problems.push(`${current}: ${r.request().method()} ${u.pathname} → ${r.status()}`);
    });

    await actor.open("/");
    const visible = await page.locator("aside a[href^='/'], nav a[href^='/']").evaluateAll((els) => [...new Set(els.map((a) => a.getAttribute("href")!))]);
    const links = visible.filter((h) => ALL_HREFS.includes(h));
    expect(links.length, `${role} sees at least one sidebar link`).toBeGreaterThan(0);

    const visited: string[] = [];
    for (const href of links) {
      current = href;
      try { await actor.open(href); visited.push(href); } catch (e) { problems.push(String((e as Error).message).slice(0, 300)); continue; }
      // one detail page per list: first row link that goes deeper into the same section
      const detail = await page.locator(`main a[href^='${href}/'], table a[href^='/']`).evaluateAll((els) => els.map((a) => a.getAttribute("href")!));
      const target = detail.find((h) => UUID.test(h));
      if (target) {
        current = target;
        try { await actor.open(target); visited.push(target); } catch (e) { problems.push(String((e as Error).message).slice(0, 300)); }
      }
    }
    console.log(`[crawl] ${role}: ${links.length} sidebar links, ${visited.length} pages opened, ${problems.length} problems`);
    for (const p of problems) console.log(`[crawl] ${role} PROBLEM ${p}`);
    expect(problems, `pages with problems for ${role}`).toEqual([]);
    await actor.context.close();
  });
}
