/**
 * Public website API (`/api/v1/public/*`). Unauthenticated, rate-limited, CORS-restricted.
 * The API accepts ids, quantities and dates only — prices always come from the database.
 */
import { z } from "zod";
import { CUSTOMER_TYPES, EVENT_TYPES } from "@wiievent/shared/enums";
import { email, isoDate, isoDateTime, moneyNonNegative, phone, slug, uuid } from "./common";

export const PUBLIC_MAX_PAGE_SIZE = 48;
export const MAX_RENTAL_DAYS = 120;
export const MAX_CART_ITEMS = 40;

const optText = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

/* ───────────────────────── Catalog ───────────────────────── */

export const catalogQuery = z.object({
  category: slug.optional(),
  q: z.string().trim().max(120).optional().transform((v) => (v ? v : undefined)),
  featured: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(PUBLIC_MAX_PAGE_SIZE).default(12),
});
export type CatalogQuery = z.output<typeof catalogQuery>;

export const slugParam = z.object({ slug });
export const imageParam = z.object({ id: uuid });

export const publicPricing = z.object({
  currency: z.string(),
  daily: z.string(),
  weekend: z.string().nullable(),
  weekly: z.string().nullable(),
  deposit: z.string(),
});

export const publicImage = z.object({ url: z.string().nullable(), alt: z.string().nullable() });

export const publicCategory = z.object({ id: uuid, name: z.string(), slug: z.string(), icon: z.string().nullable(), count: z.number() });

export const publicEquipmentSummary = z.object({
  id: uuid,
  slug: z.string(),
  name: z.string(),
  shortDescription: z.string().nullable(),
  category: z.object({ id: uuid, name: z.string(), slug: z.string() }),
  trackingType: z.enum(["SERIALIZED", "BULK"]),
  requiresOperator: z.boolean(),
  unit: z.string(),
  minRentalDays: z.number(),
  isFeatured: z.boolean(),
  pricing: publicPricing.nullable(),
  image: publicImage.nullable(),
});

export const catalogResponse = z.object({
  data: z.array(publicEquipmentSummary),
  categories: z.array(publicCategory),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  totalPages: z.number(),
});

export const publicEquipmentDetail = publicEquipmentSummary.extend({
  description: z.string().nullable(),
  brand: z.string().nullable(),
  model: z.string().nullable(),
  setupMinutes: z.number(),
  attributes: z.array(z.object({ name: z.string(), value: z.string(), unit: z.string().nullable() })),
  images: z.array(publicImage),
});

/* ───────────────────────── Availability & quote ───────────────────────── */

export const cartItem = z.object({
  equipmentId: uuid,
  quantity: z.coerce.number().int().min(1).max(10_000),
});

const periodShape = { startsAt: isoDateTime, endsAt: isoDateTime };

/** Shared refinements for any body that carries a rental period + items. */
function refinePeriodAndItems(v: { startsAt: string; endsAt: string; items: { equipmentId: string }[] }, ctx: z.RefinementCtx) {
  const s = new Date(v.startsAt).getTime();
  const e = new Date(v.endsAt).getTime();
  if (!(e > s)) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "endsAt must be after startsAt" });
  else if (e - s > MAX_RENTAL_DAYS * 86_400_000) ctx.addIssue({ code: "custom", path: ["endsAt"], message: `Rental period cannot exceed ${MAX_RENTAL_DAYS} days` });
  if (e <= Date.now()) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "The rental period must be in the future" });
  const seen = new Set<string>();
  v.items.forEach((it, i) => {
    if (seen.has(it.equipmentId)) ctx.addIssue({ code: "custom", path: ["items", i, "equipmentId"], message: "Each equipment may appear only once" });
    seen.add(it.equipmentId);
  });
}

export const availabilityRequest = z
  .object({ ...periodShape, items: z.array(cartItem).min(1).max(MAX_CART_ITEMS) })
  .superRefine(refinePeriodAndItems);
export type AvailabilityRequest = z.output<typeof availabilityRequest>;

export const availabilityResponse = z.object({
  allAvailable: z.boolean(),
  items: z.array(z.object({ equipmentId: uuid, requested: z.number(), available: z.boolean(), maxQuantity: z.number().optional() })),
});

export const quoteRequest = z
  .object({ ...periodShape, items: z.array(cartItem).min(1).max(MAX_CART_ITEMS), customerType: z.enum(CUSTOMER_TYPES).optional() })
  .superRefine(refinePeriodAndItems);
export type QuoteRequest = z.output<typeof quoteRequest>;

export const quoteLine = z.object({
  equipmentId: uuid,
  name: z.string(),
  quantity: z.number(),
  days: z.number(),
  minRentalDays: z.number(),
  meetsMinimum: z.boolean(),
  unitPeriodPrice: z.string(),
  lineTotal: z.string(),
  depositPerUnit: z.string(),
  depositTotal: z.string(),
});

export const quoteResponse = z.object({
  currency: z.string(),
  days: z.number(),
  lines: z.array(quoteLine),
  subtotal: z.string(),
  vatRatePercent: z.string(),
  vatAmount: z.string(),
  total: z.string(),
  depositTotal: z.string(),
});

/* ───────────────────────── Submissions ───────────────────────── */

/** Honeypot: a hidden field real visitors never fill. Any value means a bot. */
export const honeypot = z.string().max(0, "Spam check failed").optional();
/** Explicit consent to be contacted / data processing. */
export const consent = z.literal(true, { error: "Consent is required" });

export const contact = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  email,
  phone,
  company: optText(160),
  customerType: z.enum(CUSTOMER_TYPES).optional(),
});
export type Contact = z.output<typeof contact>;

export const deliveryAddress = z.object({
  line1: z.string().trim().min(3).max(200),
  line2: optText(200),
  city: z.string().trim().min(2).max(100),
  postalCode: optText(20),
  country: z.string().trim().length(2).toUpperCase().default("TN"),
});

export const rentalRequest = z
  .object({
    kind: z.enum(["BOOKING", "QUOTATION"]).default("BOOKING"),
    contact,
    ...periodShape,
    deliveryRequired: z.boolean().default(false),
    deliveryAddress: deliveryAddress.optional(),
    venueName: optText(200),
    eventType: optText(80),
    notes: optText(4000),
    items: z.array(cartItem).min(1).max(MAX_CART_ITEMS),
    idempotencyKey: uuid,
    website: honeypot,
    consent,
  })
  .superRefine((v, ctx) => {
    refinePeriodAndItems(v, ctx);
    if (v.deliveryRequired && !v.deliveryAddress) ctx.addIssue({ code: "custom", path: ["deliveryAddress"], message: "A delivery address is required for delivery" });
  });
export type RentalRequestInput = z.input<typeof rentalRequest>;
export type RentalRequest = z.output<typeof rentalRequest>;

export const rentalRequestResponse = z.object({
  requestNumber: z.string(),
  kind: z.enum(["BOOKING", "QUOTATION"]),
  status: z.string(),
  estimatedSubtotal: z.string(),
  estimatedTotal: z.string(),
  currency: z.string(),
});

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

export const eventBrief = z
  .object({
    contact,
    title: z.string().trim().min(3, "Give your event a short title").max(160),
    eventType: z.enum(EVENT_TYPES).default("OTHER"),
    eventDate: isoDate.optional(),
    eventEndDate: isoDate.optional(),
    startTime: timeOfDay.optional(),
    durationHours: z.coerce.number().min(0.5).max(240).optional(),
    locationName: optText(200),
    city: optText(100),
    venueNeeded: z.boolean().default(false),
    expectedAttendees: z.coerce.number().int().min(1).max(200_000).optional(),
    objectives: optText(4000),
    creativeDirection: optText(4000),
    technicalRequirements: optText(4000),
    soundRequirements: optText(2000),
    lightingRequirements: optText(2000),
    ledRequirements: optText(2000),
    stageRequirements: optText(2000),
    furnitureRequirements: optText(2000),
    cateringRequirements: optText(2000),
    entertainmentRequirements: optText(2000),
    estimatedBudget: moneyNonNegative.optional(),
    notes: optText(4000),
    idempotencyKey: uuid,
    website: honeypot,
    consent,
  })
  .superRefine((v, ctx) => {
    if (v.eventDate && v.eventEndDate && v.eventEndDate < v.eventDate) ctx.addIssue({ code: "custom", path: ["eventEndDate"], message: "End date must be on or after the event date" });
    if (v.eventEndDate && !v.eventDate) ctx.addIssue({ code: "custom", path: ["eventDate"], message: "Set the event date first" });
  });
export type EventBriefInput = z.input<typeof eventBrief>;
export type EventBrief = z.output<typeof eventBrief>;

export const eventBriefResponse = z.object({ briefNumber: z.string(), status: z.string() });

export const publicConfigResponse = z.record(z.string(), z.unknown());
