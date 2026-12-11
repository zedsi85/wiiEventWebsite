import "server-only";
import { supabaseService } from "@/lib/supabase/server";
import { hasServiceRole } from "@/lib/env";
import type { TablesInsert, TablesUpdate } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import type { finance } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { recordPayment } from "./payments";
import { check, ilike, n, safeFileName, todayTunis, type Db } from "./shared";

const BILL_COLUMNS = "id,bill_number,supplier_id,purchase_order_id,event_project_id,rental_order_id,status,currency,bill_date,due_date,net_total,tax_total,total,paid_total,category,description,storage_path,approved_at,notes,created_at";

export async function listBills(db: Db, q: z.output<typeof finance.listBillsQuery>) {
  let query = db.from("supplier_bills").select(
    `${BILL_COLUMNS},supplier:suppliers!supplier_bills_supplier_id_fkey(id,name,supplier_number),event_project:event_projects!supplier_bills_event_project_id_fkey(id,project_number,title),purchase_order:purchase_orders!supplier_bills_purchase_order_id_fkey(id,po_number)`,
    { count: "exact" },
  );
  if (q.q) { const s = ilike(q.q); if (s) query = query.or(`bill_number.ilike.%${s}%,description.ilike.%${s}%,category.ilike.%${s}%`); }
  if (q.status === "OPEN") query = query.in("status", ["RECEIVED", "APPROVED", "PARTIALLY_PAID"]);
  else if (q.status === "OVERDUE") query = query.in("status", ["RECEIVED", "APPROVED", "PARTIALLY_PAID"]).lt("due_date", todayTunis());
  else if (q.status) query = query.eq("status", q.status);
  if (q.supplierId) query = query.eq("supplier_id", q.supplierId);
  if (q.eventProjectId) query = query.eq("event_project_id", q.eventProjectId);
  if (q.rentalOrderId) query = query.eq("rental_order_id", q.rentalOrderId);
  if (q.purchaseOrderId) query = query.eq("purchase_order_id", q.purchaseOrderId);
  if (q.dueFrom) query = query.gte("due_date", q.dueFrom);
  if (q.dueTo) query = query.lte("due_date", q.dueTo);
  query = applyPage(query, q, ["bill_date", "due_date", "total", "status", "bill_number", "created_at"], "bill_date");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getBill(db: Db, id: string) {
  const { data, error } = await db
    .from("supplier_bills")
    .select(`*,
      supplier:suppliers!supplier_bills_supplier_id_fkey(id,name,supplier_number,email,phone,tax_id,payment_terms_days),
      purchase_order:purchase_orders!supplier_bills_purchase_order_id_fkey(id,po_number,status,net_total,tax_total,total),
      event_project:event_projects!supplier_bills_event_project_id_fkey(id,project_number,title),
      rental_order:rental_orders!supplier_bills_rental_order_id_fkey(id,order_number),
      supplier_payments(id,amount,method,paid_at,reference,payment_id)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Supplier bill", id);
  const paymentIds = (data.supplier_payments ?? []).map((p) => p.payment_id).filter((x): x is string => Boolean(x));
  const payments = paymentIds.length
    ? throwIfError(await db.from("payments").select("id,payment_number,status,method,amount,received_at,reference").in("id", paymentIds)) ?? []
    : [];
  return { ...data, payments };
}

/**
 * Reads the purchase order a bill is recorded against. Recording a supplier bill needs `procurement.bills.write`
 * (checked by the route), not `procurement.orders.read`: the accountant records bills without reading the PO
 * list, so the header fields used here are read with the service role.
 */
const poReader = (db: Db): Db => (hasServiceRole() ? supabaseService() : db);

/** Prefill for "Record supplier bill" from a purchase order. */
export async function billPrefillFromPurchaseOrder(db: Db, purchaseOrderId: string) {
  const { data } = await poReader(db).from("purchase_orders").select("id,po_number,supplier_id,event_project_id,rental_order_id,net_total,tax_total,total,currency,status,supplier:suppliers!purchase_orders_supplier_id_fkey(id,name,payment_terms_days)").eq("id", purchaseOrderId).maybeSingle();
  if (!data) return null;
  const { data: existing } = await db.from("supplier_bills").select("id,bill_number,total,status").eq("purchase_order_id", purchaseOrderId).neq("status", "CANCELLED");
  return { ...data, existingBills: existing ?? [] };
}

export async function createBill(db: Db, input: z.output<typeof finance.createBill>, actorId: string) {
  let eventProjectId = input.eventProjectId ?? null;
  let rentalOrderId = input.rentalOrderId ?? null;
  if (input.purchaseOrderId) {
    const { data: po } = await poReader(db).from("purchase_orders").select("id,supplier_id,event_project_id,rental_order_id").eq("id", input.purchaseOrderId).maybeSingle();
    if (!po) throw errors.notFound("Purchase order", input.purchaseOrderId);
    if (po.supplier_id !== input.supplierId) throw errors.validation("The purchase order belongs to another supplier", [{ path: "supplierId", message: "Supplier differs from the purchase order" }]);
    eventProjectId = eventProjectId ?? po.event_project_id;
    rentalOrderId = rentalOrderId ?? po.rental_order_id;
  }
  let dueDate = input.dueDate ?? null;
  if (dueDate === null) {
    const { data: sup } = await db.from("suppliers").select("payment_terms_days").eq("id", input.supplierId).maybeSingle();
    const base = new Date(`${input.billDate ?? todayTunis()}T00:00:00Z`);
    base.setUTCDate(base.getUTCDate() + (sup?.payment_terms_days ?? 30));
    dueDate = base.toISOString().slice(0, 10);
  }
  // total is derived from net + tax by trigger (app.guard_supplier_bill).
  const row: TablesInsert<"supplier_bills"> = {
    bill_number: input.billNumber, supplier_id: input.supplierId, purchase_order_id: input.purchaseOrderId ?? null, event_project_id: eventProjectId, rental_order_id: rentalOrderId,
    bill_date: input.billDate, due_date: dueDate, net_total: n(input.netTotal), tax_total: n(input.taxTotal), total: 0, category: input.category ?? null,
    description: input.description ?? null, notes: input.notes ?? null, status: input.status, created_by: actorId, updated_by: actorId,
  };
  const { data, error } = await db.from("supplier_bills").insert(row).select("id").single();
  if (error) throw check({ data: null, error });
  return { id: data.id };
}

export async function updateBill(db: Db, id: string, input: z.output<typeof finance.updateBill>, actorId: string) {
  const { data: current } = await db.from("supplier_bills").select("id,status").eq("id", id).maybeSingle();
  if (!current) throw errors.notFound("Supplier bill", id);
  const amountsLocked = !["DRAFT", "RECEIVED"].includes(current.status);
  const patch: TablesUpdate<"supplier_bills"> = { updated_by: actorId };
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.description !== undefined) patch.description = input.description ?? null;
  if (input.category !== undefined) patch.category = input.category ?? null;
  if (input.dueDate !== undefined) patch.due_date = input.dueDate ?? null;
  if (input.eventProjectId !== undefined) patch.event_project_id = input.eventProjectId ?? null;
  if (input.rentalOrderId !== undefined) patch.rental_order_id = input.rentalOrderId ?? null;
  const locked = (["billNumber", "supplierId", "purchaseOrderId", "billDate", "netTotal", "taxTotal"] as const).filter((k) => input[k] !== undefined);
  if (locked.length && amountsLocked) throw errors.documentImmutable(`Bill is ${current.status}; ${locked.join(", ")} can no longer change`);
  if (input.billNumber !== undefined) patch.bill_number = input.billNumber;
  if (input.supplierId !== undefined) patch.supplier_id = input.supplierId;
  if (input.purchaseOrderId !== undefined) patch.purchase_order_id = input.purchaseOrderId ?? null;
  if (input.billDate !== undefined) patch.bill_date = input.billDate;
  if (input.netTotal !== undefined) patch.net_total = n(input.netTotal);
  if (input.taxTotal !== undefined) patch.tax_total = n(input.taxTotal);
  const { data, error } = await db.from("supplier_bills").update(patch).eq("id", id).select("id");
  if (error) throw check({ data: null, error });
  if (!data?.length) throw errors.forbidden("You cannot edit this bill");
  return getBill(db, id);
}

export async function transitionBill(db: Db, id: string, status: "APPROVED" | "RECEIVED" | "CANCELLED", reason?: string | null) {
  return check(await db.rpc("transition_supplier_bill", { p_bill_id: id, p_status: status, p_reason: reason ?? undefined }));
}

/** Pays (part of) an approved bill: OUTBOUND payment allocated to the bill through record_payment. */
export async function payBill(db: Db, id: string, input: z.output<typeof finance.payBill>) {
  const { data: bill } = await db.from("supplier_bills").select("id,supplier_id,event_project_id,rental_order_id,currency,status,total,paid_total").eq("id", id).maybeSingle();
  if (!bill) throw errors.notFound("Supplier bill", id);
  return recordPayment(db, {
    direction: "OUTBOUND", method: input.method, amount: input.amount, currency: bill.currency, accountId: input.accountId, supplierId: bill.supplier_id,
    eventProjectId: bill.event_project_id ?? undefined, rentalOrderId: bill.rental_order_id ?? undefined, receivedAt: input.paidAt, reference: input.reference, notes: input.notes,
    allocations: [{ supplierBillId: id, amount: input.amount }],
  });
}

export async function uploadBillDocument(db: Db, id: string, file: File, actorId: string) {
  const { data: bill } = await db.from("supplier_bills").select("id,storage_path").eq("id", id).maybeSingle();
  if (!bill) throw errors.notFound("Supplier bill", id);
  const path = `supplier-bills/${id}/${Date.now()}-${safeFileName(file.name)}`;
  const { error: upErr } = await db.storage.from("documents").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (upErr) throw errors.forbidden(`Upload refused: ${upErr.message}`);
  const { data, error } = await db.from("supplier_bills").update({ storage_path: path, updated_by: actorId }).eq("id", id).select("id");
  if (error || !data?.length) {
    await db.storage.from("documents").remove([path]);
    if (error) throw check({ data: null, error });
    throw errors.forbidden("You cannot attach a document to this bill");
  }
  return { storagePath: path };
}

export async function billDocumentUrl(db: Db, id: string) {
  const { data: bill } = await db.from("supplier_bills").select("id,storage_path").eq("id", id).maybeSingle();
  if (!bill) throw errors.notFound("Supplier bill", id);
  if (!bill.storage_path) throw errors.notFound("Bill document");
  const { data, error } = await db.storage.from("documents").createSignedUrl(bill.storage_path, 600);
  if (error || !data) throw errors.forbidden(`Cannot open the document: ${error?.message ?? "denied"}`);
  return { url: data.signedUrl };
}
