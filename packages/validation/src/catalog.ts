import { z } from "zod";
import { CUSTOMER_TYPES, TRACKING_TYPES } from "@wiievent/shared/enums";
import { currencyCode, isoDate, isoDateTime, moneyNonNegative, nonEmpty, pageQuery, slug, uuid } from "./common";

export const PRICE_RULE_TYPES = ["VOLUME_DISCOUNT", "DURATION_DISCOUNT", "SEASONAL_ADJUSTMENT", "CUSTOMER_TYPE_DISCOUNT"] as const;

export const trackingType = z.enum(TRACKING_TYPES);
export const priceRuleType = z.enum(PRICE_RULE_TYPES);
export const customerType = z.enum(CUSTOMER_TYPES);
const boolString = z.enum(["true", "false"]);
const optText = (max: number) => z.string().trim().max(max).nullable().optional();
const optMoney = moneyNonNegative.nullable().optional();

/* ───────────── Categories ───────────── */

export const listCategoriesQuery = z.object({
  q: z.string().trim().max(120).optional(),
  active: boolString.optional(),
  parentId: uuid.optional(),
});

export const createCategory = z.object({
  name: nonEmpty.max(120),
  slug: slug.optional(),
  parentId: uuid.nullable().optional(),
  description: optText(2000),
  icon: optText(60),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
  isActive: z.boolean().default(true),
  defaultInternalCostPercent: z.coerce.number().min(0).max(100).nullable().optional(),
});
export const updateCategory = z.object({
  name: nonEmpty.max(120).optional(),
  slug: slug.optional(),
  parentId: uuid.nullable().optional(),
  description: optText(2000),
  icon: optText(60),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
  isActive: z.boolean().optional(),
  defaultInternalCostPercent: z.coerce.number().min(0).max(100).nullable().optional(),
});

/* ───────────── Equipment ───────────── */

export const listEquipmentQuery = pageQuery.extend({
  categoryId: uuid.optional(),
  trackingType: trackingType.optional(),
  active: boolString.optional(),
  featured: boolString.optional(),
});

export const pricingInput = z.object({
  dailyPrice: moneyNonNegative,
  weekendPrice: optMoney,
  weeklyPrice: optMoney,
  monthlyPrice: optMoney,
  depositAmount: moneyNonNegative.default("0"),
});

export const specifications = z.record(z.string().trim().min(1).max(80), z.string().trim().max(500));

export const createEquipment = z.object({
  sku: z.string().trim().min(2).max(40).regex(/^[A-Z0-9][A-Z0-9-]*$/i, "Use letters, digits and hyphens").optional(),
  name: nonEmpty.max(160),
  slug: slug.optional(),
  categoryId: uuid,
  trackingType: trackingType.default("BULK"),
  unit: z.string().trim().min(1).max(30).default("piece"),
  shortDescription: optText(300),
  description: z.string().trim().max(20_000).nullable().optional(),
  brand: optText(80),
  model: optText(80),
  replacementValue: moneyNonNegative.default("0"),
  internalDailyCost: optMoney,
  weightKg: z.coerce.number().min(0).max(100_000).nullable().optional(),
  powerWatts: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  requiresOperator: z.boolean().default(false),
  setupMinutes: z.coerce.number().int().min(0).max(10_000).default(0),
  minRentalDays: z.coerce.number().int().min(1).max(365).default(1),
  isRentable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  specifications: specifications.default({}),
  pricing: pricingInput.optional(),
});

export const updateEquipment = z.object({
  sku: z.string().trim().min(2).max(40).regex(/^[A-Z0-9][A-Z0-9-]*$/i, "Use letters, digits and hyphens").optional(),
  name: nonEmpty.max(160).optional(),
  slug: slug.optional(),
  categoryId: uuid.optional(),
  trackingType: trackingType.optional(),
  unit: z.string().trim().min(1).max(30).optional(),
  shortDescription: optText(300),
  description: z.string().trim().max(20_000).nullable().optional(),
  brand: optText(80),
  model: optText(80),
  replacementValue: moneyNonNegative.optional(),
  internalDailyCost: optMoney,
  weightKg: z.coerce.number().min(0).max(100_000).nullable().optional(),
  powerWatts: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  requiresOperator: z.boolean().optional(),
  setupMinutes: z.coerce.number().int().min(0).max(10_000).optional(),
  minRentalDays: z.coerce.number().int().min(1).max(365).optional(),
  isRentable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  specifications: specifications.optional(),
});

/* ───────────── Pricing ───────────── */

export const createPricing = pricingInput.extend({
  currency: currencyCode,
  validFrom: isoDate,
  validTo: isoDate.nullable().optional(),
}).refine((p) => !p.validTo || p.validTo >= p.validFrom, { message: "validTo must be on or after validFrom", path: ["validTo"] });

export const priceLine = z.object({
  equipmentId: uuid,
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  quantity: z.coerce.number().int().min(1).max(100_000).default(1),
  customerType: customerType.optional(),
  currency: currencyCode,
}).refine((p) => new Date(p.endsAt) > new Date(p.startsAt), { message: "endsAt must be after startsAt", path: ["endsAt"] });

export const listPriceRulesQuery = z.object({
  equipmentId: uuid.optional(),
  categoryId: uuid.optional(),
  active: boolString.optional(),
});

const priceRuleFields = {
  name: nonEmpty.max(160),
  ruleType: priceRuleType,
  equipmentId: uuid.nullable().optional(),
  categoryId: uuid.nullable().optional(),
  customerType: customerType.nullable().optional(),
  minQuantity: z.coerce.number().int().min(1).nullable().optional(),
  minDays: z.coerce.number().int().min(1).nullable().optional(),
  validFrom: isoDate.nullable().optional(),
  validTo: isoDate.nullable().optional(),
  percentAdjustment: z.coerce.number().min(-100).max(500),
  priority: z.coerce.number().int().min(0).max(10_000).default(100),
  isActive: z.boolean().default(true),
};
export const createPriceRule = z.object(priceRuleFields)
  .refine((r) => !(r.equipmentId && r.categoryId), { message: "Scope a rule to an equipment item or a category, not both", path: ["categoryId"] })
  .refine((r) => !r.validFrom || !r.validTo || r.validTo >= r.validFrom, { message: "validTo must be on or after validFrom", path: ["validTo"] });
export const updatePriceRule = z.object({
  ...priceRuleFields,
  name: priceRuleFields.name.optional(),
  ruleType: priceRuleType.optional(),
  percentAdjustment: priceRuleFields.percentAdjustment.optional(),
  priority: z.coerce.number().int().min(0).max(10_000).optional(),
  isActive: z.boolean().optional(),
});

/* ───────────── Attributes & images ───────────── */

export const createAttribute = z.object({
  name: nonEmpty.max(80),
  value: nonEmpty.max(500),
  unit: optText(30),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
});
export const updateAttribute = z.object({
  name: nonEmpty.max(80).optional(),
  value: nonEmpty.max(500).optional(),
  unit: optText(30),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});

export const IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
/** The hosting platform rejects request bodies over 4.5 MB, so anything larger never reaches the API. The admin resizes photos before upload. */
export const IMAGE_MAX_BYTES = 4 * 1024 * 1024;
export const updateImage = z.object({
  altText: optText(200),
  isPrimary: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});

/* ───────────── Availability ───────────── */

export const availabilityRangeQuery = z.object({
  from: isoDate,
  to: isoDate,
  warehouseId: uuid.optional(),
}).refine((r) => r.to >= r.from, { message: "to must be on or after from", path: ["to"] });

export const calendarQuery = z.object({
  equipmentId: uuid,
  warehouseId: uuid.optional(),
  from: isoDate,
  to: isoDate,
}).refine((r) => r.to >= r.from, { message: "to must be on or after from", path: ["to"] });

export const availabilityItem = z.object({
  equipmentId: uuid,
  warehouseId: uuid.optional(),
  quantity: z.coerce.number().int().min(1).max(100_000),
  startsAt: isoDateTime,
  endsAt: isoDateTime,
}).refine((p) => new Date(p.endsAt) > new Date(p.startsAt), { message: "endsAt must be after startsAt", path: ["endsAt"] });

export const checkAvailability = z.object({
  items: z.array(availabilityItem).min(1).max(200),
  excludeSourceId: uuid.optional(),
});

export const listEquipmentMovementsQuery = pageQuery.extend({ warehouseId: uuid.optional() });
