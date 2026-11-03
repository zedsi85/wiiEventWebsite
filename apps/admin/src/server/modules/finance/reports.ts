import "server-only";
import type { TablesUpdate } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import { Decimal, dec, toMoneyString } from "@wiievent/shared/money";
import type { finance } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { check, ilike, n, resolveRange, type Db } from "./shared";
import { columnsFromKeys, csvFilename, toCsv, type CsvColumn } from "./csv";

type Division = "RENTAL" | "EVENT_PRODUCTION";

export interface Kpis {
  range: { from: string; to: string; division: Division | null };
  invoicedRevenue: number; rentalRevenue: number; eventRevenue: number; cashCollected: number; expenses: number; grossProfit: number; grossMarginPercent: number;
  outstandingReceivables: number; overdueReceivables: number; outstandingPayables: number; activeRentalOrders: number; upcomingEvents: number; pendingQuotations: number;
  openRentalRequests: number; openEventBriefs: number; equipmentUtilizationPercent: number; upcomingDeliveries: number;
  revenueByMonth: { month: string; rental: number | null; events: number | null }[]; costBreakdown: Record<string, number>;
}

/* ───────────────────────── Analytics wrappers ───────────────────────── */

export async function kpis(db: Db, q: { from?: string; to?: string; division?: Division }) {
  const r = resolveRange(q.from, q.to);
  return check(await db.rpc("dashboard_kpis", { p_from: r.from, p_to: r.to, p_division: q.division })) as unknown as Kpis;
}

export async function cashFlow(db: Db, q: { from?: string; to?: string; granularity?: string }) {
  const r = resolveRange(q.from, q.to);
  return check(await db.rpc("cash_flow", { p_from: r.from, p_to: r.to, p_granularity: q.granularity ?? "month" })) ?? [];
}

export async function receivablesAging(db: Db) {
  return check(await db.rpc("receivables_aging")) ?? [];
}

export async function payablesAging(db: Db) {
  return check(await db.rpc("payables_aging")) ?? [];
}

export async function utilization(db: Db, q: { from?: string; to?: string; warehouseId?: string }) {
  const r = resolveRange(q.from, q.to);
  return check(await db.rpc("equipment_utilization", { p_from: r.from, p_to: r.to, p_warehouse_id: q.warehouseId })) ?? [];
}

export async function vatSummary(db: Db, q: { from?: string; to?: string }) {
  const r = resolveRange(q.from, q.to);
  return check(await db.rpc("vat_summary", { p_from: r.from, p_to: r.to })) ?? [];
}

/** Issued invoices by month and division (net, VAT, gross). Display aggregation with decimal.js. */
export async function revenueByMonth(db: Db, q: { from?: string; to?: string; division?: Division }) {
  const r = resolveRange(q.from, q.to);
  let query = db.from("invoices").select("issue_date,division,net_total,tax_total,total").in("status", ["ISSUED", "PARTIALLY_PAID", "PAID"]).gte("issue_date", r.from).lte("issue_date", r.to).limit(20_000);
  if (q.division) query = query.eq("division", q.division);
  const rows = throwIfError(await query) ?? [];
  const months = new Map<string, { rental: Decimal; events: Decimal; net: Decimal; tax: Decimal; total: Decimal; count: number }>();
  for (const row of rows) {
    const m = `${row.issue_date!.slice(0, 7)}-01`;
    const acc = months.get(m) ?? { rental: dec(0), events: dec(0), net: dec(0), tax: dec(0), total: dec(0), count: 0 };
    if (row.division === "RENTAL") acc.rental = acc.rental.plus(dec(row.net_total)); else acc.events = acc.events.plus(dec(row.net_total));
    acc.net = acc.net.plus(dec(row.net_total)); acc.tax = acc.tax.plus(dec(row.tax_total)); acc.total = acc.total.plus(dec(row.total)); acc.count += 1;
    months.set(m, acc);
  }
  return [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, a]) => ({
    month, invoices: a.count, rental: toMoneyString(a.rental), events: toMoneyString(a.events), net: toMoneyString(a.net), tax: toMoneyString(a.tax), total: toMoneyString(a.total),
  }));
}

/* ───────────────────────── Overview ───────────────────────── */

export async function overview(db: Db, q: { from?: string; to?: string; division?: Division }) {
  const r = resolveRange(q.from, q.to);
  let top = db.from("invoices").select("id,invoice_number,status,division,due_date,total,balance_due,currency,customer:customers!invoices_customer_id_fkey(id,display_name)")
    .in("status", ["ISSUED", "PARTIALLY_PAID"]).order("balance_due", { ascending: false }).limit(8);
  if (q.division) top = top.eq("division", q.division);
  const [k, flow, aging, payables, topInvoices, recentPayments] = await Promise.all([
    kpis(db, { ...r, division: q.division }),
    cashFlow(db, { ...r, granularity: "month" }),
    receivablesAging(db),
    payablesAging(db).catch(() => []),
    top,
    db.from("payments").select("id,payment_number,direction,status,method,amount,currency,received_at,reference,customer:customers!payments_customer_id_fkey(id,display_name),supplier:suppliers!payments_supplier_id_fkey(id,name)")
      .order("received_at", { ascending: false }).limit(8),
  ]);
  return {
    range: { ...r, division: q.division ?? null },
    kpis: k, cashFlow: flow, receivablesAging: aging, payablesAging: payables,
    topOutstanding: topInvoices.data ?? [], recentPayments: recentPayments.data ?? [],
  };
}

/* ───────────────────────── Profitability ───────────────────────── */

export interface ProjectProfitability {
  projectId: string; projectNumber: string; title: string; status: string; currency: string; customerId: string; customerName: string | null; startsAt: string | null;
  contractValue: number; invoicedNet: number; invoicedTotal: number; collected: number; outstanding: number; estimatedCost: number; actualCost: number;
  expectedProfit: number; expectedMarginPercent: number; actualProfit: number; actualMarginPercent: number; costBreakdown: Record<string, number>; invoicedVsContractPercent: number;
}
export interface OrderProfitability {
  orderId: string; orderNumber: string; status: string; currency: string; customerId: string; customerName: string | null; startsAt: string; endsAt: string;
  orderNet: number; invoicedNet: number; collected: number; outstanding: number; directCost: number; incidentCharges: number; grossProfit: number; marginPercent: number;
}

export async function profitability(db: Db, q: z.output<typeof finance.profitabilityQuery>) {
  if (q.type === "orders") {
    const rows = check(await db.rpc("rental_order_profitability_list", { p_from: q.from, p_to: q.to, p_status: q.orderStatus, p_customer_id: q.customerId })) as unknown as OrderProfitability[];
    return { type: "orders" as const, rows: rows ?? [] };
  }
  const rows = check(await db.rpc("project_profitability_list", { p_from: q.from, p_to: q.to, p_status: q.projectStatus, p_customer_id: q.customerId })) as unknown as ProjectProfitability[];
  return { type: "projects" as const, rows: rows ?? [] };
}

export function profitabilityCsv(result: Awaited<ReturnType<typeof profitability>>): { filename: string; csv: string } {
  if (result.type === "orders") {
    const cols: CsvColumn<OrderProfitability>[] = [
      { header: "Order", value: (r) => r.orderNumber }, { header: "Customer", value: (r) => r.customerName }, { header: "Status", value: (r) => r.status },
      { header: "Starts", value: (r) => r.startsAt?.slice(0, 10) }, { header: "Order net", value: (r) => r.orderNet }, { header: "Invoiced net", value: (r) => r.invoicedNet },
      { header: "Collected", value: (r) => r.collected }, { header: "Outstanding", value: (r) => r.outstanding }, { header: "Direct cost", value: (r) => r.directCost },
      { header: "Incident charges", value: (r) => r.incidentCharges }, { header: "Gross profit", value: (r) => r.grossProfit }, { header: "Margin %", value: (r) => r.marginPercent },
    ];
    return { filename: csvFilename("rental-order-profitability"), csv: toCsv(cols, result.rows) };
  }
  const cols: CsvColumn<ProjectProfitability>[] = [
    { header: "Project", value: (r) => r.projectNumber }, { header: "Title", value: (r) => r.title }, { header: "Customer", value: (r) => r.customerName },
    { header: "Status", value: (r) => r.status }, { header: "Starts", value: (r) => r.startsAt?.slice(0, 10) }, { header: "Contract value", value: (r) => r.contractValue },
    { header: "Invoiced net", value: (r) => r.invoicedNet }, { header: "Collected", value: (r) => r.collected }, { header: "Outstanding", value: (r) => r.outstanding },
    { header: "Estimated cost", value: (r) => r.estimatedCost }, { header: "Actual cost", value: (r) => r.actualCost }, { header: "Actual profit", value: (r) => r.actualProfit },
    { header: "Actual margin %", value: (r) => r.actualMarginPercent }, { header: "Expected margin %", value: (r) => r.expectedMarginPercent },
  ];
  return { filename: csvFilename("event-project-profitability"), csv: toCsv(cols, result.rows) };
}

/* ───────────────────────── Reports (JSON or CSV) ───────────────────────── */

export type ReportName = z.output<typeof finance.reportName>;

const AGING_LABELS: Record<string, string> = { not_due: "Not due", "1_30": "1–30 days", "31_60": "31–60 days", "61_90": "61–90 days", "90_plus": "Over 90 days" };
export const agingLabel = (b: string) => AGING_LABELS[b] ?? b;

export async function report(db: Db, name: ReportName, q: z.output<typeof finance.reportQuery>) {
  const r = resolveRange(q.from, q.to);
  switch (name) {
    case "revenue": return { name, range: r, rows: await revenueByMonth(db, { ...r, division: q.division }) };
    case "cash-flow": return { name, range: r, rows: await cashFlow(db, { ...r, granularity: q.granularity }) };
    case "receivables-aging": return { name, range: r, rows: (await receivablesAging(db)).map((x) => ({ ...x, label: agingLabel(x.bucket) })) };
    case "payables-aging": return { name, range: r, rows: (await payablesAging(db)).map((x) => ({ ...x, label: agingLabel(x.bucket) })) };
    case "utilization": return { name, range: r, rows: await utilization(db, { ...r, warehouseId: q.warehouseId }) };
    case "vat": return { name, range: r, rows: await vatSummary(db, r) };
  }
}

const REPORT_HEADERS: Record<ReportName, Record<string, string>> = {
  revenue: { month: "Month", invoices: "Invoices", rental: "Rental net", events: "Events net", net: "Net (HT)", tax: "VAT", total: "Total (TTC)" },
  "cash-flow": { period: "Period", inflows: "Inflows", outflows: "Outflows", net: "Net" },
  "receivables-aging": { bucket: "Bucket", invoice_count: "Invoices", amount: "Balance due", label: "Label" },
  "payables-aging": { bucket: "Bucket", bill_count: "Bills", amount: "Amount due", label: "Label" },
  utilization: { equipment_id: "Equipment ID", sku: "SKU", name: "Name", category_id: "Category ID", quantity_total: "Owned qty", owned_unit_days: "Owned unit-days", committed_unit_days: "Committed unit-days", utilization_percent: "Utilization %" },
  vat: { period: "Month", collected: "VAT collected", credited: "VAT credited (avoirs)", deductible_bills: "Deductible VAT (bills)", deductible_expenses: "Deductible VAT (expenses)", net_payable: "Net VAT payable" },
};

export function reportCsv(result: Awaited<ReturnType<typeof report>>): { filename: string; csv: string } {
  const rows = result.rows as unknown as Record<string, unknown>[];
  return { filename: csvFilename(result.name, result.range.from, result.range.to), csv: toCsv(columnsFromKeys(rows, REPORT_HEADERS[result.name]), rows) };
}

export function csvResponse(file: { filename: string; csv: string }): Response {
  return new Response(file.csv, { status: 200, headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file.filename}"`, "cache-control": "no-store" } });
}

/* ───────────────────────── Deposits ───────────────────────── */

export async function listDeposits(db: Db, q: z.output<typeof finance.listDepositsQuery>) {
  let query = db.from("rental_deposits").select(
    "id,order_id,amount,currency,status,method,received_at,retained_amount,refunded_amount,settled_at,reason,payment_id,refund_payment_id,created_at,order:rental_orders!rental_deposits_order_id_fkey!inner(id,order_number,status,starts_at,ends_at,customer_id,customer:customers!rental_orders_customer_id_fkey(id,display_name))",
    { count: "exact" },
  );
  if (q.status) query = query.eq("status", q.status);
  if (q.customerId) query = query.eq("order.customer_id", q.customerId);
  if (q.q) { const s = ilike(q.q); if (s) query = query.ilike("order.order_number", `%${s}%`); }
  query = applyPage(query, q, ["created_at", "amount", "received_at", "settled_at", "status"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function depositTransactions(db: Db, depositIds: string[]) {
  if (!depositIds.length) return [];
  return throwIfError(await db.from("deposit_transactions").select("id,rental_deposit_id,type,amount,payment_id,occurred_at,notes").in("rental_deposit_id", depositIds).order("occurred_at")) ?? [];
}

export async function settleDeposit(db: Db, id: string, input: z.output<typeof finance.settleDeposit>) {
  return check(await db.rpc("settle_rental_deposit", { p_deposit_id: id, p_retain_amount: Number(input.retainAmount), p_reason: input.reason ?? undefined, p_refund_method: input.refundMethod, p_account_id: input.accountId }));
}

/* ───────────────────────── Accounts & tax rates ───────────────────────── */

export async function listAccounts(db: Db, activeOnly = false) {
  let query = db.from("financial_accounts").select("*").order("is_default", { ascending: false }).order("code");
  if (activeOnly) query = query.eq("is_active", true);
  return throwIfError(await query) ?? [];
}

export async function createAccount(db: Db, input: z.output<typeof finance.financialAccount>) {
  if (input.isDefault) check(await db.from("financial_accounts").update({ is_default: false }).eq("is_default", true));
  const { data, error } = await db.from("financial_accounts").insert({
    code: input.code, name: input.name, type: input.type, currency: input.currency, bank_name: input.bankName ?? null, iban: input.iban ?? null, bic: input.bic ?? null,
    opening_balance: n(input.openingBalance), is_default: input.isDefault, is_active: input.isActive, notes: input.notes ?? null,
  }).select("*").single();
  if (error) throw check({ data: null, error });
  return data;
}

export async function updateAccount(db: Db, id: string, input: z.output<typeof finance.updateFinancialAccount>) {
  if (input.isDefault) check(await db.from("financial_accounts").update({ is_default: false }).eq("is_default", true).neq("id", id));
  const patch: TablesUpdate<"financial_accounts"> = {};
  if (input.code !== undefined) patch.code = input.code;
  if (input.name !== undefined) patch.name = input.name;
  if (input.type !== undefined) patch.type = input.type;
  if (input.currency !== undefined) patch.currency = input.currency;
  if (input.bankName !== undefined) patch.bank_name = input.bankName ?? null;
  if (input.iban !== undefined) patch.iban = input.iban ?? null;
  if (input.bic !== undefined) patch.bic = input.bic ?? null;
  if (input.openingBalance !== undefined) patch.opening_balance = n(input.openingBalance);
  if (input.isDefault !== undefined) patch.is_default = input.isDefault;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  const { data, error } = await db.from("financial_accounts").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) throw check({ data: null, error });
  if (!data) throw errors.notFound("Financial account", id);
  return data;
}

export async function deleteAccount(db: Db, id: string) {
  const [{ count: payments }, { count: tx }] = await Promise.all([
    db.from("payments").select("id", { count: "exact", head: true }).eq("account_id", id),
    db.from("financial_transactions").select("id", { count: "exact", head: true }).eq("account_id", id),
  ]);
  if ((payments ?? 0) + (tx ?? 0) > 0) throw errors.conflict("Account has payments or ledger entries; deactivate it instead");
  const { data, error } = await db.from("financial_accounts").delete().eq("id", id).select("id");
  if (error) throw check({ data: null, error });
  if (!data?.length) throw errors.notFound("Financial account", id);
  return { deleted: true };
}

export async function listTaxRates(db: Db, activeOnly = false) {
  let query = db.from("tax_rates").select("*").order("rate_percent", { ascending: false });
  if (activeOnly) query = query.eq("is_active", true);
  return throwIfError(await query) ?? [];
}

export async function createTaxRate(db: Db, input: z.output<typeof finance.taxRate>) {
  if (input.isDefault) check(await db.from("tax_rates").update({ is_default: false }).eq("is_default", true));
  const { data, error } = await db.from("tax_rates").insert({
    code: input.code, name: input.name, rate_percent: input.ratePercent, is_default: input.isDefault, is_active: input.isActive, valid_from: input.validFrom, valid_to: input.validTo ?? null,
  }).select("*").single();
  if (error) throw check({ data: null, error });
  return data;
}

export async function updateTaxRate(db: Db, id: string, input: z.output<typeof finance.updateTaxRate>) {
  if (input.isDefault) check(await db.from("tax_rates").update({ is_default: false }).eq("is_default", true).neq("id", id));
  const patch: TablesUpdate<"tax_rates"> = {};
  if (input.code !== undefined) patch.code = input.code;
  if (input.name !== undefined) patch.name = input.name;
  if (input.ratePercent !== undefined) patch.rate_percent = input.ratePercent;
  if (input.isDefault !== undefined) patch.is_default = input.isDefault;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  if (input.validFrom !== undefined) patch.valid_from = input.validFrom;
  if (input.validTo !== undefined) patch.valid_to = input.validTo ?? null;
  const { data, error } = await db.from("tax_rates").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) throw check({ data: null, error });
  if (!data) throw errors.notFound("Tax rate", id);
  return data;
}

export async function deleteTaxRate(db: Db, id: string) {
  const { count } = await db.from("invoice_items").select("id", { count: "exact", head: true }).eq("tax_rate_id", id);
  if ((count ?? 0) > 0) throw errors.conflict("Tax rate is used on invoice lines; deactivate it instead (issued lines keep their stored rate)");
  const { data, error } = await db.from("tax_rates").delete().eq("id", id).select("id");
  if (error) throw check({ data: null, error });
  if (!data?.length) throw errors.notFound("Tax rate", id);
  return { deleted: true };
}
