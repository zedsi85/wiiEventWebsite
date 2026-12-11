import { z } from "zod";
import {
  BUSINESS_DIVISIONS, CREDIT_NOTE_STATUSES, DEPOSIT_STATUSES, EVENT_PROJECT_STATUSES, EXPENSE_STATUSES, INVOICE_KINDS, INVOICE_STATUSES, PAYMENT_DIRECTIONS,
  PAYMENT_METHODS, PAYMENT_STATUSES, RENTAL_ORDER_STATUSES, SUPPLIER_BILL_STATUSES,
} from "@wiievent/shared/enums";
import { isoDate, isoDateTime, longText, money, moneyNonNegative, nonEmpty, pageQuery, percent, shortText, uuid, patchOf } from "./common";

export const ACCOUNT_TYPES = ["BANK", "CASH", "MOBILE_MONEY", "OTHER"] as const;

export const division = z.enum(BUSINESS_DIVISIONS);
export const invoiceKind = z.enum(INVOICE_KINDS);
export const invoiceStatus = z.enum(INVOICE_STATUSES);
export const paymentMethod = z.enum(PAYMENT_METHODS);
export const paymentDirection = z.enum(PAYMENT_DIRECTIONS);
export const paymentStatus = z.enum(PAYMENT_STATUSES);
export const expenseStatus = z.enum(EXPENSE_STATUSES);
export const creditNoteStatus = z.enum(CREDIT_NOTE_STATUSES);
export const billStatus = z.enum(SUPPLIER_BILL_STATUSES);
export const depositStatus = z.enum(DEPOSIT_STATUSES);
export const accountType = z.enum(ACCOUNT_TYPES);

/** Strictly positive decimal string. */
export const moneyPositive = moneyNonNegative.refine((v) => Number(v) > 0, "Amount must be greater than zero");
const optionalText = (max = 2000) => z.string().trim().max(max).optional().nullable();
const booleanString = z.enum(["true", "false"]).optional();

/* ───────────── Invoices ───────────── */

export const listInvoicesQuery = pageQuery.extend({
  status: z.union([invoiceStatus, z.literal("OPEN"), z.literal("OVERDUE")]).optional(),
  kind: invoiceKind.optional(),
  division: division.optional(),
  customerId: uuid.optional(),
  rentalOrderId: uuid.optional(),
  eventProjectId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const createInvoice = z.discriminatedUnion("source", [
  z.object({ source: z.literal("RENTAL_ORDER"), rentalOrderId: uuid, kind: invoiceKind.default("FINAL") }),
  z.object({ source: z.literal("EVENT_PROJECT"), eventProjectId: uuid, kind: invoiceKind.default("FINAL"), percent: z.coerce.number().gt(0).max(100).default(100) }),
  z.object({
    source: z.literal("MANUAL"),
    customerId: uuid,
    contactId: uuid.optional(),
    division,
    kind: invoiceKind.default("STANDARD"),
    issueDate: isoDate.optional(),
    dueDate: isoDate.optional(),
    paymentTerms: optionalText(500),
    notes: optionalText(),
    rentalOrderId: uuid.optional(),
    eventProjectId: uuid.optional(),
  }),
]);

export const updateInvoice = z.object({
  contactId: uuid.nullable().optional(),
  kind: invoiceKind.optional(),
  division: division.optional(),
  issueDate: isoDate.nullable().optional(),
  dueDate: isoDate.nullable().optional(),
  paymentTerms: optionalText(500),
  notes: optionalText(),
  internalNotes: optionalText(),
});

export const invoiceItem = z.object({
  description: nonEmpty.max(500),
  equipmentId: uuid.nullable().optional(),
  quantity: z.coerce.number().refine((n) => n !== 0, "Quantity cannot be zero").refine((n) => Math.abs(n) <= 1_000_000, "Quantity too large"),
  unit: z.string().trim().min(1).max(20).default("unit"),
  unitPrice: money,
  discountPercent: percent.default(0),
  discountAmount: moneyNonNegative.default("0"),
  taxRateId: uuid.nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
});
export const updateInvoiceItem = patchOf(invoiceItem);

export const cancelInvoice = z.object({ reason: nonEmpty.max(1000) });

export const sendInvoice = z.object({
  to: z.array(z.email()).min(1).max(10).optional(),
  message: optionalText(2000),
});

export const creditNoteLine = z.object({
  description: nonEmpty.max(500),
  quantity: z.coerce.number().positive().max(1_000_000).default(1),
  unitPrice: moneyNonNegative,
  taxRatePercent: z.coerce.number().min(0).max(100).default(0),
});
export const createCreditNote = z.object({
  reason: nonEmpty.max(1000),
  /** "FULL" copies every invoice line; "LINES" copies the selected invoice items; "CUSTOM" uses `items`. */
  mode: z.enum(["FULL", "LINES", "CUSTOM"]).default("FULL"),
  itemIds: z.array(uuid).max(500).optional(),
  items: z.array(creditNoteLine).max(200).optional(),
}).refine((v) => v.mode !== "LINES" || (v.itemIds?.length ?? 0) > 0, { message: "Select at least one line", path: ["itemIds"] })
  .refine((v) => v.mode !== "CUSTOM" || (v.items?.length ?? 0) > 0, { message: "Add at least one line", path: ["items"] });

export const creditNoteItem = z.object({
  description: nonEmpty.max(500),
  quantity: z.coerce.number().positive().max(1_000_000),
  unitPrice: moneyNonNegative,
  discountPercent: percent.default(0),
  discountAmount: moneyNonNegative.default("0"),
  taxRateId: uuid.nullable().optional(),
  taxRatePercent: z.coerce.number().min(0).max(100).optional(),
});
export const updateCreditNoteItem = patchOf(creditNoteItem);
export const listCreditNotesQuery = pageQuery.extend({ status: creditNoteStatus.optional(), invoiceId: uuid.optional(), customerId: uuid.optional() });

/* ───────────── Payments ───────────── */

export const listPaymentsQuery = pageQuery.extend({
  direction: paymentDirection.optional(),
  method: paymentMethod.optional(),
  status: paymentStatus.optional(),
  accountId: uuid.optional(),
  customerId: uuid.optional(),
  supplierId: uuid.optional(),
  unallocated: booleanString,
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const paymentAllocation = z.object({
  invoiceId: uuid.optional(),
  supplierBillId: uuid.optional(),
  amount: moneyPositive,
}).refine((a) => Boolean(a.invoiceId) !== Boolean(a.supplierBillId), { message: "Each allocation targets exactly one invoice or one supplier bill" });

export const recordPayment = z.object({
  direction: paymentDirection.default("INBOUND"),
  method: paymentMethod.default("BANK_TRANSFER"),
  amount: moneyPositive,
  currency: z.string().length(3).toUpperCase().default("TND"),
  accountId: uuid.optional(),
  customerId: uuid.optional(),
  supplierId: uuid.optional(),
  rentalOrderId: uuid.optional(),
  eventProjectId: uuid.optional(),
  rentalDepositId: uuid.optional(),
  receivedAt: z.union([isoDateTime, isoDate]).optional(),
  reference: shortText.optional(),
  notes: longText.optional(),
  allocations: z.array(paymentAllocation).max(100).default([]),
}).superRefine((p, ctx) => {
  if (p.direction === "INBOUND" && p.allocations.some((a) => a.supplierBillId)) ctx.addIssue({ code: "custom", message: "Inbound payments are allocated to invoices", path: ["allocations"] });
  if (p.direction === "OUTBOUND" && p.allocations.some((a) => a.invoiceId)) ctx.addIssue({ code: "custom", message: "Outbound payments are allocated to supplier bills", path: ["allocations"] });
  if (p.direction === "INBOUND" && !p.customerId && !p.rentalDepositId) ctx.addIssue({ code: "custom", message: "Choose the paying customer", path: ["customerId"] });
  if (p.direction === "OUTBOUND" && !p.supplierId && !p.customerId) ctx.addIssue({ code: "custom", message: "Choose the supplier (or customer for a refund)", path: ["supplierId"] });
  const allocated = p.allocations.reduce((s, a) => s + Math.round(Number(a.amount) * 1000), 0);
  if (allocated > Math.round(Number(p.amount) * 1000)) ctx.addIssue({ code: "custom", message: "Allocations exceed the payment amount", path: ["allocations"] });
});

export const allocatePayment = z.object({ invoiceId: uuid, amount: moneyPositive });
export const cancelPayment = z.object({ reason: nonEmpty.max(1000) });

/* ───────────── Expenses ───────────── */

export const listExpensesQuery = pageQuery.extend({
  status: expenseStatus.optional(),
  categoryId: uuid.optional(),
  eventProjectId: uuid.optional(),
  rentalOrderId: uuid.optional(),
  supplierId: uuid.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const createExpense = z.object({
  categoryId: uuid.nullable().optional(),
  description: nonEmpty.max(500),
  amount: moneyNonNegative,
  taxAmount: moneyNonNegative.default("0"),
  expenseDate: isoDate.optional(),
  supplierId: uuid.nullable().optional(),
  eventProjectId: uuid.nullable().optional(),
  rentalOrderId: uuid.nullable().optional(),
  budgetItemId: uuid.nullable().optional(),
  notes: optionalText(),
  submit: z.boolean().default(false),
});
export const updateExpense = patchOf(createExpense.omit({ submit: true }));

export const transitionExpense = z.object({
  status: expenseStatus,
  reason: optionalText(1000),
  accountId: uuid.optional(),
}).refine((t) => t.status !== "REJECTED" || Boolean(t.reason && t.reason.trim()), { message: "A rejection reason is required", path: ["reason"] });

export const expenseCategory = z.object({
  code: z.string().trim().min(1).max(40).regex(/^[a-z0-9_-]+$/, "Use lowercase letters, digits, - or _"),
  name: nonEmpty.max(120),
  parentId: uuid.nullable().optional(),
  isActive: z.boolean().default(true),
});
export const updateExpenseCategory = patchOf(expenseCategory);

/* ───────────── Supplier bills ───────────── */

export const listBillsQuery = pageQuery.extend({
  status: z.union([billStatus, z.literal("OPEN"), z.literal("OVERDUE")]).optional(),
  supplierId: uuid.optional(),
  eventProjectId: uuid.optional(),
  rentalOrderId: uuid.optional(),
  purchaseOrderId: uuid.optional(),
  dueFrom: isoDate.optional(),
  dueTo: isoDate.optional(),
});

export const createBill = z.object({
  billNumber: nonEmpty.max(80),
  supplierId: uuid,
  purchaseOrderId: uuid.nullable().optional(),
  eventProjectId: uuid.nullable().optional(),
  rentalOrderId: uuid.nullable().optional(),
  billDate: isoDate.optional(),
  dueDate: isoDate.nullable().optional(),
  netTotal: moneyNonNegative,
  taxTotal: moneyNonNegative.default("0"),
  category: z.string().trim().max(60).nullable().optional(),
  description: optionalText(1000),
  notes: optionalText(),
  status: z.enum(["DRAFT", "RECEIVED"]).default("RECEIVED"),
});
export const updateBill = patchOf(createBill.omit({ status: true }));
export const transitionBill = z.object({ reason: optionalText(1000) });
export const payBill = z.object({
  amount: moneyPositive,
  method: paymentMethod.default("BANK_TRANSFER"),
  accountId: uuid.optional(),
  paidAt: z.union([isoDateTime, isoDate]).optional(),
  reference: shortText.optional(),
  notes: longText.optional(),
});

/* ───────────── Deposits ───────────── */

export const listDepositsQuery = pageQuery.extend({ status: depositStatus.optional(), customerId: uuid.optional() });
export const settleDeposit = z.object({
  retainAmount: moneyNonNegative.default("0"),
  reason: optionalText(1000),
  refundMethod: paymentMethod.default("BANK_TRANSFER"),
  accountId: uuid.optional(),
});

/* ───────────── Accounts & tax rates ───────────── */

export const financialAccount = z.object({
  code: z.string().trim().min(1).max(20).toUpperCase(),
  name: nonEmpty.max(120),
  type: accountType.default("BANK"),
  currency: z.string().length(3).toUpperCase().default("TND"),
  bankName: z.string().trim().max(120).nullable().optional(),
  iban: z.string().trim().max(40).nullable().optional(),
  bic: z.string().trim().max(20).nullable().optional(),
  openingBalance: money.default("0"),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  notes: optionalText(),
});
export const updateFinancialAccount = patchOf(financialAccount);

export const taxRate = z.object({
  code: z.string().trim().min(1).max(20).toUpperCase(),
  name: nonEmpty.max(80),
  ratePercent: z.coerce.number().min(0).max(100),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  validFrom: isoDate.optional(),
  validTo: isoDate.nullable().optional(),
});
export const updateTaxRate = patchOf(taxRate);

/* ───────────── Overview, profitability & reports ───────────── */

export const rangeQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  division: division.optional(),
});

export const profitabilityQuery = z.object({
  type: z.enum(["projects", "orders"]).default("projects"),
  from: isoDate.optional(),
  to: isoDate.optional(),
  projectStatus: z.enum(EVENT_PROJECT_STATUSES).optional(),
  orderStatus: z.enum(RENTAL_ORDER_STATUSES).optional(),
  customerId: uuid.optional(),
  format: z.enum(["json", "csv"]).default("json"),
});

export const REPORTS = ["revenue", "cash-flow", "receivables-aging", "payables-aging", "utilization", "vat"] as const;
export const reportName = z.enum(REPORTS);
export const reportQuery = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  division: division.optional(),
  warehouseId: uuid.optional(),
  granularity: z.enum(["month", "week", "day"]).default("month"),
  format: z.enum(["json", "csv"]).default("json"),
});
