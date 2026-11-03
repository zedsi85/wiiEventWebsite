import { z } from "zod";
import { catalog, idParam, uuid } from "@wiievent/validation";
import { errors } from "@wiievent/shared/errors";
import { defineRoute } from "@/server/http/route";
import { hasPermission } from "@/server/auth/session";
import * as svc from "./service";
import { listMovements } from "../inventory/service";

const catTags = ["catalog: categories"];
const eqTags = ["catalog: equipment"];
const priceTags = ["catalog: pricing"];
const availTags = ["availability"];
const READ = "catalog.equipment.read";
const WRITE = "catalog.equipment.write";
const PRICING = "catalog.pricing.write";

const imageParams = z.object({ id: uuid, imageId: uuid });
const attrParams = z.object({ id: uuid, attrId: uuid });

/* ───────────── Categories ───────────── */

export const listCategories = defineRoute({
  method: "GET", path: "/api/v1/categories", summary: "List equipment categories (flat; build the tree from parent_id)", tags: catTags, permission: READ, query: catalog.listCategoriesQuery,
  handler: ({ db, query }) => svc.listCategories(db, query),
});
export const createCategory = defineRoute({
  method: "POST", path: "/api/v1/categories", summary: "Create a category", tags: catTags, permission: WRITE, body: catalog.createCategory, idempotent: true,
  audit: { action: "category.create", entityType: "equipment_category" },
  handler: ({ db, body }) => svc.createCategory(db, body),
});
export const updateCategory = defineRoute({
  method: "PATCH", path: "/api/v1/categories/{id}", summary: "Update / move / (de)activate a category", tags: catTags, permission: WRITE, params: idParam, body: catalog.updateCategory,
  audit: { action: "category.update", entityType: "equipment_category" },
  handler: ({ db, params, body }) => svc.updateCategory(db, params.id, body),
});
export const deleteCategory = defineRoute({
  method: "DELETE", path: "/api/v1/categories/{id}", summary: "Delete an empty category (409 when it still has equipment or children)", tags: catTags, permission: WRITE, params: idParam,
  audit: { action: "category.delete", entityType: "equipment_category" },
  handler: ({ db, params }) => svc.deleteCategory(db, params.id),
});

/* ───────────── Equipment ───────────── */

export const listEquipment = defineRoute({
  method: "GET", path: "/api/v1/equipment", summary: "List / search equipment (pickers use q, active, categoryId, trackingType)", tags: eqTags, permission: READ, query: catalog.listEquipmentQuery,
  description: "Each row includes category, tracking_type, current_price / daily_price (current TND grid), stock totals and a 10-minute thumbnail URL.",
  handler: ({ db, query }) => svc.listEquipment(db, query),
});
export const createEquipment = defineRoute({
  method: "POST", path: "/api/v1/equipment", summary: "Create equipment (optionally with its initial price grid)", tags: eqTags, permission: WRITE, body: catalog.createEquipment, idempotent: true,
  audit: { action: "equipment.create", entityType: "equipment" },
  handler: ({ db, body, actor }) => {
    if (body.pricing && !hasPermission(actor, PRICING)) throw errors.forbidden("Initial pricing requires catalog.pricing.write", { required: [PRICING] });
    return svc.createEquipment(db, body);
  },
});
export const getEquipment = defineRoute({
  method: "GET", path: "/api/v1/equipment/{id}", summary: "Equipment with category, attributes and pricing history", tags: eqTags, permission: READ, params: idParam,
  handler: ({ db, params }) => svc.getEquipment(db, params.id),
});
export const updateEquipment = defineRoute({
  method: "PATCH", path: "/api/v1/equipment/{id}", summary: "Update equipment", tags: eqTags, permission: WRITE, params: idParam, body: catalog.updateEquipment,
  audit: { action: "equipment.update", entityType: "equipment" },
  handler: ({ db, params, body }) => svc.updateEquipment(db, params.id, body),
});

export const listPricing = defineRoute({
  method: "GET", path: "/api/v1/equipment/{id}/pricing", summary: "Price grid history", tags: priceTags, permission: READ, params: idParam,
  handler: ({ db, params }) => svc.listPricing(db, params.id),
});
export const addPricing = defineRoute({
  method: "POST", path: "/api/v1/equipment/{id}/pricing", summary: "Add a price grid row valid from a date", tags: priceTags, permission: PRICING, params: idParam, body: catalog.createPricing, idempotent: true,
  audit: { action: "equipment.pricing.create", entityType: "equipment" },
  handler: ({ db, params, body }) => svc.addPricing(db, params.id, body),
});

export const equipmentAvailability = defineRoute({
  method: "GET", path: "/api/v1/equipment/{id}/availability", summary: "Day-by-day availability and reservations in a date range", tags: availTags,
  permission: [READ, "inventory.reservations.read", "inventory.stock.read"], params: idParam, query: catalog.availabilityRangeQuery,
  handler: ({ db, params, query }) => svc.equipmentAvailability(db, params.id, query),
});
export const equipmentMovements = defineRoute({
  method: "GET", path: "/api/v1/equipment/{id}/movements", summary: "Stock ledger for one equipment item", tags: eqTags, permission: "inventory.stock.read", params: idParam,
  query: catalog.listEquipmentMovementsQuery,
  handler: ({ db, params, query }) => listMovements(db, { ...query, equipmentId: params.id, format: "json" }),
});

export const listImages = defineRoute({
  method: "GET", path: "/api/v1/equipment/{id}/images", summary: "Images with 10-minute signed URLs", tags: eqTags, permission: READ, params: idParam,
  handler: ({ db, params }) => svc.listImages(db, params.id),
});
export const uploadImage = defineRoute({
  method: "POST", path: "/api/v1/equipment/{id}/images", summary: "Upload an image (multipart: file, altText?, isPrimary?) — PNG/JPEG/WebP ≤ 10 MB", tags: eqTags, permission: WRITE, params: idParam,
  audit: { action: "equipment.image.upload", entityType: "equipment" },
  handler: async ({ db, params, req }) => {
    let form: FormData;
    try { form = await req.formData(); } catch { throw errors.validation("Expected multipart/form-data"); }
    return svc.uploadImage(db, params.id, form);
  },
});
export const updateImage = defineRoute({
  method: "PATCH", path: "/api/v1/equipment/{id}/images/{imageId}", summary: "Update alt text / order / primary flag", tags: eqTags, permission: WRITE, params: imageParams, body: catalog.updateImage,
  audit: { action: "equipment.image.update", entityType: "equipment" },
  handler: ({ db, params, body }) => svc.updateImage(db, params.id, params.imageId, body),
});
export const deleteImage = defineRoute({
  method: "DELETE", path: "/api/v1/equipment/{id}/images/{imageId}", summary: "Delete an image (row and stored file)", tags: eqTags, permission: WRITE, params: imageParams,
  audit: { action: "equipment.image.delete", entityType: "equipment" },
  handler: ({ db, params }) => svc.deleteImage(db, params.id, params.imageId),
});

export const addAttribute = defineRoute({
  method: "POST", path: "/api/v1/equipment/{id}/attributes", summary: "Add an attribute", tags: eqTags, permission: WRITE, params: idParam, body: catalog.createAttribute,
  audit: { action: "equipment.attribute.create", entityType: "equipment" },
  handler: ({ db, params, body }) => svc.addAttribute(db, params.id, body),
});
export const updateAttribute = defineRoute({
  method: "PATCH", path: "/api/v1/equipment/{id}/attributes/{attrId}", summary: "Update an attribute", tags: eqTags, permission: WRITE, params: attrParams, body: catalog.updateAttribute,
  audit: { action: "equipment.attribute.update", entityType: "equipment" },
  handler: ({ db, params, body }) => svc.updateAttribute(db, params.id, params.attrId, body),
});
export const deleteAttribute = defineRoute({
  method: "DELETE", path: "/api/v1/equipment/{id}/attributes/{attrId}", summary: "Delete an attribute", tags: eqTags, permission: WRITE, params: attrParams,
  audit: { action: "equipment.attribute.delete", entityType: "equipment" },
  handler: ({ db, params }) => svc.deleteAttribute(db, params.id, params.attrId),
});

/* ───────────── Pricing engine & rules ───────────── */

export const priceLine = defineRoute({
  method: "POST", path: "/api/v1/catalog/price", summary: "Price a rental line with price_rental_line (grid + rules)", tags: priceTags, permission: READ, body: catalog.priceLine,
  handler: ({ db, body }) => svc.priceLine(db, body),
});
export const listPriceRules = defineRoute({
  method: "GET", path: "/api/v1/catalog/price-rules", summary: "Price rules (with equipmentId: rules that can apply to that item)", tags: priceTags, permission: READ, query: catalog.listPriceRulesQuery,
  handler: ({ db, query }) => svc.listPriceRules(db, query),
});
export const createPriceRule = defineRoute({
  method: "POST", path: "/api/v1/catalog/price-rules", summary: "Create a price rule", tags: priceTags, permission: PRICING, body: catalog.createPriceRule, idempotent: true,
  audit: { action: "price_rule.create", entityType: "equipment_price_rule" },
  handler: ({ db, body }) => svc.createPriceRule(db, body),
});
export const updatePriceRule = defineRoute({
  method: "PATCH", path: "/api/v1/catalog/price-rules/{id}", summary: "Update or toggle a price rule", tags: priceTags, permission: PRICING, params: idParam, body: catalog.updatePriceRule,
  audit: { action: "price_rule.update", entityType: "equipment_price_rule" },
  handler: ({ db, params, body }) => svc.updatePriceRule(db, params.id, body),
});

/* ───────────── Availability ───────────── */

export const checkAvailability = defineRoute({
  method: "POST", path: "/api/v1/availability", summary: "Check availability of several lines (check_availability_many)", tags: availTags,
  permission: [READ, "inventory.reservations.read", "inventory.stock.read"], body: catalog.checkAvailability,
  handler: ({ db, body }) => svc.checkAvailability(db, body),
});
export const availabilityCalendar = defineRoute({
  method: "GET", path: "/api/v1/availability", summary: "Day-by-day availability calendar for one item (availability_calendar)", tags: availTags,
  permission: [READ, "inventory.reservations.read", "inventory.stock.read"], query: catalog.calendarQuery,
  handler: ({ db, query }) => svc.availabilityCalendar(db, query.equipmentId, query.from, query.to, query.warehouseId),
});
