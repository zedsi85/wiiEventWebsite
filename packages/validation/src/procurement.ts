import { z } from "zod";
import { PROPOSAL_ITEM_CATEGORIES, PURCHASE_ORDER_STATUSES } from "@wiievent/shared/enums";
import { email, isoDate, isoDateTime, longText, moneyNonNegative, nonEmpty, pageQuery, percent, phone, uuid, patchOf } from "./common";

export const purchaseOrderStatus = z.enum(PURCHASE_ORDER_STATUSES);
export const itemCategory = z.enum(PROPOSAL_ITEM_CATEGORIES);

const optText = (max: number) => z.string().trim().max(max).nullish();
const bool = z.enum(["true", "false"]);

/** Postal address stored as jsonb (suppliers, purchase orders, deliveries). */
export const postalAddress = z.object({
  line1: z.string().trim().max(200).optional(),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(2).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const childParams = z.object({ id: uuid, childId: uuid });

/* ───────── Suppliers ───────── */

export const listSuppliersQuery = pageQuery.extend({ category: z.string().trim().max(60).optional(), preferred: bool.optional(), active: bool.optional() });

export const createSupplier = z.object({
  name: nonEmpty.max(160),
  legalName: optText(200),
  taxId: optText(40),
  category: optText(60),
  email: email.nullish(),
  phone: phone.nullish(),
  website: z.string().trim().url().max(200).nullish(),
  address: postalAddress.nullish(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
  currency: z.string().trim().length(3).toUpperCase().default("TND"),
  rating: z.coerce.number().min(0).max(5).nullish(),
  isPreferred: z.boolean().default(false),
  notes: longText.nullish(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});
export const updateSupplier = patchOf(createSupplier).extend({ isActive: z.boolean().optional() });

export const createSupplierContact = z.object({
  firstName: nonEmpty.max(80),
  lastName: z.string().trim().max(80).default(""),
  jobTitle: optText(120),
  email: email.nullish(),
  phone: phone.nullish(),
  isPrimary: z.boolean().default(false),
  notes: optText(1000),
});
export const updateSupplierContact = patchOf(createSupplierContact);

export const createSupplierService = z.object({
  category: itemCategory.default("SUPPLIER"),
  name: nonEmpty.max(160),
  description: optText(2000),
  isActive: z.boolean().default(true),
});
export const updateSupplierService = patchOf(createSupplierService);

export const createRateCard = z.object({
  serviceId: uuid.nullish(),
  name: nonEmpty.max(160),
  unit: z.string().trim().min(1).max(30).default("unit"),
  unitCost: moneyNonNegative,
  currency: z.string().trim().length(3).toUpperCase().default("TND"),
  minQuantity: z.coerce.number().min(0).nullish(),
  validFrom: isoDate.optional(),
  validTo: isoDate.nullish(),
  isActive: z.boolean().default(true),
  notes: optText(1000),
});
export const updateRateCard = patchOf(createRateCard);

/* ───────── Purchase orders ───────── */

export const listPurchaseOrdersQuery = pageQuery.extend({
  status: purchaseOrderStatus.optional(),
  supplierId: uuid.optional(),
  projectId: uuid.optional(),
  orderId: uuid.optional(),
});

const quantity = z.coerce.number().gt(0, "Quantity must be positive").max(1_000_000_000);

export const createPurchaseOrderItem = z.object({
  rateCardId: uuid.nullish(),
  description: nonEmpty.max(500),
  category: itemCategory.default("SUPPLIER"),
  quantity,
  unit: z.string().trim().min(1).max(30).default("unit"),
  unitCost: moneyNonNegative,
  discountPercent: percent.default(0),
  discountAmount: moneyNonNegative.default("0"),
  taxRateId: uuid.nullish(),
  budgetItemId: uuid.nullish(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});
export const updatePurchaseOrderItem = patchOf(createPurchaseOrderItem);

export const createPurchaseOrder = z
  .object({
    supplierId: uuid.optional(),
    /** Build the PO from an event supplier requirement (create_purchase_order_from_requirement). */
    requirementId: uuid.optional(),
    eventProjectId: uuid.nullish(),
    rentalOrderId: uuid.nullish(),
    expectedDeliveryAt: isoDateTime.nullish(),
    deliveryAddress: postalAddress.nullish(),
    paymentTerms: optText(500),
    notes: optText(4000),
    internalNotes: optText(4000),
    items: z.array(createPurchaseOrderItem).max(200).default([]),
  })
  .refine((v) => Boolean(v.supplierId || v.requirementId), { message: "Choose a supplier", path: ["supplierId"] });

export const updatePurchaseOrder = z.object({
  supplierId: uuid.optional(),
  eventProjectId: uuid.nullish(),
  rentalOrderId: uuid.nullish(),
  expectedDeliveryAt: isoDateTime.nullish(),
  deliveryAddress: postalAddress.nullish(),
  paymentTerms: optText(500),
  notes: optText(4000),
  internalNotes: optText(4000),
});

export const PO_TRANSITION_TARGETS = ["SENT", "CONFIRMED", "RECEIVED", "CANCELLED"] as const;
export const transitionPurchaseOrder = z.object({ status: z.enum(PO_TRANSITION_TARGETS) });

export const receivePurchaseOrder = z.object({
  /** Omit (or send an empty list) to receive everything. */
  lines: z.array(z.object({ itemId: uuid, receivedQuantity: z.coerce.number().min(0).max(1_000_000_000) })).max(200).optional(),
});
