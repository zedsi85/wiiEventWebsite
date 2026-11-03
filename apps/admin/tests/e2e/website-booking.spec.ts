import { test } from "@playwright/test";
import { ADMIN_URL, WEBSITE_URL, dateIn, expect, login, sqlQuery } from "./helpers";

const site = `${WEBSITE_URL}/?api=${encodeURIComponent(ADMIN_URL)}`;

test("website: live catalog → equipment detail → cart → live quote → booking request recorded in admin", async ({ page, context }) => {
  await page.goto(site);
  await page.evaluate(() => window.localStorage.removeItem("wiievent.booking.v1"));
  await page.reload();

  const market = page.locator('#marketplace[data-live-catalog="true"]');
  await market.scrollIntoViewIfNeeded();
  await expect(market).toBeVisible({ timeout: 60_000 });
  await expect(market.getByText(/TND/).first()).toBeVisible();

  // detail modal
  const chairs = market.locator('[data-testid="catalog-item"][data-slug="chaise-banquet-blanche"]');
  await chairs.getByRole("button", { name: /details/ }).click();
  const modal = page.getByTestId("equipment-modal");
  await expect(modal.getByRole("heading", { name: "Chaise banquet blanche" })).toBeVisible();
  await expect(modal.getByText("Per day")).toBeVisible();
  await modal.locator("input[type=number]").fill("20");
  await modal.getByRole("button", { name: "Add to booking" }).click();

  // drawer: dates → availability + quote
  const drawer = page.getByTestId("booking-drawer");
  await expect(drawer).toBeVisible();
  await drawer.locator("#wb-start").fill(dateIn(45));
  await drawer.locator("#wb-end").fill(dateIn(47));
  await expect(drawer.getByTestId("quote-total")).toContainText("TND");
  await expect(drawer.getByText("Available", { exact: true })).toBeVisible();
  await drawer.getByRole("button", { name: "Continue" }).click();

  const email = `e2e-web-${Date.now()}@example.tn`;
  await drawer.locator("#wb-bk-name").fill("E2E Website Booker");
  await drawer.locator("#wb-bk-email").fill(email);
  await drawer.locator("#wb-bk-phone").fill("+216 20 555 555");
  await drawer.locator("#wb-bk-ctype").selectOption("COMPANY");
  await drawer.getByTestId("booking-consent").check();
  await drawer.getByRole("button", { name: "Request booking" }).click();

  const number = (await drawer.getByTestId("request-number").textContent({ timeout: 60_000 }))?.trim() ?? "";
  expect(number).toMatch(/\S+/);
  expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem("wiievent.booking.v1") ?? "{}").items?.length)).toBe(0);

  // the request exists — through the admin API when available, otherwise in SQL
  const admin = await context.newPage();
  await login(admin);
  const res = await admin.request.get(`${ADMIN_URL}/api/v1/rentals/requests?q=${encodeURIComponent(number)}`);
  test.info().annotations.push({ type: "admin-api", description: `GET /api/v1/rentals/requests → ${res.status()}` });
  if (res.ok()) {
    const body = (await res.json()) as { data: { request_number: string; source?: string }[] };
    expect(body.data.map((r) => r.request_number)).toContain(number);
  }
  const rows = await sqlQuery<{ source: string; kind: string; contact_email: string; items: number }>(
    `select r.source, r.kind, r.contact_email::text, (select count(*)::int from public.rental_request_items i where i.request_id = r.id) items
       from public.rental_requests r where r.request_number = $1`, [number]);
  expect(rows[0]).toMatchObject({ source: "WEBSITE", kind: "BOOKING", contact_email: email, items: 1 });
  const mails = await sqlQuery<{ template: string }>(`select template from public.email_logs where entity_type = 'rental_request' and entity_id = (select id from public.rental_requests where request_number = $1)`, [number]);
  expect(mails.map((m) => m.template)).toContain("rentalRequestAck");
});

test("website: 'Plan Your Event' opens the 3-step brief and submits it", async ({ page }) => {
  await page.goto(site);
  await page.locator("header").getByRole("link", { name: /Plan Your Event/ }).click();
  const modal = page.getByTestId("brief-modal");
  await expect(modal).toBeVisible();

  await modal.locator("#wb-br-title").fill("E2E Gala 2027");
  await modal.locator("#wb-br-type").selectOption("CORPORATE");
  await modal.locator("#wb-br-guests").fill("250");
  await modal.locator("#wb-br-date").fill(dateIn(120));
  await modal.locator("#wb-br-city").fill("Tunis");
  await modal.getByRole("button", { name: "Next" }).click();

  await modal.locator("#wb-br-objectives").fill("Celebrate the year with partners");
  await modal.getByRole("button", { name: /Sound/ }).click();
  await modal.getByRole("button", { name: /LED screens/ }).click();
  await modal.getByRole("button", { name: "Next" }).click();

  const email = `e2e-brief-${Date.now()}@example.tn`;
  await modal.locator("#wb-br-budget").fill("30000");
  await modal.locator("#wb-br-name").fill("E2E Brief Sender");
  await modal.locator("#wb-br-email").fill(email);
  await modal.locator("#wb-br-phone").fill("+216 22 333 444");
  await modal.getByTestId("brief-consent").check();
  await modal.getByRole("button", { name: "Send my brief" }).click();

  const number = (await modal.getByTestId("brief-number").textContent({ timeout: 60_000 }))?.trim() ?? "";
  expect(number).toMatch(/\S+/);
  const rows = await sqlQuery<{ source: string; event_type: string; sound_requirements: string | null; contact_email: string }>(
    `select source, event_type::text, sound_requirements, contact_email::text from public.event_briefs where brief_number = $1`, [number]);
  expect(rows[0]).toMatchObject({ source: "WEBSITE", event_type: "CORPORATE", contact_email: email });
  expect(rows[0]!.sound_requirements).toBeTruthy();
});
