import "server-only";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import type { finance } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { check, ilike, type Db } from "./shared";

const PAYMENT_COLUMNS = "id,payment_number,direction,status,method,amount,allocated_total,currency,account_id,customer_id,supplier_id,rental_order_id,event_project_id,rental_deposit_id,received_at,reference,provider,notes,created_at";

export async function listPayments(db: Db, q: z.output<typeof finance.listPaymentsQuery>) {
  let query = db.from("payments").select(
    `${PAYMENT_COLUMNS},customer:customers!payments_customer_id_fkey(id,display_name),supplier:suppliers!payments_supplier_id_fkey(id,name),account:financial_accounts!payments_account_id_fkey(id,code,name)`,
    { count: "exact" },
  );
  if (q.q) { const s = ilike(q.q); if (s) query = query.or(`payment_number.ilike.%${s}%,reference.ilike.%${s}%,notes.ilike.%${s}%`); }
  if (q.direction) query = query.eq("direction", q.direction);
  if (q.method) query = query.eq("method", q.method);
  if (q.status) query = query.eq("status", q.status);
  if (q.accountId) query = query.eq("account_id", q.accountId);
  if (q.customerId) query = query.eq("customer_id", q.customerId);
  if (q.supplierId) query = query.eq("supplier_id", q.supplierId);
  if (q.from) query = query.gte("received_at", `${q.from}T00:00:00+01:00`);
  if (q.to) query = query.lte("received_at", `${q.to}T23:59:59.999+01:00`);
  if (q.unallocated === "true") {
    // PostgREST cannot compare two columns: fetch the candidates and paginate in memory.
    const { data, error } = await query.eq("status", "CONFIRMED").is("rental_deposit_id", null).order("received_at", { ascending: false }).limit(2000);
    if (error) throw errors.internal(error.message);
    const rows = (data ?? []).filter((p) => Number(p.allocated_total) < Number(p.amount));
    const start = (q.page - 1) * q.pageSize;
    return paginated(rows.slice(start, start + q.pageSize), rows.length, q);
  }
  query = applyPage(query, q, ["received_at", "amount", "payment_number", "created_at"], "received_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getPayment(db: Db, id: string) {
  const { data, error } = await db
    .from("payments")
    .select(`*,
      customer:customers!payments_customer_id_fkey(id,display_name,customer_number),
      supplier:suppliers!payments_supplier_id_fkey(id,name,supplier_number),
      account:financial_accounts!payments_account_id_fkey(id,code,name,type),
      rental_order:rental_orders!payments_rental_order_id_fkey(id,order_number),
      event_project:event_projects!payments_event_project_id_fkey(id,project_number,title),
      rental_deposit:rental_deposits!payments_rental_deposit_id_fkey(id,status,amount,order_id),
      payment_allocations(id,amount,created_at,invoice_id,supplier_bill_id,
        invoice:invoices!payment_allocations_invoice_id_fkey(id,invoice_number,status,total,balance_due),
        bill:supplier_bills!payment_allocations_supplier_bill_id_fkey(id,bill_number,status,total,paid_total))`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Payment", id);
  const { data: ledger } = await db.from("financial_transactions").select("id,type,amount,currency,occurred_at,description,account_id").eq("reference_type", "PAYMENT").eq("reference_id", id);
  return { ...data, ledger: ledger ?? [] };
}

/** Records a payment through `record_payment` (manual provider: cash, transfer, cheque, card terminal). */
export async function recordPayment(db: Db, input: z.output<typeof finance.recordPayment>) {
  if (input.rentalDepositId) {
    // A deposit receipt marks the whole deposit as HELD and the settlement refunds the deposit amount:
    // the receipt must therefore be the full amount of a deposit that is still awaited.
    const { data: dep } = await db.from("rental_deposits").select("id,status,amount").eq("id", input.rentalDepositId).maybeSingle();
    if (!dep) throw errors.notFound("Rental deposit", input.rentalDepositId);
    if (input.direction !== "INBOUND") throw errors.validation("Deposit refunds are recorded by settling the deposit", [{ path: "direction", message: "Use the deposit settlement" }]);
    if (dep.status !== "PENDING") throw errors.conflict(`Deposit is ${dep.status}; only a pending deposit can be received`);
    if (Math.round(Number(input.amount) * 1000) !== Math.round(Number(dep.amount) * 1000)) {
      throw errors.validation(`The receipt must equal the deposit amount (${Number(dep.amount).toFixed(3)})`, [{ path: "amount", message: `Deposit amount is ${Number(dep.amount).toFixed(3)}` }]);
    }
    if (input.allocations.length) throw errors.validation("A deposit receipt cannot be allocated to invoices", [{ path: "allocations", message: "Remove the allocations" }]);
  }
  const receivedAt = input.receivedAt && /^\d{4}-\d{2}-\d{2}$/.test(input.receivedAt) ? `${input.receivedAt}T12:00:00+01:00` : input.receivedAt;
  const payload = {
    direction: input.direction, method: input.method, amount: input.amount, currency: input.currency, accountId: input.accountId, customerId: input.customerId,
    supplierId: input.supplierId, rentalOrderId: input.rentalOrderId, eventProjectId: input.eventProjectId, rentalDepositId: input.rentalDepositId,
    receivedAt, reference: input.reference, notes: input.notes,
    allocations: input.allocations.map((a) => ({ invoiceId: a.invoiceId, supplierBillId: a.supplierBillId, amount: a.amount })),
  };
  const p = check(await db.rpc("record_payment", { p_payload: JSON.parse(JSON.stringify(payload)) as never }));
  return p;
}

export async function allocatePayment(db: Db, paymentId: string, input: z.output<typeof finance.allocatePayment>) {
  return check(await db.rpc("allocate_payment", { p_payment_id: paymentId, p_invoice_id: input.invoiceId, p_amount: Number(input.amount) }));
}

export async function cancelPayment(db: Db, paymentId: string, reason: string) {
  return check(await db.rpc("cancel_payment", { p_payment_id: paymentId, p_reason: reason }));
}

/** Confirmed inbound payments of a customer that still have an unallocated remainder. */
export async function unallocatedPayments(db: Db, customerId: string) {
  const rows = throwIfError(await db.from("payments").select("id,payment_number,amount,allocated_total,received_at,method,reference")
    .eq("customer_id", customerId).eq("direction", "INBOUND").eq("status", "CONFIRMED").is("rental_deposit_id", null)
    .order("received_at", { ascending: false }).limit(200)) ?? [];
  return rows.filter((p) => Number(p.allocated_total) < Number(p.amount));
}

/** Open invoices of a customer (for allocations in the payment dialog). */
export async function openInvoices(db: Db, customerId: string) {
  return throwIfError(await db.from("invoices").select("id,invoice_number,issue_date,due_date,total,balance_due,currency,status")
    .eq("customer_id", customerId).in("status", ["ISSUED", "PARTIALLY_PAID"]).order("due_date", { ascending: true }).limit(200)) ?? [];
}

/** Approved, unpaid supplier bills of a supplier. */
export async function openBills(db: Db, supplierId: string) {
  return throwIfError(await db.from("supplier_bills").select("id,bill_number,bill_date,due_date,total,paid_total,currency,status")
    .eq("supplier_id", supplierId).in("status", ["APPROVED", "PARTIALLY_PAID"]).order("due_date", { ascending: true, nullsFirst: false }).limit(200)) ?? [];
}
