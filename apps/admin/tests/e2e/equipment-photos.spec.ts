import { test } from "@playwright/test";
import { ADMIN_URL, WEBSITE_URL, expect, gotoStable, login, sqlQuery } from "./helpers";

const site = `${WEBSITE_URL}/?api=${encodeURIComponent(ADMIN_URL)}`;

/** An uncompressed 24-bit BMP (18 MB at 3000×2000): larger than any upload limit and not a format the API stores, like a raw phone photo. */
function bigPhoto(width = 3000, height = 2000): Buffer {
  const row = Math.ceil((width * 3) / 4) * 4;
  const buf = Buffer.alloc(54 + row * height);
  buf.write("BM", 0, "ascii");
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(row * height, 34);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = 54 + y * row + x * 3;
      buf[o] = (x * 255) / width; buf[o + 1] = (y * 255) / height; buf[o + 2] = 160;
    }
  }
  return buf;
}

test("equipment photo: added while creating the item → resized → shown on the website through a permanent link", async ({ page }) => {
  await login(page);
  await gotoStable(page, "/rental/catalog");

  const name = `E2E Photo Table ${Date.now()}`;
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await page.getByRole("button", { name: "New equipment" }).click();
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  await dialog.locator("#eq-name").fill(name);
  await dialog.locator("#eq-cat").selectOption({ index: 1 });
  await dialog.locator("#eq-pd").fill("25");
  const photo = bigPhoto();
  expect(photo.length).toBeGreaterThan(10 * 1024 * 1024);
  await dialog.locator("input[type=file]").setInputFiles({ name: "IMG_0042.bmp", mimeType: "image/bmp", buffer: photo });
  await expect(dialog.getByText("Main photo", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Create equipment" }).click();

  await expect(page.getByText("Equipment created with its photos")).toBeVisible({ timeout: 60_000 });
  await page.waitForURL(/\/rental\/catalog\/[0-9a-f-]{36}/, { timeout: 60_000 });
  const equipmentId = /\/rental\/catalog\/([0-9a-f-]{36})/.exec(page.url())![1]!;

  // stored once, as the primary image, already resized and re-encoded
  const stored = await sqlQuery<{ id: string; is_primary: boolean; mime_type: string; size_bytes: string }>(
    "select id, is_primary, mime_type, size_bytes from public.equipment_images where equipment_id = $1", [equipmentId]);
  expect(stored).toHaveLength(1);
  expect(stored[0]!.is_primary).toBe(true);
  expect(stored[0]!.mime_type).toBe("image/webp");
  expect(Number(stored[0]!.size_bytes)).toBeLessThan(1024 * 1024);

  // admin: the Images tab shows it
  await gotoStable(page, `/rental/catalog/${equipmentId}?tab=images`);
  await expect(page.getByText("Primary", { exact: true })).toBeVisible();

  // public API: a permanent address, not an expiring storage link
  const catalog = await (await page.request.get(`${ADMIN_URL}/api/v1/public/catalog?q=${encodeURIComponent(name)}`)).json();
  const item = catalog.data.find((e: { id: string }) => e.id === equipmentId);
  expect(item.image.url).toBe(`${ADMIN_URL}/api/v1/public/images/${stored[0]!.id}`);
  const res = await page.request.get(item.image.url);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/webp");
  expect(res.headers()["cache-control"]).toContain("public");
  const dims = await page.evaluate(async (u) => { const b = await createImageBitmap(await (await fetch(u)).blob()); return [b.width, b.height]; }, item.image.url);
  expect(dims).toEqual([1600, 1067]);

  // website: the card shows that photo, and a saved cart keeps the same address
  await page.goto(site);
  await page.evaluate(() => window.localStorage.removeItem("wiievent.booking.v1"));
  await page.reload();
  const market = page.locator('#marketplace[data-live-catalog="true"]');
  await market.scrollIntoViewIfNeeded();
  await expect(market).toBeVisible({ timeout: 60_000 });
  await market.locator("#wb-catalog-search").fill(name);
  await market.getByRole("button", { name: "Search" }).click();
  const card = market.locator(`[data-testid="catalog-item"][data-slug="${item.slug}"]`);
  await expect(card).toBeVisible();
  const img = card.locator("img").first();
  await expect(img).toHaveAttribute("src", item.image.url);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => (el.complete ? el.naturalWidth : 0))).toBe(1600);

  await card.getByRole("button", { name: /details/ }).click();
  const modal = page.getByTestId("equipment-modal");
  await expect(modal.locator("img.wb-detail-img")).toHaveAttribute("src", item.image.url);
  await modal.getByRole("button", { name: "Add to booking" }).click();
  await expect(page.getByTestId("booking-drawer")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(window.localStorage.getItem("wiievent.booking.v1") ?? "{}").items?.[0]?.image)).toBe(item.image.url);
  await page.evaluate(() => window.localStorage.removeItem("wiievent.booking.v1"));

  // an item taken off the website stops serving its photos
  await sqlQuery("update public.equipment set is_active = false where id = $1", [equipmentId]);
  expect((await page.request.get(item.image.url)).status()).toBe(404);
});
