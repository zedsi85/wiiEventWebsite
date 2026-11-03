import "server-only";
import { randomUUID } from "node:crypto";
import type { TablesInsert, TablesUpdate, TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import { tunisDayEndUtc, tunisDayStartUtc } from "@wiievent/shared/dates";
import { catalog } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { supabaseService } from "@/lib/supabase/server";
import { parseTstzRange, pickCurrentPrice, slugify, suggestSku, toTstzRange, tunisToday } from "@/components/catalog/utils";

type Db = TypedSupabaseClient;
type PgError = { code?: string; message?: string; details?: string; hint?: string };

export const IMAGE_BUCKET = "equipment-images";
const SIGNED_URL_SECONDS = 600;

/** throwIfError + maps SQL "invalid parameter" errors (22023/22P02/22007) to validation errors. */
export function checked<T>(result: { data: T; error: PgError | null }): T {
  const code = result.error?.code;
  if (code === "22023" || code === "22P02" || code === "22007" || code === "22008") throw errors.validation(result.error?.message ?? "Invalid value");
  return throwIfError(result);
}

/** `checked` for `.single()` / RPCs returning one row: never null. */
export function checkedRow<T>(result: { data: T; error: PgError | null }): NonNullable<T> {
  const data = checked(result);
  if (data === null || data === undefined) throw errors.notFound();
  return data as NonNullable<T>;
}

const num = (v: string | null | undefined) => (v === null || v === undefined ? null : Number(v));

/* ───────────────────────── Categories ───────────────────────── */

const CATEGORY_COLUMNS = "id,parent_id,name,slug,description,icon,sort_order,is_active,default_internal_cost_percent,created_at,updated_at";

export async function listCategories(db: Db, q: z.output<typeof catalog.listCategoriesQuery> = {}) {
  let query = db.from("equipment_categories").select(`${CATEGORY_COLUMNS},equipment(count)`).order("sort_order").order("name");
  if (q.q) query = query.or(`name.ilike.%${q.q}%,slug.ilike.%${q.q}%`);
  if (q.active) query = query.eq("is_active", q.active === "true");
  if (q.parentId) query = query.eq("parent_id", q.parentId);
  const rows = checked(await query) ?? [];
  return rows.map((r) => {
    const { equipment, ...rest } = r as typeof r & { equipment: { count: number }[] };
    return { ...rest, equipment_count: equipment?.[0]?.count ?? 0 };
  });
}

async function uniqueSlug(db: Db, table: "equipment" | "equipment_categories", base: string, excludeId?: string) {
  const root = base || "item";
  let query = db.from(table).select("id,slug").like("slug", `${root}%`);
  if (excludeId) query = query.neq("id", excludeId);
  const taken = new Set((checked(await query) ?? []).map((r) => r.slug));
  if (!taken.has(root)) return root;
  for (let i = 2; i < 1000; i++) if (!taken.has(`${root}-${i}`)) return `${root}-${i}`;
  return `${root}-${randomUUID().slice(0, 6)}`;
}

async function assertNoCategoryCycle(db: Db, id: string, parentId: string | null | undefined) {
  if (!parentId) return;
  if (parentId === id) throw errors.validation("A category cannot be its own parent");
  const all = checked(await db.from("equipment_categories").select("id,parent_id")) ?? [];
  const parentOf = new Map(all.map((c) => [c.id, c.parent_id]));
  let cur: string | null | undefined = parentId;
  for (let guard = 0; cur && guard < 1000; guard++) {
    if (cur === id) throw errors.validation("This parent would create a loop in the category tree");
    cur = parentOf.get(cur) ?? null;
  }
}

export async function createCategory(db: Db, input: z.output<typeof catalog.createCategory>) {
  const slug = input.slug ?? (await uniqueSlug(db, "equipment_categories", slugify(input.name)));
  const row: TablesInsert<"equipment_categories"> = {
    name: input.name, slug, parent_id: input.parentId ?? null, description: input.description ?? null, icon: input.icon ?? null,
    sort_order: input.sortOrder, is_active: input.isActive, default_internal_cost_percent: input.defaultInternalCostPercent ?? null,
  };
  return checked(await db.from("equipment_categories").insert(row).select(CATEGORY_COLUMNS).single());
}

export async function updateCategory(db: Db, id: string, input: z.output<typeof catalog.updateCategory>) {
  if (input.parentId !== undefined) await assertNoCategoryCycle(db, id, input.parentId);
  const patch: TablesUpdate<"equipment_categories"> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.slug !== undefined) patch.slug = input.slug;
  if (input.parentId !== undefined) patch.parent_id = input.parentId;
  if (input.description !== undefined) patch.description = input.description;
  if (input.icon !== undefined) patch.icon = input.icon;
  if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (input.defaultInternalCostPercent !== undefined) patch.default_internal_cost_percent = input.defaultInternalCostPercent;
  const data = checked(await db.from("equipment_categories").update(patch).eq("id", id).select(CATEGORY_COLUMNS).maybeSingle());
  if (!data) throw errors.notFound("Category", id);
  return data;
}

/** Hard delete only for empty categories; otherwise ask to deactivate. */
export async function deleteCategory(db: Db, id: string) {
  const [{ count: items }, { count: children }] = await Promise.all([
    db.from("equipment").select("id", { count: "exact", head: true }).eq("category_id", id),
    db.from("equipment_categories").select("id", { count: "exact", head: true }).eq("parent_id", id),
  ]);
  if ((items ?? 0) > 0 || (children ?? 0) > 0) {
    throw errors.conflict("Category still has equipment or sub-categories; deactivate it instead", { equipment: items ?? 0, children: children ?? 0 });
  }
  const data = checked(await db.from("equipment_categories").delete().eq("id", id).select("id"));
  if (!data?.length) throw errors.notFound("Category", id);
  return { deleted: true, id };
}

/* ───────────────────────── Equipment ───────────────────────── */

const EQUIPMENT_COLUMNS = "id,sku,name,slug,category_id,short_description,description,brand,model,tracking_type,unit,replacement_value,internal_daily_cost,weight_kg,dimensions_cm,power_watts,specifications,requires_operator,setup_minutes,min_rental_days,is_rentable,is_featured,is_active,tags,created_at,updated_at";
const PRICE_COLUMNS = "id,currency,daily_price,weekend_price,weekly_price,monthly_price,deposit_amount,valid_from,valid_to,is_active,created_at";

async function signPaths(db: Db, paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  try {
    const { data } = await db.storage.from(IMAGE_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
  } catch { /* storage unavailable: thumbnails are optional */ }
  return out;
}

export async function listEquipment(db: Db, q: z.output<typeof catalog.listEquipmentQuery>) {
  let query = db.from("equipment").select(
    "id,sku,name,slug,tracking_type,unit,is_active,is_featured,is_rentable,replacement_value,category_id,category:equipment_categories(id,name),equipment_pricing(id,currency,daily_price,weekend_price,weekly_price,deposit_amount,valid_from,valid_to,is_active),equipment_images(storage_path,is_primary,sort_order)",
    { count: "exact" },
  );
  if (q.q) query = query.or(`name.ilike.%${q.q}%,sku.ilike.%${q.q}%`);
  if (q.categoryId) query = query.eq("category_id", q.categoryId);
  if (q.trackingType) query = query.eq("tracking_type", q.trackingType);
  if (q.active) query = query.eq("is_active", q.active === "true");
  if (q.featured) query = query.eq("is_featured", q.featured === "true");
  query = applyPage(query, q, ["name", "sku", "created_at", "updated_at", "tracking_type"], "name");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  const rows = data ?? [];
  const ids = rows.map((r) => r.id);
  const stock = ids.length ? checked(await db.from("equipment_stock_summary").select("equipment_id,quantity_total,quantity_on_hand").in("equipment_id", ids)) ?? [] : [];
  const stockById = new Map(stock.map((s) => [s.equipment_id, s]));
  const thumbs = rows.map((r) => [...(r.equipment_images ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)[0]?.storage_path ?? null);
  const signed = await signPaths(db, thumbs.filter((p): p is string => !!p));
  const today = tunisToday();
  const mapped = rows.map((r, i) => {
    const { equipment_pricing, equipment_images: _imgs, ...rest } = r;
    const price = pickCurrentPrice(equipment_pricing, today);
    const s = stockById.get(r.id);
    const thumb = thumbs[i];
    return {
      ...rest,
      current_price: price ? { daily_price: price.daily_price, weekend_price: price.weekend_price, weekly_price: price.weekly_price, deposit_amount: price.deposit_amount, currency: price.currency } : null,
      daily_price: price?.daily_price ?? null,
      quantity_total: s?.quantity_total ?? 0,
      quantity_on_hand: s?.quantity_on_hand ?? 0,
      thumbnail_url: thumb ? signed.get(thumb) ?? null : null,
    };
  });
  return paginated(mapped, count ?? 0, q);
}

export async function getEquipment(db: Db, id: string) {
  const data = checked(await db.from("equipment").select(
    `${EQUIPMENT_COLUMNS},category:equipment_categories(id,name,slug,default_internal_cost_percent),equipment_attributes(id,name,value,unit,sort_order),equipment_pricing(${PRICE_COLUMNS})`,
  ).eq("id", id).maybeSingle());
  if (!data) throw errors.notFound("Equipment", id);
  const pricing = [...(data.equipment_pricing ?? [])].sort((a, b) => (a.valid_from < b.valid_from ? 1 : a.valid_from > b.valid_from ? -1 : a.created_at < b.created_at ? 1 : -1));
  const current = pickCurrentPrice(pricing, tunisToday());
  return {
    ...data,
    equipment_attributes: [...(data.equipment_attributes ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    equipment_pricing: pricing,
    current_price: current,
  };
}

export async function createEquipment(db: Db, input: z.output<typeof catalog.createEquipment>) {
  const slug = input.slug ?? (await uniqueSlug(db, "equipment", slugify(input.name)));
  let sku = input.sku?.toUpperCase();
  if (!sku) {
    const base = suggestSku(input.name);
    const taken = new Set((checked(await db.from("equipment").select("sku").like("sku", `${base}%`)) ?? []).map((r) => r.sku));
    sku = base;
    for (let i = 2; taken.has(sku); i++) sku = suggestSku(input.name, i);
  }
  const row: TablesInsert<"equipment"> = {
    sku, name: input.name, slug, category_id: input.categoryId, tracking_type: input.trackingType, unit: input.unit,
    short_description: input.shortDescription ?? null, description: input.description ?? null, brand: input.brand ?? null, model: input.model ?? null,
    replacement_value: Number(input.replacementValue), internal_daily_cost: num(input.internalDailyCost), weight_kg: input.weightKg ?? null, power_watts: input.powerWatts ?? null,
    requires_operator: input.requiresOperator, setup_minutes: input.setupMinutes, min_rental_days: input.minRentalDays, is_rentable: input.isRentable, is_featured: input.isFeatured,
    tags: input.tags, specifications: input.specifications,
  };
  const created = checkedRow(await db.from("equipment").insert(row).select("id").single());
  if (input.pricing) {
    const res = await db.from("equipment_pricing").insert({
      equipment_id: created.id, daily_price: Number(input.pricing.dailyPrice), weekend_price: num(input.pricing.weekendPrice), weekly_price: num(input.pricing.weeklyPrice),
      monthly_price: num(input.pricing.monthlyPrice), deposit_amount: Number(input.pricing.depositAmount), valid_from: tunisToday(),
    });
    if (res.error) {
      await db.from("equipment").delete().eq("id", created.id); // compensate: no half-created items
      checked(res);
    }
  }
  return getEquipment(db, created.id);
}

export async function updateEquipment(db: Db, id: string, input: z.output<typeof catalog.updateEquipment>) {
  const patch: TablesUpdate<"equipment"> = {};
  if (input.sku !== undefined) patch.sku = input.sku.toUpperCase();
  if (input.name !== undefined) patch.name = input.name;
  if (input.slug !== undefined) patch.slug = input.slug;
  if (input.categoryId !== undefined) patch.category_id = input.categoryId;
  if (input.trackingType !== undefined) {
    const [{ count: moves }] = await Promise.all([db.from("inventory_movements").select("id", { count: "exact", head: true }).eq("equipment_id", id)]);
    const current = checked(await db.from("equipment").select("tracking_type").eq("id", id).maybeSingle());
    if (current && current.tracking_type !== input.trackingType && (moves ?? 0) > 0) {
      throw errors.conflict("Tracking type cannot change once stock movements exist for this item");
    }
    patch.tracking_type = input.trackingType;
  }
  if (input.unit !== undefined) patch.unit = input.unit;
  if (input.shortDescription !== undefined) patch.short_description = input.shortDescription;
  if (input.description !== undefined) patch.description = input.description;
  if (input.brand !== undefined) patch.brand = input.brand;
  if (input.model !== undefined) patch.model = input.model;
  if (input.replacementValue !== undefined) patch.replacement_value = Number(input.replacementValue);
  if (input.internalDailyCost !== undefined) patch.internal_daily_cost = num(input.internalDailyCost);
  if (input.weightKg !== undefined) patch.weight_kg = input.weightKg;
  if (input.powerWatts !== undefined) patch.power_watts = input.powerWatts;
  if (input.requiresOperator !== undefined) patch.requires_operator = input.requiresOperator;
  if (input.setupMinutes !== undefined) patch.setup_minutes = input.setupMinutes;
  if (input.minRentalDays !== undefined) patch.min_rental_days = input.minRentalDays;
  if (input.isRentable !== undefined) patch.is_rentable = input.isRentable;
  if (input.isFeatured !== undefined) patch.is_featured = input.isFeatured;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (input.tags !== undefined) patch.tags = input.tags;
  if (input.specifications !== undefined) patch.specifications = input.specifications;
  const data = checked(await db.from("equipment").update(patch).eq("id", id).select("id").maybeSingle());
  if (!data) throw errors.notFound("Equipment", id);
  return getEquipment(db, id);
}

/* ───────────────────────── Pricing ───────────────────────── */

export async function listPricing(db: Db, equipmentId: string) {
  return checked(await db.from("equipment_pricing").select(PRICE_COLUMNS).eq("equipment_id", equipmentId).order("valid_from", { ascending: false }).order("created_at", { ascending: false })) ?? [];
}

export async function addPricing(db: Db, equipmentId: string, input: z.output<typeof catalog.createPricing>) {
  return checked(await db.from("equipment_pricing").insert({
    equipment_id: equipmentId, currency: input.currency, daily_price: Number(input.dailyPrice), weekend_price: num(input.weekendPrice), weekly_price: num(input.weeklyPrice),
    monthly_price: num(input.monthlyPrice), deposit_amount: Number(input.depositAmount), valid_from: input.validFrom, valid_to: input.validTo ?? null,
  }).select(PRICE_COLUMNS).single());
}

/** Authoritative rental price from `price_rental_line` (grid + price rules). */
export async function priceLine(db: Db, input: z.output<typeof catalog.priceLine>) {
  const rows = checked(await db.rpc("price_rental_line", {
    p_equipment_id: input.equipmentId, p_period: toTstzRange(input.startsAt, input.endsAt), p_quantity: input.quantity,
    p_customer_type: input.customerType, p_currency: input.currency,
  }));
  const r = rows?.[0];
  if (!r) throw errors.notFound("Pricing for equipment", input.equipmentId);
  const unit = Number(r.unit_period_price);
  return {
    equipmentId: r.equipment_id, days: r.days, quantity: input.quantity, currency: r.currency,
    basePeriodPrice: Number(r.base_period_price).toFixed(3), adjustmentPercent: Number(r.adjustment_percent),
    unitPeriodPrice: unit.toFixed(3), lineTotal: (unit * input.quantity).toFixed(3), depositPerUnit: Number(r.deposit_per_unit).toFixed(3),
  };
}

const RULE_COLUMNS = "id,name,rule_type,equipment_id,category_id,customer_type,min_quantity,min_days,valid_from,valid_to,percent_adjustment,priority,is_active,created_at,equipment:equipment(id,sku,name),category:equipment_categories(id,name)";

/** Rules for an item include its category rules and global rules (what price_rental_line considers). */
export async function listPriceRules(db: Db, q: z.output<typeof catalog.listPriceRulesQuery>) {
  let query = db.from("equipment_price_rules").select(RULE_COLUMNS).order("is_active", { ascending: false }).order("rule_type").order("priority");
  if (q.equipmentId) {
    const eq = checked(await db.from("equipment").select("category_id").eq("id", q.equipmentId).maybeSingle());
    const scopes = [`equipment_id.eq.${q.equipmentId}`, "and(equipment_id.is.null,category_id.is.null)"];
    if (eq?.category_id) scopes.push(`and(equipment_id.is.null,category_id.eq.${eq.category_id})`);
    query = query.or(scopes.join(","));
  } else if (q.categoryId) {
    query = query.eq("category_id", q.categoryId);
  }
  if (q.active) query = query.eq("is_active", q.active === "true");
  return checked(await query) ?? [];
}

export async function createPriceRule(db: Db, input: z.output<typeof catalog.createPriceRule>) {
  return checked(await db.from("equipment_price_rules").insert({
    name: input.name, rule_type: input.ruleType, equipment_id: input.equipmentId ?? null, category_id: input.categoryId ?? null, customer_type: input.customerType ?? null,
    min_quantity: input.minQuantity ?? null, min_days: input.minDays ?? null, valid_from: input.validFrom ?? null, valid_to: input.validTo ?? null,
    percent_adjustment: input.percentAdjustment, priority: input.priority, is_active: input.isActive,
  }).select(RULE_COLUMNS).single());
}

export async function updatePriceRule(db: Db, id: string, input: z.output<typeof catalog.updatePriceRule>) {
  const patch: TablesUpdate<"equipment_price_rules"> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.ruleType !== undefined) patch.rule_type = input.ruleType;
  if (input.equipmentId !== undefined) patch.equipment_id = input.equipmentId;
  if (input.categoryId !== undefined) patch.category_id = input.categoryId;
  if (input.customerType !== undefined) patch.customer_type = input.customerType;
  if (input.minQuantity !== undefined) patch.min_quantity = input.minQuantity;
  if (input.minDays !== undefined) patch.min_days = input.minDays;
  if (input.validFrom !== undefined) patch.valid_from = input.validFrom;
  if (input.validTo !== undefined) patch.valid_to = input.validTo;
  if (input.percentAdjustment !== undefined) patch.percent_adjustment = input.percentAdjustment;
  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  const data = checked(await db.from("equipment_price_rules").update(patch).eq("id", id).select(RULE_COLUMNS).maybeSingle());
  if (!data) throw errors.notFound("Price rule", id);
  return data;
}

/* ───────────────────────── Attributes ───────────────────────── */

export async function addAttribute(db: Db, equipmentId: string, input: z.output<typeof catalog.createAttribute>) {
  return checked(await db.from("equipment_attributes").insert({ equipment_id: equipmentId, name: input.name, value: input.value, unit: input.unit ?? null, sort_order: input.sortOrder }).select("*").single());
}

export async function updateAttribute(db: Db, equipmentId: string, attrId: string, input: z.output<typeof catalog.updateAttribute>) {
  const patch: TablesUpdate<"equipment_attributes"> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.value !== undefined) patch.value = input.value;
  if (input.unit !== undefined) patch.unit = input.unit;
  if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;
  const data = checked(await db.from("equipment_attributes").update(patch).eq("id", attrId).eq("equipment_id", equipmentId).select("*").maybeSingle());
  if (!data) throw errors.notFound("Attribute", attrId);
  return data;
}

export async function deleteAttribute(db: Db, equipmentId: string, attrId: string) {
  const data = checked(await db.from("equipment_attributes").delete().eq("id", attrId).eq("equipment_id", equipmentId).select("id"));
  if (!data?.length) throw errors.notFound("Attribute", attrId);
  return { deleted: true, id: attrId };
}

/* ───────────────────────── Images ───────────────────────── */

const IMAGE_COLUMNS = "id,equipment_id,storage_bucket,storage_path,alt_text,sort_order,is_primary,size_bytes,mime_type,created_at";

export async function listImages(db: Db, equipmentId: string) {
  const rows = checked(await db.from("equipment_images").select(IMAGE_COLUMNS).eq("equipment_id", equipmentId).order("is_primary", { ascending: false }).order("sort_order").order("created_at")) ?? [];
  const signed = await signPaths(db, rows.map((r) => r.storage_path));
  return rows.map((r) => ({ ...r, url: signed.get(r.storage_path) ?? null, expiresInSeconds: SIGNED_URL_SECONDS }));
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export async function uploadImage(db: Db, equipmentId: string, form: FormData) {
  const file = form.get("file");
  if (!file || typeof file === "string") throw errors.validation("Attach an image in the `file` field");
  const mime = file.type;
  if (!(catalog.IMAGE_MIME_TYPES as readonly string[]).includes(mime)) throw errors.validation("Only PNG, JPEG or WebP images are accepted");
  if (file.size > catalog.IMAGE_MAX_BYTES) throw errors.validation("Image is larger than 10 MB");
  if (file.size === 0) throw errors.validation("Image is empty");
  const eq = checked(await db.from("equipment").select("id").eq("id", equipmentId).maybeSingle());
  if (!eq) throw errors.notFound("Equipment", equipmentId);

  const altRaw = form.get("altText");
  const altText = typeof altRaw === "string" && altRaw.trim() ? altRaw.trim().slice(0, 200) : null;
  const existing = checked(await db.from("equipment_images").select("id,sort_order,is_primary").eq("equipment_id", equipmentId)) ?? [];
  const makePrimary = form.get("isPrimary") === "true" || existing.length === 0;

  const path = `${equipmentId}/${randomUUID()}.${EXT[mime]}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const up = await supabaseService().storage.from(IMAGE_BUCKET).upload(path, buffer, { contentType: mime, upsert: false });
  if (up.error) throw errors.internal(`Image upload failed: ${up.error.message}`);

  if (makePrimary && existing.some((i) => i.is_primary)) {
    checked(await db.from("equipment_images").update({ is_primary: false }).eq("equipment_id", equipmentId).eq("is_primary", true));
  }
  const ins = await db.from("equipment_images").insert({
    equipment_id: equipmentId, storage_bucket: IMAGE_BUCKET, storage_path: path, alt_text: altText, is_primary: makePrimary,
    sort_order: existing.reduce((m, i) => Math.max(m, i.sort_order + 1), 0), size_bytes: file.size, mime_type: mime,
  }).select(IMAGE_COLUMNS).single();
  if (ins.error) {
    await supabaseService().storage.from(IMAGE_BUCKET).remove([path]);
    checked(ins);
  }
  const signed = await signPaths(db, [path]);
  return { ...ins.data!, url: signed.get(path) ?? null, expiresInSeconds: SIGNED_URL_SECONDS };
}

export async function updateImage(db: Db, equipmentId: string, imageId: string, input: z.output<typeof catalog.updateImage>) {
  if (input.isPrimary) {
    checked(await db.from("equipment_images").update({ is_primary: false }).eq("equipment_id", equipmentId).eq("is_primary", true).neq("id", imageId));
  }
  const patch: TablesUpdate<"equipment_images"> = {};
  if (input.altText !== undefined) patch.alt_text = input.altText;
  if (input.isPrimary !== undefined) patch.is_primary = input.isPrimary;
  if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;
  const data = checked(await db.from("equipment_images").update(patch).eq("id", imageId).eq("equipment_id", equipmentId).select(IMAGE_COLUMNS).maybeSingle());
  if (!data) throw errors.notFound("Image", imageId);
  return data;
}

export async function deleteImage(db: Db, equipmentId: string, imageId: string) {
  const rows = checked(await db.from("equipment_images").delete().eq("id", imageId).eq("equipment_id", equipmentId).select("storage_bucket,storage_path,is_primary"));
  const row = rows?.[0];
  if (!row) throw errors.notFound("Image", imageId);
  await supabaseService().storage.from(row.storage_bucket).remove([row.storage_path]);
  if (row.is_primary) {
    // Promote the next image so the catalog keeps a thumbnail.
    const next = checked(await db.from("equipment_images").select("id").eq("equipment_id", equipmentId).order("sort_order").limit(1));
    if (next?.[0]) checked(await db.from("equipment_images").update({ is_primary: true }).eq("id", next[0].id));
  }
  return { deleted: true, id: imageId };
}

/* ───────────────────────── Availability ───────────────────────── */

export async function defaultWarehouseId(db: Db, equipmentId?: string): Promise<string | null> {
  const def = checked(await db.from("warehouses").select("id").eq("is_default", true).maybeSingle());
  if (def) return def.id;
  if (equipmentId) {
    const b = checked(await db.from("inventory_balances").select("warehouse_id").eq("equipment_id", equipmentId).order("quantity_total", { ascending: false }).limit(1));
    if (b?.[0]) return b[0].warehouse_id;
  }
  const any = checked(await db.from("warehouses").select("id").eq("is_active", true).order("code").limit(1));
  return any?.[0]?.id ?? null;
}

export async function availabilityCalendar(db: Db, equipmentId: string, from: string, to: string, warehouseId?: string) {
  const wh = warehouseId ?? (await defaultWarehouseId(db, equipmentId));
  if (!wh) throw errors.validation("No warehouse configured");
  const days = checked(await db.rpc("availability_calendar", { p_equipment_id: equipmentId, p_warehouse_id: wh, p_from: from, p_to: to })) ?? [];
  return { equipmentId, warehouseId: wh, from, to, days };
}

/** Calendar + active reservations overlapping the range (labelled with their source documents). */
export async function equipmentAvailability(db: Db, equipmentId: string, q: z.output<typeof catalog.availabilityRangeQuery>) {
  const cal = await availabilityCalendar(db, equipmentId, q.from, q.to, q.warehouseId);
  const range = toTstzRange(tunisDayStartUtc(q.from), tunisDayEndUtc(q.to));
  const res = await db.from("inventory_reservations")
    .select("id,quantity,period,status,source_type,source_id,asset_id,expires_at,notes,asset:inventory_assets(asset_tag)")
    .eq("equipment_id", equipmentId).eq("warehouse_id", cal.warehouseId).in("status", ["HELD", "CONFIRMED", "FULFILLED"])
    .overlaps("period", range).order("period").limit(500);
  const reservations = (res.data ?? []).map((r) => {
    const p = parseTstzRange(r.period as string);
    return { ...r, starts_at: p?.start ?? null, ends_at: p?.end ?? null };
  });
  const labels = await sourceLabels(db, reservations, equipmentId);
  return { ...cal, reservations: reservations.map((r) => ({ ...r, source_label: labels.get(r.source_id) ?? null })), reservationsVisible: !res.error };
}

async function sourceLabels(db: Db, rows: { source_type: string; source_id: string }[], equipmentId: string) {
  const out = new Map<string, { label: string; href: string | null }>();
  const ids = (t: string) => [...new Set(rows.filter((r) => r.source_type === t).map((r) => r.source_id))];
  const [orders, projects, maint] = [ids("RENTAL_ORDER"), ids("EVENT_PROJECT"), ids("MAINTENANCE")];
  const tasks: Promise<void>[] = [];
  if (orders.length) tasks.push((async () => { const { data } = await db.from("rental_orders").select("id,order_number").in("id", orders); for (const o of data ?? []) out.set(o.id, { label: o.order_number, href: `/rental/orders/${o.id}` }); })());
  if (projects.length) tasks.push((async () => { const { data } = await db.from("event_projects").select("id,project_number,title").in("id", projects); for (const p of data ?? []) out.set(p.id, { label: `${p.project_number} · ${p.title}`, href: `/events/projects/${p.id}` }); })());
  if (maint.length) tasks.push((async () => { const { data } = await db.from("equipment_maintenance_records").select("id,kind").in("id", maint); for (const m of data ?? []) out.set(m.id, { label: `Maintenance (${m.kind.toLowerCase()})`, href: `/operations/maintenance?equipmentId=${equipmentId}` }); })());
  await Promise.all(tasks);
  return out;
}

export async function checkAvailability(db: Db, input: z.output<typeof catalog.checkAvailability>) {
  const rows = checked(await db.rpc("check_availability_many", { p_items: input.items as never, p_exclude_source_id: input.excludeSourceId }));
  return { allAvailable: (rows ?? []).every((r) => r.is_available), items: rows ?? [] };
}
