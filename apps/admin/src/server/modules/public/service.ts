import "server-only";
import type { TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { pageRange, paginated } from "@wiievent/shared/pagination";
import { rentalDays } from "@wiievent/shared/dates";
import { toMoneyString } from "@wiievent/shared/money";
import type { publicApi } from "@wiievent/validation";
import type { z } from "zod";
import { publicEnv } from "@/lib/env";
import { throwIfError } from "@/server/http/errors";
import { acknowledgeSubmission } from "./acknowledge";
import {
  buildQuote, mapAvailability, orderImages, periodLiteral, pickCurrentPricing, publicImageUrl, sanitizeSearch, toPublicPricing, tunisToday,
  PUBLIC_IMAGE_CACHE_CONTROL,
  type ImageRow, type PricingRow,
} from "./lib";

type Db = TypedSupabaseClient;
type Out<T extends z.ZodType> = z.output<T>;

/* ───────────────────────── Images ───────────────────────── */

const toPublicImage = (img: ImageRow, fallbackAlt: string) => ({ url: publicImageUrl(publicEnv().NEXT_PUBLIC_APP_URL, img.id), alt: img.alt_text ?? fallbackAlt });

const SERVED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

/**
 * Bytes of one equipment photo. Only photos of equipment the website may show are served (active,
 * rentable, in an active category); anything else is a 404, exactly like the catalog.
 */
export async function getPublicImage(db: Db, imageId: string): Promise<Response> {
  const { data, error } = await db.from("equipment_images")
    .select("storage_bucket,storage_path,mime_type,equipment:equipment!inner(is_active,is_rentable,category:equipment_categories!inner(is_active))")
    .eq("id", imageId).maybeSingle();
  if (error) throw errors.internal(error.message);
  const row = data as unknown as { storage_bucket: string; storage_path: string; mime_type: string | null; equipment: { is_active: boolean; is_rentable: boolean; category: { is_active: boolean } } } | null;
  if (!row || !row.equipment.is_active || !row.equipment.is_rentable || !row.equipment.category.is_active) throw errors.notFound("Image", imageId);

  const file = await db.storage.from(row.storage_bucket).download(row.storage_path);
  if (file.error || !file.data) throw errors.notFound("Image", imageId);
  const type = row.mime_type && SERVED_IMAGE_TYPES.includes(row.mime_type) ? row.mime_type : "application/octet-stream";
  return new Response(file.data.stream(), {
    status: 200,
    headers: { "Content-Type": type, "Content-Length": String(file.data.size), "Cache-Control": PUBLIC_IMAGE_CACHE_CONTROL, "Cross-Origin-Resource-Policy": "cross-origin" },
  });
}

/* ───────────────────────── Catalog ───────────────────────── */

const SUMMARY_SELECT =
  "id,slug,name,short_description,tracking_type,requires_operator,unit,min_rental_days,is_featured," +
  "category:equipment_categories!inner(id,name,slug,is_active)," +
  "equipment_pricing(currency,daily_price,weekend_price,weekly_price,deposit_amount,valid_from,valid_to,is_active)," +
  "equipment_images(id,alt_text,is_primary,sort_order)";

interface SummaryRow {
  id: string; slug: string; name: string; short_description: string | null; tracking_type: "SERIALIZED" | "BULK"; requires_operator: boolean;
  unit: string; min_rental_days: number; is_featured: boolean;
  category: { id: string; name: string; slug: string; is_active: boolean };
  equipment_pricing: PricingRow[]; equipment_images: ImageRow[];
}

function toSummary(row: SummaryRow, image: { url: string | null; alt: string | null } | null, today: string) {
  return {
    id: row.id, slug: row.slug, name: row.name, shortDescription: row.short_description,
    category: { id: row.category.id, name: row.category.name, slug: row.category.slug },
    trackingType: row.tracking_type, requiresOperator: row.requires_operator, unit: row.unit, minRentalDays: row.min_rental_days, isFeatured: row.is_featured,
    pricing: toPublicPricing(pickCurrentPricing(row.equipment_pricing, today)),
    image,
  };
}

export async function listCatalog(db: Db, q: Out<typeof publicApi.catalogQuery>) {
  let query = db.from("equipment").select(SUMMARY_SELECT, { count: "exact" })
    .eq("is_active", true).eq("is_rentable", true).eq("category.is_active", true);
  if (q.category) query = query.eq("category.slug", q.category);
  if (q.featured) query = query.eq("is_featured", q.featured === "true");
  const term = sanitizeSearch(q.q);
  if (term) query = query.or(`name.ilike.%${term}%,short_description.ilike.%${term}%,sku.ilike.%${term}%`);
  const { from, to } = pageRange(q);
  query = query.order("is_featured", { ascending: false }).order("name", { ascending: true }).range(from, to);

  const [{ data, error, count }, categories] = await Promise.all([query, listCategories(db)]);
  if (error) throw errors.internal(error.message);
  const rows = (data ?? []) as unknown as SummaryRow[];
  const today = tunisToday();
  const items = rows.map((r) => {
    const img = orderImages(r.equipment_images)[0];
    return toSummary(r, img ? toPublicImage(img, r.name) : null, today);
  });
  return { ...paginated(items, count ?? 0, q), categories };
}

async function listCategories(db: Db) {
  const [cats, eqs] = await Promise.all([
    db.from("equipment_categories").select("id,name,slug,icon,sort_order").eq("is_active", true).order("sort_order").order("name"),
    db.from("equipment").select("category_id").eq("is_active", true).eq("is_rentable", true),
  ]);
  if (cats.error) throw errors.internal(cats.error.message);
  if (eqs.error) throw errors.internal(eqs.error.message);
  const counts = new Map<string, number>();
  for (const e of eqs.data ?? []) counts.set(e.category_id, (counts.get(e.category_id) ?? 0) + 1);
  return (cats.data ?? []).map((c) => ({ id: c.id, name: c.name, slug: c.slug, icon: c.icon, count: counts.get(c.id) ?? 0 }));
}

export async function getEquipmentBySlug(db: Db, slug: string) {
  const { data, error } = await db.from("equipment")
    .select(`${SUMMARY_SELECT},description,brand,model,setup_minutes,equipment_attributes(name,value,unit,sort_order)`)
    .eq("slug", slug).eq("is_active", true).eq("is_rentable", true).eq("category.is_active", true).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Equipment", slug);
  const row = data as unknown as SummaryRow & { description: string | null; brand: string | null; model: string | null; setup_minutes: number; equipment_attributes: { name: string; value: string; unit: string | null; sort_order: number }[] };
  const images = orderImages(row.equipment_images).map((img) => toPublicImage(img, row.name));
  return {
    ...toSummary(row, images[0] ?? null, tunisToday()),
    description: row.description, brand: row.brand, model: row.model, setupMinutes: row.setup_minutes,
    attributes: [...(row.equipment_attributes ?? [])].sort((a, b) => a.sort_order - b.sort_order).map((a) => ({ name: a.name, value: a.value, unit: a.unit })),
    images,
  };
}

/* ───────────────────────── Availability & quote ───────────────────────── */

interface BookableRow { id: string; name: string; min_rental_days: number }

/** Every requested item must be active, rentable and in an active category. */
async function loadBookable(db: Db, ids: string[]): Promise<Map<string, BookableRow>> {
  const { data, error } = await db.from("equipment").select("id,name,min_rental_days,category:equipment_categories!inner(is_active)")
    .in("id", ids).eq("is_active", true).eq("is_rentable", true).eq("category.is_active", true);
  if (error) throw errors.internal(error.message);
  const map = new Map((data ?? []).map((r) => [r.id, { id: r.id, name: r.name, min_rental_days: r.min_rental_days }]));
  const missing = ids.filter((id) => !map.has(id));
  if (missing.length) throw errors.validation("Some items are not available for online booking", { equipmentIds: missing });
  return map;
}

export async function checkAvailability(db: Db, body: Out<typeof publicApi.availabilityRequest>) {
  await loadBookable(db, body.items.map((i) => i.equipmentId));
  const payload = body.items.map((i) => ({ equipmentId: i.equipmentId, quantity: i.quantity, startsAt: body.startsAt, endsAt: body.endsAt }));
  const rows = throwIfError(await db.rpc("check_availability_many", { p_items: payload as never }));
  return mapAvailability(body.items, rows ?? []);
}

async function defaultVatRate(db: Db): Promise<number> {
  const { data, error } = await db.from("tax_rates").select("rate_percent").eq("is_default", true).eq("is_active", true).order("valid_from", { ascending: false }).limit(1).maybeSingle();
  if (error) throw errors.internal(error.message);
  return Number(data?.rate_percent ?? 0);
}

export async function quote(db: Db, body: Out<typeof publicApi.quoteRequest>) {
  const bookable = await loadBookable(db, body.items.map((i) => i.equipmentId));
  const period = periodLiteral(body.startsAt, body.endsAt);
  const [priced, rate] = await Promise.all([
    Promise.all(body.items.map(async (it) => {
      const rows = throwIfError(await db.rpc("price_rental_line", { p_equipment_id: it.equipmentId, p_period: period, p_quantity: it.quantity, p_customer_type: body.customerType, p_currency: "TND" }));
      const p = rows?.[0];
      if (!p) throw errors.notFound("Pricing for equipment", it.equipmentId);
      const eq = bookable.get(it.equipmentId)!;
      return { equipmentId: it.equipmentId, name: eq.name, quantity: it.quantity, days: p.days, minRentalDays: eq.min_rental_days, unitPeriodPrice: p.unit_period_price, depositPerUnit: p.deposit_per_unit };
    })),
    defaultVatRate(db),
  ]);
  return buildQuote(priced, rate);
}

/* ───────────────────────── Submissions ───────────────────────── */

export interface RequestMeta { ip: string; userAgent: string | null; origin: string | null }

export async function submitRentalRequest(db: Db, body: Out<typeof publicApi.rentalRequest>, meta: RequestMeta) {
  const bookable = await loadBookable(db, body.items.map((i) => i.equipmentId));
  const days = rentalDays(body.startsAt, body.endsAt);
  const tooShort = [...bookable.values()].filter((e) => days < e.min_rental_days);
  if (tooShort.length) {
    throw errors.validation("The rental period is shorter than the minimum for some items", tooShort.map((e) => ({ equipmentId: e.id, name: e.name, minRentalDays: e.min_rental_days })));
  }
  const payload = {
    kind: body.kind, source: "WEBSITE",
    contactName: body.contact.name, contactEmail: body.contact.email, contactPhone: body.contact.phone,
    companyName: body.contact.company ?? null, customerType: body.contact.customerType ?? null,
    startsAt: body.startsAt, endsAt: body.endsAt,
    deliveryRequired: body.deliveryRequired, deliveryAddress: body.deliveryRequired ? body.deliveryAddress ?? null : null,
    venueName: body.venueName ?? null, eventType: body.eventType ?? null, notes: body.notes ?? null,
    idempotencyKey: body.idempotencyKey, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 500) ?? null,
    metadata: { channel: "website", consent: true, consentAt: new Date().toISOString(), origin: meta.origin },
    items: body.items.map((i) => ({ equipmentId: i.equipmentId, quantity: i.quantity })),
  };
  const r = throwIfError(await db.rpc("submit_rental_request", { p_payload: payload as never }));
  if (!r) throw errors.internal("Rental request was not created");
  await acknowledgeSubmission("rental", r.id);
  return {
    requestNumber: r.request_number, kind: r.kind, status: r.status,
    estimatedSubtotal: toMoneyString(r.estimated_subtotal), estimatedTotal: toMoneyString(r.estimated_total), currency: r.currency,
  };
}

export async function submitEventBrief(db: Db, body: Out<typeof publicApi.eventBrief>, meta: RequestMeta) {
  const payload = {
    source: "WEBSITE",
    contactName: body.contact.name, contactEmail: body.contact.email, contactPhone: body.contact.phone,
    companyName: body.contact.company ?? null, customerType: body.contact.customerType ?? null,
    title: body.title, eventType: body.eventType, eventDate: body.eventDate ?? null, eventEndDate: body.eventEndDate ?? null,
    startTime: body.startTime ?? null, durationHours: body.durationHours ?? null,
    locationName: body.locationName ?? null, city: body.city ?? null, venueNeeded: body.venueNeeded, expectedAttendees: body.expectedAttendees ?? null,
    objectives: body.objectives ?? null, creativeDirection: body.creativeDirection ?? null, technicalRequirements: body.technicalRequirements ?? null,
    soundRequirements: body.soundRequirements ?? null, lightingRequirements: body.lightingRequirements ?? null, ledRequirements: body.ledRequirements ?? null,
    stageRequirements: body.stageRequirements ?? null, furnitureRequirements: body.furnitureRequirements ?? null, cateringRequirements: body.cateringRequirements ?? null,
    entertainmentRequirements: body.entertainmentRequirements ?? null,
    estimatedBudget: body.estimatedBudget != null ? Number(body.estimatedBudget) : null, currency: "TND", notes: body.notes ?? null,
    idempotencyKey: body.idempotencyKey, ip: meta.ip, userAgent: meta.userAgent?.slice(0, 500) ?? null,
    metadata: { channel: "website", consent: true, consentAt: new Date().toISOString(), origin: meta.origin },
  };
  const b = throwIfError(await db.rpc("submit_event_brief", { p_payload: payload as never }));
  if (!b) throw errors.internal("Event brief was not created");
  await acknowledgeSubmission("brief", b.id);
  return { briefNumber: b.brief_number, status: b.status };
}

/* ───────────────────────── Config ───────────────────────── */

export async function publicConfig(db: Db) {
  const { data, error } = await db.from("settings").select("key,value").eq("is_public", true).order("key");
  if (error) throw errors.internal(error.message);
  return Object.fromEntries((data ?? []).map((s) => [s.key, s.value]));
}
