import { z } from "zod";
import { analytics, finance, idParam, money, moneyNonNegative, percent, uuid } from "@wiievent/validation";
import { defineRoute } from "@/server/http/route";
import * as svc from "./service";

const tInv = ["invoices"];
const tCn = ["credit-notes"];
const tPay = ["payments"];
const tExp = ["expenses"];
const tFin = ["finance"];
const tBill = ["supplier-bills"];
const tAn = ["analytics"];

const itemParams = z.object({ id: uuid, itemId: uuid });
const regenerate = z.object({ regenerate: z.enum(["true", "false"]).optional() });
const READ_FIN = ["finance.overview.read"];

/**
 * PATCH bodies. The shared update schemas are `create.partial()`, and Zod 4 still applies `.default()` under
 * `.partial()`: a PATCH that omitted a defaulted field reset it (editing the notes of a supplier bill zeroed its
 * VAT and was refused once approved, changing a line quantity dropped its discount, renaming an account reset
 * its type and opening balance). Here the defaulted fields are plain optionals: absent means unchanged.
 */
const updateInvoiceItemBody = finance.updateInvoiceItem.extend({ unit: z.string().trim().min(1).max(20).optional(), discountPercent: percent.optional(), discountAmount: moneyNonNegative.optional() });
const updateCreditNoteItemBody = finance.updateCreditNoteItem.extend({ discountPercent: percent.optional(), discountAmount: moneyNonNegative.optional() });
const updateExpenseBody = finance.updateExpense.extend({ taxAmount: moneyNonNegative.optional() });
const updateExpenseCategoryBody = finance.updateExpenseCategory.extend({ isActive: z.boolean().optional() });
const updateBillBody = finance.updateBill.extend({ taxTotal: moneyNonNegative.optional() });
const updateAccountBody = finance.updateFinancialAccount.extend({
  type: finance.accountType.optional(), currency: z.string().length(3).toUpperCase().optional(), openingBalance: money.optional(),
  isDefault: z.boolean().optional(), isActive: z.boolean().optional(),
});
const updateTaxRateBody = finance.updateTaxRate.extend({ isDefault: z.boolean().optional(), isActive: z.boolean().optional() });
const READ_ANALYTICS = ["analytics.dashboard.read", "finance.overview.read"];

/* ───────────── Invoices ───────────── */

export const listInvoices = defineRoute({
  method: "GET", path: "/api/v1/invoices", summary: "List invoices (filters: status incl. OPEN/OVERDUE, kind, division, customer, dates)", tags: tInv, permission: "finance.invoices.read", query: finance.listInvoicesQuery,
  handler: ({ db, query }) => svc.listInvoices(db, query),
});
export const createInvoice = defineRoute({
  method: "POST", path: "/api/v1/invoices", summary: "Create a draft invoice from a rental order, an event project (deposit %/final) or manually", tags: tInv, permission: "finance.invoices.write", body: finance.createInvoice, idempotent: true,
  audit: { action: "invoice.create", entityType: "invoice" },
  handler: ({ db, body, actor }) => svc.createInvoice(db, body, actor!.userId),
});
export const getInvoice = defineRoute({
  method: "GET", path: "/api/v1/invoices/{id}", summary: "Invoice with lines, payments, credit notes and links", tags: tInv, permission: "finance.invoices.read", params: idParam,
  handler: ({ db, params }) => svc.getInvoice(db, params.id),
});
export const updateInvoice = defineRoute({
  method: "PATCH", path: "/api/v1/invoices/{id}", summary: "Update a draft invoice header (only internal notes once issued)", tags: tInv, permission: "finance.invoices.write", params: idParam, body: finance.updateInvoice,
  audit: { action: "invoice.update", entityType: "invoice" },
  handler: ({ db, params, body, actor }) => svc.updateInvoice(db, params.id, body, actor!.userId),
});
export const deleteInvoice = defineRoute({
  method: "DELETE", path: "/api/v1/invoices/{id}", summary: "Delete a draft invoice", tags: tInv, permission: "finance.invoices.write", params: idParam,
  audit: { action: "invoice.delete", entityType: "invoice" },
  handler: ({ db, params }) => svc.deleteDraftInvoice(db, params.id),
});
export const addInvoiceItem = defineRoute({
  method: "POST", path: "/api/v1/invoices/{id}/items", summary: "Add a line to a draft invoice (totals computed by the database)", tags: tInv, permission: "finance.invoices.write", params: idParam, body: finance.invoiceItem,
  audit: { action: "invoice.item.create", entityType: "invoice" },
  handler: ({ db, params, body }) => svc.addInvoiceItem(db, params.id, body),
});
export const updateInvoiceItem = defineRoute({
  method: "PATCH", path: "/api/v1/invoices/{id}/items/{itemId}", summary: "Update a draft invoice line", tags: tInv, permission: "finance.invoices.write", params: itemParams, body: updateInvoiceItemBody,
  audit: { action: "invoice.item.update", entityType: "invoice" },
  handler: ({ db, params, body }) => svc.updateInvoiceItem(db, params.id, params.itemId, body),
});
export const deleteInvoiceItem = defineRoute({
  method: "DELETE", path: "/api/v1/invoices/{id}/items/{itemId}", summary: "Delete a draft invoice line", tags: tInv, permission: "finance.invoices.write", params: itemParams,
  audit: { action: "invoice.item.delete", entityType: "invoice" },
  handler: ({ db, params }) => svc.deleteInvoiceItem(db, params.id, params.itemId),
});
export const issueInvoice = defineRoute({
  method: "POST", path: "/api/v1/invoices/{id}/issue", summary: "Issue a draft invoice (number assigned, customer snapshot frozen, immutable)", tags: tInv, permission: "finance.invoices.issue", params: idParam,
  audit: { action: "invoice.issue", entityType: "invoice" },
  handler: ({ db, params }) => svc.issueInvoice(db, params.id),
});
export const cancelInvoice = defineRoute({
  method: "POST", path: "/api/v1/invoices/{id}/cancel", summary: "Cancel an invoice without allocated payments", tags: tInv, permission: "finance.invoices.cancel", params: idParam, body: finance.cancelInvoice,
  audit: { action: "invoice.cancel", entityType: "invoice" },
  handler: ({ db, params, body }) => svc.cancelInvoice(db, params.id, body.reason),
});
export const sendInvoice = defineRoute({
  method: "POST", path: "/api/v1/invoices/{id}/send", summary: "E-mail an issued invoice with a 7-day signed PDF link", tags: tInv, permission: ["finance.invoices.write", "finance.invoices.issue"], params: idParam, body: finance.sendInvoice,
  audit: { action: "invoice.send", entityType: "invoice" },
  handler: ({ db, params, body, actor }) => svc.sendInvoice(db, params.id, body, actor!.userId),
});
export const invoicePdf = defineRoute({
  method: "GET", path: "/api/v1/invoices/{id}/pdf", summary: "Short-lived signed URL of the invoice PDF (generated when missing or outdated)", tags: tInv, permission: "finance.invoices.read", params: idParam, query: regenerate,
  handler: ({ db, params, query, actor }) => svc.invoicePdf(db, params.id, actor?.userId, query.regenerate === "true"),
});
export const createCreditNote = defineRoute({
  method: "POST", path: "/api/v1/invoices/{id}/credit-notes", summary: "Create a draft credit note (full, selected lines or custom lines)", tags: tInv, permission: "finance.invoices.issue", params: idParam, body: finance.createCreditNote, idempotent: true,
  audit: { action: "credit_note.create", entityType: "invoice" },
  handler: ({ db, params, body }) => svc.createCreditNote(db, params.id, body),
});

/* ───────────── Credit notes ───────────── */

export const listCreditNotes = defineRoute({
  method: "GET", path: "/api/v1/credit-notes", summary: "List credit notes", tags: tCn, permission: "finance.invoices.read", query: finance.listCreditNotesQuery,
  handler: ({ db, query }) => svc.listCreditNotes(db, query),
});
export const getCreditNote = defineRoute({
  method: "GET", path: "/api/v1/credit-notes/{id}", summary: "Credit note with lines and invoice", tags: tCn, permission: "finance.invoices.read", params: idParam,
  handler: ({ db, params }) => svc.getCreditNote(db, params.id),
});
export const deleteCreditNote = defineRoute({
  method: "DELETE", path: "/api/v1/credit-notes/{id}", summary: "Delete a draft credit note", tags: tCn, permission: "finance.invoices.issue", params: idParam,
  audit: { action: "credit_note.delete", entityType: "credit_note" },
  handler: ({ db, params }) => svc.deleteDraftCreditNote(db, params.id),
});
export const addCreditNoteItem = defineRoute({
  method: "POST", path: "/api/v1/credit-notes/{id}/items", summary: "Add a line to a draft credit note", tags: tCn, permission: "finance.invoices.issue", params: idParam, body: finance.creditNoteItem,
  audit: { action: "credit_note.item.create", entityType: "credit_note" },
  handler: ({ db, params, body }) => svc.addCreditNoteItem(db, params.id, body),
});
export const updateCreditNoteItem = defineRoute({
  method: "PATCH", path: "/api/v1/credit-notes/{id}/items/{itemId}", summary: "Update a draft credit note line", tags: tCn, permission: "finance.invoices.issue", params: itemParams, body: updateCreditNoteItemBody,
  audit: { action: "credit_note.item.update", entityType: "credit_note" },
  handler: ({ db, params, body }) => svc.updateCreditNoteItem(db, params.id, params.itemId, body),
});
export const deleteCreditNoteItem = defineRoute({
  method: "DELETE", path: "/api/v1/credit-notes/{id}/items/{itemId}", summary: "Delete a draft credit note line", tags: tCn, permission: "finance.invoices.issue", params: itemParams,
  audit: { action: "credit_note.item.delete", entityType: "credit_note" },
  handler: ({ db, params }) => svc.deleteCreditNoteItem(db, params.id, params.itemId),
});
export const issueCreditNote = defineRoute({
  method: "POST", path: "/api/v1/credit-notes/{id}/issue", summary: "Issue a credit note (numbered; reduces the invoice balance)", tags: tCn, permission: "finance.invoices.issue", params: idParam,
  audit: { action: "credit_note.issue", entityType: "credit_note" },
  handler: ({ db, params }) => svc.issueCreditNote(db, params.id),
});
export const creditNotePdf = defineRoute({
  method: "GET", path: "/api/v1/credit-notes/{id}/pdf", summary: "Short-lived signed URL of the credit note PDF", tags: tCn, permission: "finance.invoices.read", params: idParam, query: regenerate,
  handler: ({ db, params, query, actor }) => svc.creditNotePdf(db, params.id, actor?.userId, query.regenerate === "true"),
});

/* ───────────── Payments ───────────── */

export const listPayments = defineRoute({
  method: "GET", path: "/api/v1/payments", summary: "List payments (direction, method, account, customer, supplier, dates, unallocated)", tags: tPay, permission: "finance.payments.read", query: finance.listPaymentsQuery,
  handler: ({ db, query }) => svc.listPayments(db, query),
});
export const recordPayment = defineRoute({
  method: "POST", path: "/api/v1/payments", summary: "Record a manual payment (cash, transfer, cheque, card terminal) with allocations", tags: tPay,
  permission: ["finance.payments.write", "rental.deposits.write", "procurement.bills.write"], body: finance.recordPayment, idempotent: true,
  audit: { action: "payment.record", entityType: "payment" },
  handler: ({ db, body }) => svc.recordPayment(db, body),
});
export const getPayment = defineRoute({
  method: "GET", path: "/api/v1/payments/{id}", summary: "Payment with allocations and ledger entry", tags: tPay, permission: "finance.payments.read", params: idParam,
  handler: ({ db, params }) => svc.getPayment(db, params.id),
});
export const allocatePayment = defineRoute({
  method: "POST", path: "/api/v1/payments/{id}/allocate", summary: "Allocate (part of) a payment to an issued invoice", tags: tPay, permission: "finance.payments.write", params: idParam, body: finance.allocatePayment,
  audit: { action: "payment.allocate", entityType: "payment" },
  handler: ({ db, params, body }) => svc.allocatePayment(db, params.id, body),
});
export const cancelPayment = defineRoute({
  method: "POST", path: "/api/v1/payments/{id}/cancel", summary: "Cancel a payment (allocations and ledger entry reversed)", tags: tPay, permission: "finance.payments.write", params: idParam, body: finance.cancelPayment,
  audit: { action: "payment.cancel", entityType: "payment" },
  handler: ({ db, params, body }) => svc.cancelPayment(db, params.id, body.reason),
});
const refundCreditBody = z.object({
  /** Omit to refund everything that is available on the payment. */
  amount: finance.moneyPositive.optional(),
  method: finance.paymentMethod.default("BANK_TRANSFER"),
  accountId: uuid.optional(),
  reason: z.string().trim().min(1).max(1000),
});
export const refundPayment = defineRoute({
  method: "POST", path: "/api/v1/payments/{id}/refund", summary: "Refund a customer's credit: pays (part of) the unallocated amount of a payment back (OUTBOUND payment referencing it)", tags: tPay,
  permission: "finance.payments.write", params: idParam, body: refundCreditBody, idempotent: true,
  audit: { action: "payment.refund", entityType: "payment" },
  handler: ({ db, params, body }) => svc.refundCustomerCredit(db, params.id, body),
});
export const customerCredits = defineRoute({
  method: "GET", path: "/api/v1/finance/customer-credits", summary: "Customer credit: payments of a customer that are neither allocated nor refunded, with the total", tags: tFin,
  permission: "finance.payments.read", query: z.object({ customerId: uuid }),
  handler: ({ db, query }) => svc.customerCreditSummary(db, query.customerId),
});
export const openItems = defineRoute({
  method: "GET", path: "/api/v1/payments/open-items", summary: "Open invoices / unallocated payments of a customer, or open bills of a supplier (allocation pickers)", tags: tPay,
  permission: ["finance.payments.read", "finance.payments.write", "procurement.bills.write"],
  query: z.object({ customerId: uuid.optional(), supplierId: uuid.optional() }),
  handler: async ({ db, query }) => {
    const unallocatedPayments = query.customerId ? await svc.unallocatedPayments(db, query.customerId) : [];
    return {
      invoices: query.customerId ? await svc.openInvoices(db, query.customerId) : [],
      unallocatedPayments,
      /** Customer credit: what the unallocated payments still hold, refunds deducted. */
      creditBalance: unallocatedPayments.reduce((s, p) => s + Math.round(p.available * 1000), 0) / 1000,
      bills: query.supplierId ? await svc.openBills(db, query.supplierId) : [],
    };
  },
});

/* ───────────── Expenses ───────────── */

export const listExpenses = defineRoute({
  method: "GET", path: "/api/v1/expenses", summary: "List expenses", tags: tExp, permission: "finance.expenses.read", query: finance.listExpensesQuery,
  handler: ({ db, query }) => svc.listExpenses(db, query),
});
export const createExpense = defineRoute({
  method: "POST", path: "/api/v1/expenses", summary: "Record an expense (draft or submitted)", tags: tExp, permission: "finance.expenses.write", body: finance.createExpense, idempotent: true,
  audit: { action: "expense.create", entityType: "expense" },
  handler: ({ db, body, actor }) => svc.createExpense(db, body, actor!.userId),
});
export const getExpense = defineRoute({
  method: "GET", path: "/api/v1/expenses/{id}", summary: "Expense", tags: tExp, permission: "finance.expenses.read", params: idParam,
  handler: ({ db, params }) => svc.getExpense(db, params.id),
});
export const updateExpense = defineRoute({
  method: "PATCH", path: "/api/v1/expenses/{id}", summary: "Edit a draft, submitted or rejected expense", tags: tExp, permission: "finance.expenses.write", params: idParam, body: updateExpenseBody,
  audit: { action: "expense.update", entityType: "expense" },
  handler: ({ db, params, body, actor }) => svc.updateExpense(db, params.id, body, actor!.userId),
});
export const deleteExpense = defineRoute({
  method: "DELETE", path: "/api/v1/expenses/{id}", summary: "Delete a draft or rejected expense", tags: tExp, permission: "finance.expenses.write", params: idParam,
  audit: { action: "expense.delete", entityType: "expense" },
  handler: ({ db, params }) => svc.deleteExpense(db, params.id),
});
export const transitionExpense = defineRoute({
  method: "POST", path: "/api/v1/expenses/{id}/transition", summary: "Submit / approve / reject / pay an expense (transition_expense)", tags: tExp,
  permission: ["finance.expenses.write", "finance.expenses.approve"], params: idParam, body: finance.transitionExpense,
  audit: { action: "expense.transition", entityType: "expense" },
  handler: ({ db, params, body }) => svc.transitionExpense(db, params.id, body),
});
export const uploadExpenseReceipt = defineRoute({
  method: "POST", path: "/api/v1/expenses/{id}/receipt", summary: "Upload a receipt (multipart field `file`; PDF/PNG/JPEG/WebP, 15 MB) to the documents bucket", tags: tExp, permission: "finance.expenses.write", params: idParam,
  audit: { action: "expense.receipt.upload", entityType: "expense" },
  handler: async ({ db, params, req, actor }) => svc.uploadExpenseReceipt(db, params.id, await svc.readUpload(req), actor!.userId),
});
export const expenseReceipt = defineRoute({
  method: "GET", path: "/api/v1/expenses/{id}/receipt", summary: "Signed URL of the expense receipt", tags: tExp, permission: "finance.expenses.read", params: idParam,
  handler: ({ db, params }) => svc.expenseReceiptUrl(db, params.id),
});
export const listExpenseCategories = defineRoute({
  method: "GET", path: "/api/v1/expenses/categories", summary: "Expense categories", tags: tExp, permission: "finance.expenses.read",
  handler: ({ db }) => svc.listExpenseCategories(db),
});
export const createExpenseCategory = defineRoute({
  method: "POST", path: "/api/v1/expenses/categories", summary: "Create an expense category", tags: tExp, permission: "finance.accounts.write", body: finance.expenseCategory, idempotent: true,
  audit: { action: "expense_category.create", entityType: "expense_category" },
  handler: ({ db, body }) => svc.createExpenseCategory(db, body),
});
export const updateExpenseCategory = defineRoute({
  method: "PATCH", path: "/api/v1/expenses/categories/{id}", summary: "Update an expense category", tags: tExp, permission: "finance.accounts.write", params: idParam, body: updateExpenseCategoryBody,
  audit: { action: "expense_category.update", entityType: "expense_category" },
  handler: ({ db, params, body }) => svc.updateExpenseCategory(db, params.id, body),
});
export const deleteExpenseCategory = defineRoute({
  method: "DELETE", path: "/api/v1/expenses/categories/{id}", summary: "Delete an unused expense category", tags: tExp, permission: "finance.accounts.write", params: idParam,
  audit: { action: "expense_category.delete", entityType: "expense_category" },
  handler: ({ db, params }) => svc.deleteExpenseCategory(db, params.id),
});
export const budgetItems = defineRoute({
  method: "GET", path: "/api/v1/expenses/budget-items", summary: "Budget items of an event project (expense picker)", tags: tExp, permission: "finance.expenses.write",
  query: z.object({ projectId: uuid }),
  handler: ({ db, query }) => svc.projectBudgetItems(db, query.projectId),
});

/* ───────────── Finance: overview, accounts, tax rates ───────────── */

export const financeOverview = defineRoute({
  method: "GET", path: "/api/v1/finance/overview", summary: "Financial overview: KPIs, cash flow, aging, top outstanding invoices, recent payments", tags: tFin, permission: READ_FIN, query: finance.rangeQuery,
  handler: ({ db, query }) => svc.overview(db, query),
});
export const listAccounts = defineRoute({
  method: "GET", path: "/api/v1/finance/accounts", summary: "Financial accounts (bank, cash…)", tags: tFin, permission: ["finance.overview.read", "finance.payments.write", "finance.expenses.write"],
  query: z.object({ active: z.enum(["true", "false"]).optional() }),
  handler: ({ db, query }) => svc.listAccounts(db, query.active === "true"),
});
export const createAccount = defineRoute({
  method: "POST", path: "/api/v1/finance/accounts", summary: "Create a financial account", tags: tFin, permission: "finance.accounts.write", body: finance.financialAccount, idempotent: true,
  audit: { action: "financial_account.create", entityType: "financial_account" },
  handler: ({ db, body }) => svc.createAccount(db, body),
});
export const updateAccount = defineRoute({
  method: "PATCH", path: "/api/v1/finance/accounts/{id}", summary: "Update a financial account", tags: tFin, permission: "finance.accounts.write", params: idParam, body: updateAccountBody,
  audit: { action: "financial_account.update", entityType: "financial_account" },
  handler: ({ db, params, body }) => svc.updateAccount(db, params.id, body),
});
export const deleteAccount = defineRoute({
  method: "DELETE", path: "/api/v1/finance/accounts/{id}", summary: "Delete an unused financial account", tags: tFin, permission: "finance.accounts.write", params: idParam,
  audit: { action: "financial_account.delete", entityType: "financial_account" },
  handler: ({ db, params }) => svc.deleteAccount(db, params.id),
});
export const listTaxRates = defineRoute({
  method: "GET", path: "/api/v1/finance/tax-rates", summary: "Tax rates (TVA)", tags: tFin, permission: [],
  query: z.object({ active: z.enum(["true", "false"]).optional() }),
  handler: ({ db, query }) => svc.listTaxRates(db, query.active === "true"),
});
export const createTaxRate = defineRoute({
  method: "POST", path: "/api/v1/finance/tax-rates", summary: "Create a tax rate", tags: tFin, permission: "finance.accounts.write", body: finance.taxRate, idempotent: true,
  audit: { action: "tax_rate.create", entityType: "tax_rate" },
  handler: ({ db, body }) => svc.createTaxRate(db, body),
});
export const updateTaxRate = defineRoute({
  method: "PATCH", path: "/api/v1/finance/tax-rates/{id}", summary: "Update a tax rate (existing lines keep their stored rate)", tags: tFin, permission: "finance.accounts.write", params: idParam, body: updateTaxRateBody,
  audit: { action: "tax_rate.update", entityType: "tax_rate" },
  handler: ({ db, params, body }) => svc.updateTaxRate(db, params.id, body),
});
export const deleteTaxRate = defineRoute({
  method: "DELETE", path: "/api/v1/finance/tax-rates/{id}", summary: "Delete an unused tax rate", tags: tFin, permission: "finance.accounts.write", params: idParam,
  audit: { action: "tax_rate.delete", entityType: "tax_rate" },
  handler: ({ db, params }) => svc.deleteTaxRate(db, params.id),
});

/* ───────────── Deposits ───────────── */

export const listDeposits = defineRoute({
  method: "GET", path: "/api/v1/finance/deposits", summary: "Rental deposits (security deposits held against rental orders)", tags: tFin, permission: ["finance.payments.read", "rental.deposits.write"], query: finance.listDepositsQuery,
  handler: ({ db, query }) => svc.listDeposits(db, query),
});
export const settleDeposit = defineRoute({
  method: "POST", path: "/api/v1/finance/deposits/{id}/settle", summary: "Settle a held deposit: retain part, refund the rest (OUTBOUND payment)", tags: tFin, permission: ["rental.deposits.write", "finance.payments.write"], params: idParam, body: finance.settleDeposit,
  audit: { action: "deposit.settle", entityType: "rental_deposit" },
  handler: ({ db, params, body }) => svc.settleDeposit(db, params.id, body),
});

/* ───────────── Profitability & reports ───────────── */

export const profitability = defineRoute({
  method: "GET", path: "/api/v1/finance/profitability", summary: "Profitability of event projects or rental orders (JSON or ?format=csv)", tags: tFin, permission: READ_FIN, query: finance.profitabilityQuery,
  handler: async ({ db, query }) => {
    const result = await svc.profitability(db, query);
    return query.format === "csv" ? svc.csvResponse(svc.profitabilityCsv(result)) : result;
  },
});
export const financeReport = defineRoute({
  method: "GET", path: "/api/v1/finance/reports/{report}", summary: "Reports: revenue, cash-flow, receivables-aging, payables-aging, utilization, vat (JSON or ?format=csv)", tags: tFin, permission: READ_FIN,
  params: z.object({ report: finance.reportName }), query: finance.reportQuery,
  handler: async ({ db, params, query }) => {
    const result = await svc.report(db, params.report, query);
    return query.format === "csv" ? svc.csvResponse(svc.reportCsv(result)) : result;
  },
});

/* ───────────── Supplier bills ───────────── */

export const listBills = defineRoute({
  method: "GET", path: "/api/v1/finance/bills", summary: "Supplier bills (status incl. OPEN/OVERDUE, supplier, project, due dates)", tags: tBill, permission: "procurement.bills.read", query: finance.listBillsQuery,
  handler: ({ db, query }) => svc.listBills(db, query),
});
export const createBill = defineRoute({
  method: "POST", path: "/api/v1/finance/bills", summary: "Record a supplier bill (manual or from a purchase order)", tags: tBill, permission: "procurement.bills.write", body: finance.createBill, idempotent: true,
  audit: { action: "supplier_bill.create", entityType: "supplier_bill" },
  handler: ({ db, body, actor }) => svc.createBill(db, body, actor!.userId),
});
export const getBill = defineRoute({
  method: "GET", path: "/api/v1/finance/bills/{id}", summary: "Supplier bill with payments", tags: tBill, permission: "procurement.bills.read", params: idParam,
  handler: ({ db, params }) => svc.getBill(db, params.id),
});
export const updateBill = defineRoute({
  method: "PATCH", path: "/api/v1/finance/bills/{id}", summary: "Update a supplier bill (amounts frozen once approved)", tags: tBill, permission: "procurement.bills.write", params: idParam, body: updateBillBody,
  audit: { action: "supplier_bill.update", entityType: "supplier_bill" },
  handler: ({ db, params, body, actor }) => svc.updateBill(db, params.id, body, actor!.userId),
});
export const approveBill = defineRoute({
  method: "POST", path: "/api/v1/finance/bills/{id}/approve", summary: "Approve a supplier bill (books the cost)", tags: tBill, permission: "procurement.bills.write", params: idParam, body: finance.transitionBill,
  audit: { action: "supplier_bill.approve", entityType: "supplier_bill" },
  handler: ({ db, params, body }) => svc.transitionBill(db, params.id, "APPROVED", body.reason),
});
export const cancelBill = defineRoute({
  method: "POST", path: "/api/v1/finance/bills/{id}/cancel", summary: "Cancel an unpaid supplier bill", tags: tBill, permission: "procurement.bills.write", params: idParam, body: finance.transitionBill,
  audit: { action: "supplier_bill.cancel", entityType: "supplier_bill" },
  handler: ({ db, params, body }) => svc.transitionBill(db, params.id, "CANCELLED", body.reason),
});
export const reopenBill = defineRoute({
  method: "POST", path: "/api/v1/finance/bills/{id}/reopen", summary: "Move an unpaid approved bill back to RECEIVED for correction", tags: tBill, permission: "procurement.bills.write", params: idParam, body: finance.transitionBill,
  audit: { action: "supplier_bill.reopen", entityType: "supplier_bill" },
  handler: ({ db, params, body }) => svc.transitionBill(db, params.id, "RECEIVED", body.reason),
});
export const payBill = defineRoute({
  method: "POST", path: "/api/v1/finance/bills/{id}/payments", summary: "Pay a supplier bill (OUTBOUND payment allocated to the bill)", tags: tBill, permission: "procurement.bills.write", params: idParam, body: finance.payBill, idempotent: true,
  audit: { action: "supplier_bill.pay", entityType: "supplier_bill" },
  handler: ({ db, params, body }) => svc.payBill(db, params.id, body),
});
export const uploadBillDocument = defineRoute({
  method: "POST", path: "/api/v1/finance/bills/{id}/document", summary: "Upload the supplier's bill scan (multipart field `file`)", tags: tBill, permission: "procurement.bills.write", params: idParam,
  audit: { action: "supplier_bill.document.upload", entityType: "supplier_bill" },
  handler: async ({ db, params, req, actor }) => svc.uploadBillDocument(db, params.id, await svc.readUpload(req), actor!.userId),
});
export const billDocument = defineRoute({
  method: "GET", path: "/api/v1/finance/bills/{id}/document", summary: "Signed URL of the supplier's bill scan", tags: tBill, permission: "procurement.bills.read", params: idParam,
  handler: ({ db, params }) => svc.billDocumentUrl(db, params.id),
});

/* ───────────── Analytics ───────────── */

export const analyticsKpis = defineRoute({
  method: "GET", path: "/api/v1/analytics/kpis", summary: "Dashboard KPIs (dashboard_kpis)", tags: tAn, permission: READ_ANALYTICS, query: analytics.kpisQuery,
  handler: ({ db, query }) => svc.kpis(db, query),
});
export const analyticsCashFlow = defineRoute({
  method: "GET", path: "/api/v1/analytics/cash-flow", summary: "Cash flow from the ledger (cash_flow)", tags: tAn, permission: READ_ANALYTICS, query: analytics.cashFlowQuery,
  handler: ({ db, query }) => svc.cashFlow(db, query),
});
export const analyticsReceivablesAging = defineRoute({
  method: "GET", path: "/api/v1/analytics/receivables-aging", summary: "Receivables aging buckets (receivables_aging)", tags: tAn, permission: READ_ANALYTICS,
  handler: ({ db }) => svc.receivablesAging(db),
});
export const analyticsUtilization = defineRoute({
  method: "GET", path: "/api/v1/analytics/utilization", summary: "Equipment utilization (equipment_utilization)", tags: tAn, permission: READ_ANALYTICS, query: analytics.utilizationQuery,
  handler: ({ db, query }) => svc.utilization(db, query),
});
