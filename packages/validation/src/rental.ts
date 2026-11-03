import { z } from "zod";
import {
  ASSET_CONDITIONS, CUSTOMER_TYPES, INCIDENT_SEVERITIES, PAYMENT_METHODS, QUOTATION_STATUSES, RENTAL_INCIDENT_TYPES,
  RENTAL_ORDER_STATUSES, RENTAL_REQUEST_KINDS, RENTAL_REQUEST_STATUSES,
} from "@wiievent/shared/enums";
import { email, isoDate, isoDateTime, longText, moneyNonNegative, nonEmpty, pageQuery, percent, phone, shortText, uuid } from "./common";

/* ───────────────────────── Enums ───────────────────────── */

export const requestKind = z.enum(RENTAL_REQUEST_KINDS);
export const requestStatus = z.enum(RENTAL_REQUEST_STATUSES);
export const quotationStatus = z.enum(QUOTATION_STATUSES);
export const orderStatus = z.enum(RENTAL_ORDER_STATUSES);
export const incidentType = z.enum(RENTAL_INCIDENT_TYPES);
export const incidentSeverity = z.enum(INCIDENT_SEVERITIES);
export const assetCondition = z.enum(ASSET_CONDITIONS);
export const paymentMethod = z.enum(PAYMENT_METHODS);
export const ACCEPTANCE_METHODS = ["EMAIL", "SIGNED_DOCUMENT", "VERBAL", "PORTAL", "PURCHASE_ORDER", "OTHER"] as const;
export const acceptanceMethod = z.enum(ACCEPTANCE_METHODS);
export const RENTAL_INVOICE_KINDS = ["DEPOSIT", "FINAL", "STANDARD", "PROFORMA"] as const;
export const rentalInvoiceKind = z.enum(RENTAL_INVOICE_KINDS);

const optionalText = (max: number) => z.string().trim().max(max).optional();
const nullableText = (max: number) => z.string().trim().max(max).nullable().optional();

/** Free-form delivery address stored as jsonb. */
export const deliveryAddress = z.object({
  line1: z.string().trim().max(200).optional(),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(2).optional(),
  notes: z.string().trim().max(500).optional(),
});

/** Validates a half-open period where end > start. */
function withPeriod<T extends z.ZodObject>(schema: T) {
  return schema.refine((v) => {
    const r = v as { startsAt?: string; endsAt?: string };
    return !r.startsAt || !r.endsAt || new Date(r.endsAt) > new Date(r.startsAt);
  }, { message: "endsAt must be after startsAt", path: ["endsAt"] });
}

/* ───────────────────────── Requests ───────────────────────── */

export const listRequestsQuery = pageQuery.extend({
  kind: requestKind.optional(),
  status: requestStatus.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  assignedTo: uuid.optional(),
});

export const requestItem = z.object({
  equipmentId: uuid,
  quantity: z.coerce.number().int().min(1).max(100_000),
  notes: optionalText(500),
});

/** Staff-entered request (source ADMIN unless stated). Goes through submit_rental_request. */
export const createRequest = withPeriod(z.object({
  kind: requestKind.default("QUOTATION"),
  source: z.enum(["ADMIN", "PHONE", "EMAIL", "WALK_IN", "PARTNER"]).default("ADMIN"),
  customerId: uuid.optional(),
  contactName: nonEmpty.max(160),
  contactEmail: email.optional(),
  contactPhone: phone.optional(),
  companyName: shortText.optional(),
  customerType: z.enum(CUSTOMER_TYPES).optional(),
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  deliveryRequired: z.boolean().default(false),
  deliveryAddress: deliveryAddress.optional(),
  venueName: shortText.optional(),
  eventType: shortText.optional(),
  notes: longText.optional(),
  items: z.array(requestItem).min(1).max(100),
})).refine((v) => Boolean(v.contactEmail || v.contactPhone), { message: "An e-mail or a phone number is required", path: ["contactEmail"] });

export const updateRequest = z.object({
  assignedTo: uuid.nullable().optional(),
  internalNotes: nullableText(20_000),
  notes: nullableText(20_000),
  status: z.enum(["NEW", "REVIEWING"]).optional(),
});

export const identifyCustomer = z.object({ customerId: uuid.optional() });
export const declineRequest = z.object({ reason: nonEmpty.max(1000) });

/* ───────────────────────── Quotations ───────────────────────── */

export const listQuotationsQuery = pageQuery.extend({
  status: quotationStatus.optional(),
  customerId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const updateQuotation = withPeriod(z.object({
  startsAt: isoDateTime.optional(),
  endsAt: isoDateTime.optional(),
  depositAmount: moneyNonNegative.optional(),
  validUntil: isoDate.nullable().optional(),
  paymentTerms: nullableText(2000),
  termsAndConditions: nullableText(20_000),
  notes: nullableText(20_000),
  internalNotes: nullableText(20_000),
  deliveryRequired: z.boolean().optional(),
  deliveryAddress: deliveryAddress.nullable().optional(),
  contactId: uuid.nullable().optional(),
}));

const lineAdjustments = {
  discountPercent: percent.optional(),
  discountAmount: moneyNonNegative.optional(),
  taxRateId: uuid.nullable().optional(),
  isOptional: z.boolean().optional(),
  notes: optionalText(2000),
};

/** Equipment line priced by price_rental_line, or a free service line with a manual price. */
export const addQuotationItem = z.union([
  z.object({
    equipmentId: uuid,
    quantity: z.coerce.number().positive().max(100_000),
    description: optionalText(300),
    ...lineAdjustments,
  }),
  z.object({
    equipmentId: z.undefined().optional(),
    description: nonEmpty.max(300),
    quantity: z.coerce.number().positive().max(100_000),
    days: z.coerce.number().int().min(1).max(366).default(1),
    unitPrice: moneyNonNegative,
    ...lineAdjustments,
  }),
]);

export const updateQuotationItem = z.object({
  description: z.string().trim().min(1).max(300).optional(),
  quantity: z.coerce.number().positive().max(100_000).optional(),
  days: z.coerce.number().int().min(1).max(366).optional(),
  unitPrice: moneyNonNegative.optional(),
  discountPercent: percent.optional(),
  discountAmount: moneyNonNegative.optional(),
  taxRateId: uuid.nullable().optional(),
  isOptional: z.boolean().optional(),
  notes: nullableText(2000),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});

export const sendQuotation = z.object({ email: email.optional(), message: optionalText(2000) });
export const acceptQuotation = z.object({ acceptedByName: nonEmpty.max(160), method: acceptanceMethod.default("EMAIL"), notes: optionalText(2000) });
export const rejectQuotation = z.object({ reason: optionalText(1000) });
export const quotationItemParams = z.object({ id: uuid, itemId: uuid });

/* ───────────────────────── Orders ───────────────────────── */

export const listOrdersQuery = pageQuery.extend({
  status: orderStatus.optional(),
  customerId: uuid.optional(),
  warehouseId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  overdue: z.enum(["true", "false"]).optional(),
});

export const updateOrder = z.object({
  notes: nullableText(20_000),
  internalNotes: nullableText(20_000),
});

export const transitionOrder = z.object({
  status: z.enum(["PREPARING", "DISPATCHED", "ACTIVE", "RETURN_PENDING", "COMPLETED", "CANCELLED", "PENDING_APPROVAL", "PENDING_PAYMENT"]),
  reason: optionalText(1000),
}).refine((v) => v.status !== "CANCELLED" || Boolean(v.reason), { message: "A reason is required to cancel", path: ["reason"] });

export const checkoutReservation = z.object({
  reservationId: uuid,
  quantity: z.coerce.number().int().positive().optional(),
  assetId: uuid.optional(),
});

export const openReturn = z.object({ returnedByName: optionalText(160), notes: optionalText(2000) });
export const returnParams = z.object({ id: uuid, returnId: uuid });

export const inspectAllocation = z.object({
  allocationId: uuid,
  quantityOk: z.coerce.number().int().min(0),
  quantityDamaged: z.coerce.number().int().min(0).default(0),
  quantityMissing: z.coerce.number().int().min(0).default(0),
  condition: assetCondition.optional(),
  damageDescription: optionalText(2000),
  repairCostEstimate: moneyNonNegative.optional(),
  chargeToCustomer: z.boolean().default(false),
  chargeAmount: moneyNonNegative.optional(),
}).refine((v) => v.quantityOk + v.quantityDamaged + v.quantityMissing > 0, { message: "Inspect at least one unit", path: ["quantityOk"] });

export const createIncident = z.object({
  type: incidentType,
  severity: incidentSeverity.default("MEDIUM"),
  title: nonEmpty.max(200),
  description: optionalText(5000),
  orderItemId: uuid.optional(),
  quantity: z.coerce.number().int().positive().optional(),
  chargeAmount: moneyNonNegative.default("0"),
  chargeToCustomer: z.boolean().default(false),
  occurredAt: isoDateTime.optional(),
});

export const updateIncident = z.object({
  severity: incidentSeverity.optional(),
  title: z.string().trim().min(1).max(200).optional(),
  description: nullableText(5000),
  chargeAmount: moneyNonNegative.optional(),
  chargeToCustomer: z.boolean().optional(),
  resolved: z.boolean().optional(),
  resolution: nullableText(5000),
});
export const incidentParams = z.object({ id: uuid, incidentId: uuid });

export const recordDepositPayment = z.object({
  amount: moneyNonNegative.refine((v) => Number(v) > 0, "Amount must be positive"),
  method: paymentMethod.default("BANK_TRANSFER"),
  reference: optionalText(120),
  receivedAt: isoDateTime.optional(),
  notes: optionalText(2000),
  accountId: uuid.optional(),
});

export const settleDeposit = z.object({
  retainAmount: moneyNonNegative.default("0"),
  reason: optionalText(1000),
  refundMethod: paymentMethod.default("BANK_TRANSFER"),
  accountId: uuid.optional(),
});

export const createOrderInvoice = z.object({ kind: rentalInvoiceKind.default("FINAL") });

export const calendarQuery = z.object({ from: isoDate, to: isoDate, warehouseId: uuid.optional() })
  .refine((v) => v.to >= v.from, { message: "to must be on or after from", path: ["to"] });

/* ───────────────────────── Lookups ───────────────────────── */

export const equipmentSearchQuery = z.object({ q: z.string().trim().max(120).default(""), limit: z.coerce.number().int().min(1).max(50).default(15) });

export const availabilityCalendarQuery = z.object({ equipmentId: uuid, warehouseId: uuid.optional(), from: isoDate, to: isoDate })
  .refine((v) => v.to >= v.from, { message: "to must be on or after from", path: ["to"] });

/* ───────────────────────── Returns & incidents boards ───────────────────────── */

export const RENTAL_RETURN_STATUSES = ["SCHEDULED", "RECEIVED", "INSPECTED", "CLOSED"] as const;
export const listReturnsQuery = pageQuery.extend({
  status: z.enum(RENTAL_RETURN_STATUSES).optional(),
  late: z.enum(["true", "false"]).optional(),
});
export const listIncidentsQuery = pageQuery.extend({
  type: incidentType.optional(),
  severity: incidentSeverity.optional(),
  resolved: z.enum(["true", "false"]).optional(),
  orderId: uuid.optional(),
});
