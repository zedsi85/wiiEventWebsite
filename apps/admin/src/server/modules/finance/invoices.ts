import "server-only";
import type { TablesInsert, TablesUpdate } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import { sumMoney, toMoneyString } from "@wiievent/shared/money";
import type { finance } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { generateDocument } from "@/server/pdf/generate";
import { signedDocumentUrl } from "@/server/pdf/storage";
import { queueEmail } from "@/server/email/send";
import { templates } from "@/server/email/templates";
import { formatMoney } from "@wiievent/shared/money";
import { formatTunisDate } from "@wiievent/shared/dates";
import { check, ilike, n, row, todayTunis, type Db } from "./shared";

/* ───────────────────────── Invoices ───────────────────────── */

const INVOICE_LIST_COLUMNS = "id,invoice_number,draft_reference,kind,status,division,customer_id,rental_order_id,event_project_id,currency,issue_date,due_date,net_total,tax_total,total,paid_total,credited_total,balance_due,created_at";

type Filterable = {
  eq(c: string, v: unknown): Filterable; in(c: string, v: unknown[]): Filterable; lt(c: string, v: unknown): Filterable;
  gte(c: string, v: unknown): Filterable; lte(c: string, v: unknown): Filterable; or(f: string): Filterable;
};

function invoiceFilters<T>(query: T, q: z.output<typeof finance.listInvoicesQuery>): T {
  let x = query as unknown as Filterable;
  if (q.q) { const s = ilike(q.q); if (s) x = x.or(`invoice_number.ilike.%${s}%,draft_reference.ilike.%${s}%,notes.ilike.%${s}%`); }
  if (q.status === "OPEN") x = x.in("status", ["ISSUED", "PARTIALLY_PAID"]);
  else if (q.status === "OVERDUE") x = x.in("status", ["ISSUED", "PARTIALLY_PAID"]).lt("due_date", todayTunis());
  else if (q.status) x = x.eq("status", q.status);
  if (q.kind) x = x.eq("kind", q.kind);
  if (q.division) x = x.eq("division", q.division);
  if (q.customerId) x = x.eq("customer_id", q.customerId);
  if (q.rentalOrderId) x = x.eq("rental_order_id", q.rentalOrderId);
  if (q.eventProjectId) x = x.eq("event_project_id", q.eventProjectId);
  if (q.from) x = x.gte("issue_date", q.from);
  if (q.to) x = x.lte("issue_date", q.to);
  return x as unknown as T;
}

export async function listInvoices(db: Db, q: z.output<typeof finance.listInvoicesQuery>) {
  let query = db.from("invoices").select(`${INVOICE_LIST_COLUMNS},customer:customers!invoices_customer_id_fkey(id,display_name,customer_number)`, { count: "exact" });
  query = invoiceFilters(query, q);
  query = applyPage(query, q, ["created_at", "issue_date", "due_date", "total", "balance_due", "invoice_number", "status"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

/** Totals for the filtered invoice list (display only; at most 10 000 rows). */
export async function invoiceListTotals(db: Db, q: z.output<typeof finance.listInvoicesQuery>) {
  const query = invoiceFilters(db.from("invoices").select("status,net_total,total,balance_due,due_date").neq("status", "CANCELLED").limit(10_000), q);
  const rows = throwIfError(await query) ?? [];
  const issued = rows.filter((r) => r.status !== "DRAFT");
  const open = issued.filter((r) => r.status === "ISSUED" || r.status === "PARTIALLY_PAID");
  const today = todayTunis();
  return {
    count: issued.length,
    net: toMoneyString(sumMoney(issued.map((r) => r.net_total))),
    total: toMoneyString(sumMoney(issued.map((r) => r.total))),
    outstanding: toMoneyString(sumMoney(open.map((r) => r.balance_due ?? 0))),
    overdue: toMoneyString(sumMoney(open.filter((r) => r.due_date && r.due_date < today).map((r) => r.balance_due ?? 0))),
  };
}

export async function getInvoice(db: Db, id: string) {
  const { data, error } = await db
    .from("invoices")
    .select(`*,
      customer:customers!invoices_customer_id_fkey(id,display_name,legal_name,customer_number,email,phone,tax_id),
      contact:customer_contacts!invoices_contact_id_fkey(id,first_name,last_name,email,phone),
      rental_order:rental_orders!invoices_rental_order_id_fkey(id,order_number,status,starts_at,ends_at),
      event_project:event_projects!invoices_event_project_id_fkey(id,project_number,title,status),
      document:documents!invoices_document_fk(id,number,storage_path,current_version,updated_at),
      invoice_items(*,equipment:equipment!invoice_items_equipment_id_fkey(id,name,sku)),
      credit_notes(id,credit_note_number,status,total,tax_total,issue_date,reason,created_at),
      payment_allocations(id,amount,created_at,payment:payments!payment_allocations_payment_id_fkey(id,payment_number,method,received_at,status,reference,amount))`)
    .eq("id", id)
    .order("sort_order", { referencedTable: "invoice_items", ascending: true })
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Invoice", id);
  return data;
}

/**
 * An invoice is dated the day it is issued (issue_invoice sets the Tunis date and ignores what the draft holds),
 * so numbers and dates stay in order. The API therefore refuses any other issue date instead of silently
 * dropping it, and a due date that is already past.
 */
function assertInvoiceDates(input: { issueDate?: string | null; dueDate?: string | null }) {
  const today = todayTunis();
  if (input.issueDate && input.issueDate !== today) {
    throw errors.validation("An invoice is dated the day it is issued; the issue date cannot be chosen", [{ path: "issueDate", message: `Leave empty: the issue date is set when the invoice is issued (today is ${today})` }]);
  }
  if (input.dueDate && input.dueDate < today) {
    throw errors.validation("The due date cannot be in the past", [{ path: "dueDate", message: `Choose ${today} or later` }]);
  }
}

export async function createInvoice(db: Db, input: z.output<typeof finance.createInvoice>, actorId: string) {
  if (input.source === "RENTAL_ORDER") {
    // One final invoice per order (same rule as the rental order page): a second one would bill every line again.
    if (input.kind === "FINAL") {
      const { data: existing } = await db.from("invoices").select("id,invoice_number,status").eq("rental_order_id", input.rentalOrderId).eq("kind", "FINAL").neq("status", "CANCELLED").limit(1).maybeSingle();
      if (existing) throw errors.conflict(`This order already has a final invoice (${existing.invoice_number ?? "draft"}); cancel or delete it before creating another`, { invoiceId: existing.id, status: existing.status });
    }
    const inv = row(check(await db.rpc("create_invoice_from_rental_order", { p_order_id: input.rentalOrderId, p_kind: input.kind })), "Invoice");
    return { id: inv.id };
  }
  if (input.source === "EVENT_PROJECT") {
    // One final invoice per project (same rule as the project's Finance tab): a second one would bill every line again.
    if (input.kind === "FINAL") {
      const { data: existing } = await db.from("invoices").select("id,invoice_number,status").eq("event_project_id", input.eventProjectId).eq("kind", "FINAL").neq("status", "CANCELLED").limit(1).maybeSingle();
      if (existing) throw errors.conflict(`This project already has a final invoice (${existing.invoice_number ?? "draft"}); cancel or delete it before creating another`, { invoiceId: existing.id, status: existing.status });
    }
    const inv = row(check(await db.rpc("create_invoice_from_event_project", { p_project_id: input.eventProjectId, p_kind: input.kind, p_percent: input.percent })), "Invoice");
    return { id: inv.id };
  }
  assertInvoiceDates(input);
  const { data: cust } = await db.from("customers").select("id,payment_terms_days").eq("id", input.customerId).maybeSingle();
  if (!cust) throw errors.notFound("Customer", input.customerId);
  const insert: TablesInsert<"invoices"> = {
    customer_id: input.customerId, contact_id: input.contactId ?? null, division: input.division, kind: input.kind,
    issue_date: null, due_date: input.dueDate ?? null,
    payment_terms: input.paymentTerms ?? (cust.payment_terms_days != null ? `Paiement à ${cust.payment_terms_days} jours` : null),
    notes: input.notes ?? null, rental_order_id: input.rentalOrderId ?? null, event_project_id: input.eventProjectId ?? null, created_by: actorId,
  };
  const { data, error } = await db.from("invoices").insert(insert).select("id").single();
  if (error) throw check({ data: null, error });
  return { id: data.id };
}

export async function updateInvoice(db: Db, id: string, input: z.output<typeof finance.updateInvoice>, actorId: string) {
  const { data: inv } = await db.from("invoices").select("id,status").eq("id", id).maybeSingle();
  if (!inv) throw errors.notFound("Invoice", id);
  const patch: TablesUpdate<"invoices"> = { updated_by: actorId };
  if (input.internalNotes !== undefined) patch.internal_notes = input.internalNotes ?? null;
  if (inv.status === "DRAFT") {
    assertInvoiceDates(input);
    if (input.contactId !== undefined) patch.contact_id = input.contactId;
    if (input.kind !== undefined) patch.kind = input.kind;
    if (input.division !== undefined) patch.division = input.division;
    if (input.issueDate !== undefined) patch.issue_date = null; // set by issue_invoice
    if (input.dueDate !== undefined) patch.due_date = input.dueDate;
    if (input.paymentTerms !== undefined) patch.payment_terms = input.paymentTerms ?? null;
    if (input.notes !== undefined) patch.notes = input.notes ?? null;
  } else {
    const frozen = (["contactId", "kind", "division", "issueDate", "dueDate", "paymentTerms", "notes"] as const).filter((k) => input[k] !== undefined);
    if (frozen.length) throw errors.documentImmutable(`Invoice is ${inv.status}; only internal notes can change (${frozen.join(", ")} are frozen)`);
  }
  check(await db.from("invoices").update(patch).eq("id", id));
  return getInvoice(db, id);
}

export async function deleteDraftInvoice(db: Db, id: string) {
  const { data: inv } = await db.from("invoices").select("id,status,invoice_items(source_type,source_id)").eq("id", id).maybeSingle();
  if (!inv) throw errors.notFound("Invoice", id);
  if (inv.status !== "DRAFT") throw errors.documentImmutable("Only draft invoices can be deleted; cancel issued invoices instead");
  const incidentIds = (inv.invoice_items ?? []).filter((i) => i.source_type === "RENTAL_INCIDENT" && i.source_id).map((i) => i.source_id!);
  const { data: deleted, error } = await db.from("invoices").delete().eq("id", id).select("id");
  if (error) throw check({ data: null, error });
  if (!deleted?.length) throw errors.forbidden("You cannot delete this invoice");
  // Incident charges become billable again (best effort: requires rental.incidents.write).
  if (incidentIds.length) await db.from("rental_incidents").update({ invoiced: false }).in("id", incidentIds);
  return { deleted: true };
}

/* ── Lines ── */

async function assertDraftInvoice(db: Db, id: string) {
  const { data } = await db.from("invoices").select("id,status").eq("id", id).maybeSingle();
  if (!data) throw errors.notFound("Invoice", id);
  if (data.status !== "DRAFT") throw errors.documentImmutable(`Invoice is ${data.status}; issued invoices are immutable (use a credit note)`);
}

async function defaultTaxRateId(db: Db): Promise<string | null> {
  const { data } = await db.from("tax_rates").select("id").eq("is_default", true).eq("is_active", true).limit(1).maybeSingle();
  return data?.id ?? null;
}

export async function addInvoiceItem(db: Db, invoiceId: string, input: z.output<typeof finance.invoiceItem>) {
  await assertDraftInvoice(db, invoiceId);
  let sort = input.sortOrder;
  if (sort === undefined) {
    const { data: last } = await db.from("invoice_items").select("sort_order").eq("invoice_id", invoiceId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
    sort = (last?.sort_order ?? 0) + 1;
  }
  const taxRateId = input.taxRateId === undefined ? await defaultTaxRateId(db) : input.taxRateId;
  const insert: TablesInsert<"invoice_items"> = {
    invoice_id: invoiceId, description: input.description, equipment_id: input.equipmentId ?? null, quantity: input.quantity, unit: input.unit,
    unit_price: n(input.unitPrice), discount_percent: input.discountPercent, discount_amount: n(input.discountAmount), tax_rate_id: taxRateId,
    tax_rate_percent: taxRateId ? undefined : 0, source_type: "MANUAL", sort_order: sort,
  };
  const { data, error } = await db.from("invoice_items").insert(insert).select("*").single();
  if (error) throw check({ data: null, error });
  return data;
}

export async function updateInvoiceItem(db: Db, invoiceId: string, itemId: string, input: z.output<typeof finance.updateInvoiceItem>) {
  await assertDraftInvoice(db, invoiceId);
  const patch: TablesUpdate<"invoice_items"> = {};
  if (input.description !== undefined) patch.description = input.description;
  if (input.equipmentId !== undefined) patch.equipment_id = input.equipmentId ?? null;
  if (input.quantity !== undefined) patch.quantity = input.quantity;
  if (input.unit !== undefined) patch.unit = input.unit;
  if (input.unitPrice !== undefined) patch.unit_price = n(input.unitPrice);
  if (input.discountPercent !== undefined) patch.discount_percent = input.discountPercent;
  if (input.discountAmount !== undefined) patch.discount_amount = n(input.discountAmount);
  if (input.taxRateId !== undefined) { patch.tax_rate_id = input.taxRateId ?? null; if (!input.taxRateId) patch.tax_rate_percent = 0; }
  if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;
  const { data, error } = await db.from("invoice_items").update(patch).eq("id", itemId).eq("invoice_id", invoiceId).select("*").maybeSingle();
  if (error) throw check({ data: null, error });
  if (!data) throw errors.notFound("Invoice line", itemId);
  return data;
}

export async function deleteInvoiceItem(db: Db, invoiceId: string, itemId: string) {
  await assertDraftInvoice(db, invoiceId);
  check(await db.from("invoice_items").delete().eq("id", itemId).eq("invoice_id", invoiceId));
  return { deleted: true };
}

/* ── Workflow ── */

export async function issueInvoice(db: Db, id: string) {
  check(await db.rpc("issue_invoice", { p_invoice_id: id }));
  // Re-read: a deposit kept for damage is applied by a trigger after issue_invoice returns its row.
  return check(await db.from("invoices").select("*").eq("id", id).single());
}

export async function cancelInvoice(db: Db, id: string, reason: string) {
  return check(await db.rpc("cancel_invoice", { p_invoice_id: id, p_reason: reason }));
}

/** Signed URL of the INVOICE PDF; generates (or regenerates) the document when needed. */
export async function invoicePdf(db: Db, id: string, actorId: string | undefined, regenerate = false) {
  const { data: inv } = await db.from("invoices").select("id,status,invoice_number,draft_reference,document:documents!invoices_document_fk(id,number,storage_path,current_version)").eq("id", id).maybeSingle();
  if (!inv) throw errors.notFound("Invoice", id);
  const label = inv.invoice_number ?? inv.draft_reference;
  const doc = inv.document as { id: string; number: string | null; storage_path: string; current_version: number } | null;
  let path = doc?.storage_path;
  let version = doc?.current_version ?? 0;
  if (!doc || regenerate || inv.status === "DRAFT" || doc.number !== label) {
    const stored = await generateDocument("INVOICE", id, actorId, db);
    path = stored.storagePath; version = stored.version;
  }
  const url = await signedDocumentUrl(path!, 600, `${label}.pdf`);
  return { url, version, number: label };
}

export async function sendInvoice(db: Db, id: string, input: z.output<typeof finance.sendInvoice>, actorId: string) {
  const { data: inv } = await db
    .from("invoices")
    .select("id,status,invoice_number,total,currency,due_date,customer_id,customer:customers!invoices_customer_id_fkey(display_name,email),contact:customer_contacts!invoices_contact_id_fkey(first_name,last_name,email)")
    .eq("id", id).maybeSingle();
  if (!inv) throw errors.notFound("Invoice", id);
  if (inv.status === "DRAFT" || inv.status === "CANCELLED" || !inv.invoice_number) throw errors.conflict(`Invoice is ${inv.status}; only issued invoices can be sent`);
  const customer = inv.customer as { display_name: string; email: string | null } | null;
  const contact = inv.contact as { first_name: string; last_name: string; email: string | null } | null;
  let to = input.to ?? [];
  if (!to.length) {
    if (contact?.email) to = [contact.email];
    else {
      const { data: billing } = await db.from("customer_contacts").select("email").eq("customer_id", inv.customer_id).eq("receives_invoices", true).not("email", "is", null);
      to = (billing ?? []).map((c) => c.email!).filter(Boolean);
      if (!to.length && customer?.email) to = [customer.email];
    }
  }
  if (!to.length) throw errors.validation("No recipient e-mail: add a contact that receives invoices or enter an address");
  const pdf = await invoicePdf(db, id, actorId);
  // A longer-lived link for the customer (7 days).
  const { data: doc } = await db.from("invoices").select("document:documents!invoices_document_fk(storage_path)").eq("id", id).single();
  const storagePath = (doc?.document as { storage_path: string } | null)?.storage_path;
  const link = storagePath ? await signedDocumentUrl(storagePath, 7 * 24 * 3600, `${pdf.number}.pdf`) : pdf.url;
  const tpl = templates.invoiceIssued({
    contactName: contact ? `${contact.first_name} ${contact.last_name}`.trim() : customer?.display_name ?? "",
    number: inv.invoice_number, total: formatMoney(inv.total, inv.currency), dueDate: formatTunisDate(inv.due_date) || "—",
  });
  const extra = `${input.message ? `<p>${escape(input.message)}</p>` : ""}<p><a href="${link}" style="color:#5466FF;font-weight:700">Télécharger la facture ${inv.invoice_number} (PDF)</a><br><span style="font-size:12px;color:#76767F">Lien valable 7 jours.</span></p>`;
  const html = tpl.html.includes("</div>") ? tpl.html.replace("</div>", `${extra}</div>`) : tpl.html + extra;
  let emailLogId: string;
  try {
    emailLogId = await queueEmail({ to, subject: tpl.subject, html, template: "invoiceIssued", entityType: "invoice", entityId: id, payload: { invoiceNumber: inv.invoice_number } });
  } catch (e) {
    throw errors.integrationUnavailable(`E-mail (${(e as Error).message})`);
  }
  return { emailLogId, to, number: inv.invoice_number };
}

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/* ───────────────────────── Credit notes ───────────────────────── */

export async function listCreditNotes(db: Db, q: z.output<typeof finance.listCreditNotesQuery>) {
  let query = db.from("credit_notes").select("id,credit_note_number,status,invoice_id,customer_id,currency,issue_date,reason,net_total,tax_total,total,created_at,invoice:invoices!credit_notes_invoice_id_fkey(id,invoice_number),customer:customers!credit_notes_customer_id_fkey(id,display_name)", { count: "exact" });
  if (q.q) { const s = ilike(q.q); if (s) query = query.or(`credit_note_number.ilike.%${s}%,reason.ilike.%${s}%`); }
  if (q.status) query = query.eq("status", q.status);
  if (q.invoiceId) query = query.eq("invoice_id", q.invoiceId);
  if (q.customerId) query = query.eq("customer_id", q.customerId);
  query = applyPage(query, q, ["created_at", "issue_date", "total", "credit_note_number"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getCreditNote(db: Db, id: string) {
  const { data, error } = await db
    .from("credit_notes")
    .select(`*,
      invoice:invoices!credit_notes_invoice_id_fkey(id,invoice_number,status,total,credited_total,paid_total,balance_due,issue_date,currency),
      customer:customers!credit_notes_customer_id_fkey(id,display_name,customer_number),
      document:documents!credit_notes_document_fk(id,number,storage_path,current_version),
      credit_note_items(*)`)
    .eq("id", id)
    .order("sort_order", { referencedTable: "credit_note_items", ascending: true })
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Credit note", id);
  return data;
}

export async function createCreditNote(db: Db, invoiceId: string, input: z.output<typeof finance.createCreditNote>) {
  if (input.mode === "CUSTOM") {
    const cn = row(check(await db.rpc("create_credit_note", {
      p_invoice_id: invoiceId, p_reason: input.reason,
      p_items: (input.items ?? []).map((i) => ({ description: i.description, quantity: i.quantity, unitPrice: i.unitPrice, taxRatePercent: i.taxRatePercent })),
    })), "Credit note");
    return { id: cn.id };
  }
  // FULL / LINES: create an empty credit note, then copy invoice lines with every pricing field
  // (the SQL helper's JSON path drops discounts). "Deposit already invoiced" lines (negative
  // quantity) are copied with a positive quantity and a negative unit price.
  let items = throwIfError(await db.from("invoice_items").select("*").eq("invoice_id", invoiceId).order("sort_order")) ?? [];
  if (input.mode === "LINES") {
    const wanted = new Set(input.itemIds ?? []);
    items = items.filter((i) => wanted.has(i.id));
    if (!items.length) throw errors.validation("None of the selected lines belong to this invoice");
  }
  const cn = row(check(await db.rpc("create_credit_note", { p_invoice_id: invoiceId, p_reason: input.reason, p_items: [] })), "Credit note");
  if (items.length) {
    const rows: TablesInsert<"credit_note_items">[] = items.map((i, idx) => {
      const negative = Math.sign(i.quantity) * Math.sign(i.unit_price) < 0;
      return {
        credit_note_id: cn.id, description: i.description, quantity: Math.abs(i.quantity), unit_price: negative ? -Math.abs(i.unit_price) : Math.abs(i.unit_price),
        discount_percent: i.discount_percent, discount_amount: i.discount_amount, tax_rate_id: i.tax_rate_id, tax_rate_percent: i.tax_rate_percent, sort_order: idx + 1,
      };
    });
    const { error } = await db.from("credit_note_items").insert(rows);
    if (error) {
      await db.from("credit_notes").delete().eq("id", cn.id);
      throw check({ data: null, error });
    }
  }
  return { id: cn.id };
}

async function assertDraftCreditNote(db: Db, id: string) {
  const { data } = await db.from("credit_notes").select("id,status").eq("id", id).maybeSingle();
  if (!data) throw errors.notFound("Credit note", id);
  if (data.status !== "DRAFT") throw errors.documentImmutable(`Credit note is ${data.status} and immutable`);
}

export async function addCreditNoteItem(db: Db, id: string, input: z.output<typeof finance.creditNoteItem>) {
  await assertDraftCreditNote(db, id);
  const { data: last } = await db.from("credit_note_items").select("sort_order").eq("credit_note_id", id).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await db.from("credit_note_items").insert({
    credit_note_id: id, description: input.description, quantity: input.quantity, unit_price: n(input.unitPrice), discount_percent: input.discountPercent,
    discount_amount: n(input.discountAmount), tax_rate_id: input.taxRateId ?? null, tax_rate_percent: input.taxRatePercent ?? 0, sort_order: (last?.sort_order ?? 0) + 1,
  }).select("*").single();
  if (error) throw check({ data: null, error });
  return data;
}

export async function updateCreditNoteItem(db: Db, id: string, itemId: string, input: z.output<typeof finance.updateCreditNoteItem>) {
  await assertDraftCreditNote(db, id);
  const patch: TablesUpdate<"credit_note_items"> = {};
  if (input.description !== undefined) patch.description = input.description;
  if (input.quantity !== undefined) patch.quantity = input.quantity;
  if (input.unitPrice !== undefined) patch.unit_price = n(input.unitPrice);
  if (input.discountPercent !== undefined) patch.discount_percent = input.discountPercent;
  if (input.discountAmount !== undefined) patch.discount_amount = n(input.discountAmount);
  if (input.taxRateId !== undefined) { patch.tax_rate_id = input.taxRateId ?? null; if (!input.taxRateId && input.taxRatePercent === undefined) patch.tax_rate_percent = 0; }
  if (input.taxRatePercent !== undefined) patch.tax_rate_percent = input.taxRatePercent;
  const { data, error } = await db.from("credit_note_items").update(patch).eq("id", itemId).eq("credit_note_id", id).select("*").maybeSingle();
  if (error) throw check({ data: null, error });
  if (!data) throw errors.notFound("Credit note line", itemId);
  return data;
}

export async function deleteCreditNoteItem(db: Db, id: string, itemId: string) {
  await assertDraftCreditNote(db, id);
  check(await db.from("credit_note_items").delete().eq("id", itemId).eq("credit_note_id", id));
  return { deleted: true };
}

export async function deleteDraftCreditNote(db: Db, id: string) {
  await assertDraftCreditNote(db, id);
  const { data, error } = await db.from("credit_notes").delete().eq("id", id).select("id");
  if (error) throw check({ data: null, error });
  if (!data?.length) throw errors.forbidden("You cannot delete this credit note");
  return { deleted: true };
}

export async function issueCreditNote(db: Db, id: string) {
  return check(await db.rpc("issue_credit_note", { p_credit_note_id: id }));
}

export async function creditNotePdf(db: Db, id: string, actorId: string | undefined, regenerate = false) {
  const { data: cn } = await db.from("credit_notes").select("id,status,credit_note_number,document:documents!credit_notes_document_fk(id,number,storage_path,current_version)").eq("id", id).maybeSingle();
  if (!cn) throw errors.notFound("Credit note", id);
  const label = cn.credit_note_number ?? `AVOIR-BROUILLON-${cn.id.slice(0, 8)}`;
  const doc = cn.document as { number: string | null; storage_path: string; current_version: number } | null;
  let path = doc?.storage_path;
  let version = doc?.current_version ?? 0;
  if (!doc || regenerate || cn.status === "DRAFT" || doc.number !== label) {
    const stored = await generateDocument("CREDIT_NOTE", id, actorId, db);
    path = stored.storagePath; version = stored.version;
  }
  return { url: await signedDocumentUrl(path!, 600, `${label}.pdf`), version, number: label };
}
