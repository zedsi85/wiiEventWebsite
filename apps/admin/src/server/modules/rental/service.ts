import "server-only";
import type { TablesUpdate, TypedSupabaseClient } from "@wiievent/database";
import type { Json } from "@wiievent/database/types";
import { AppError, errors, isAppError } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import { dec, toMoneyString } from "@wiievent/shared/money";
import { formatTunisDate, tunisDayEndUtc, tunisDayStartUtc } from "@wiievent/shared/dates";
import type { rental } from "@wiievent/validation";
import type { z } from "zod";
import { hasAnyPermission, type Actor } from "@/lib/permissions";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { signedDocumentUrl } from "@/server/pdf/storage";
import { queueEmail } from "@/server/email/send";
import { templates } from "@/server/email/templates";
import { parseRange, searchTerm, toRange, type InsufficientLine } from "@/components/rental/utils";
import { generatePickListPdf, generateQuotationPdf, type PickListJson } from "./documents";

type Db = TypedSupabaseClient;
type In<T extends z.ZodType> = z.output<T>;

/** Overlap filter on [starts_at, ends_at) for an inclusive Tunis day window. */
function periodWindow(from?: string, to?: string) {
  return { fromUtc: from ? tunisDayStartUtc(from) : null, toUtc: to ? tunisDayEndUtc(to) : null };
}

/* ═════════════════════════ Lookups ═════════════════════════ */

export async function searchEquipment(db: Db, q: string, limit = 15) {
  let query = db.from("equipment").select("id,sku,name,tracking_type,unit,is_active,is_rentable,category:equipment_categories(name)").eq("is_active", true).eq("is_rentable", true).order("name").limit(limit);
  const t = searchTerm(q);
  if (t) query = query.or(`name.ilike.%${t}%,sku.ilike.%${t}%`);
  const { data, error } = await query;
  if (error) throw errors.internal(error.message);
  return (data ?? []).map((e) => ({ id: e.id, sku: e.sku, name: e.name, trackingType: e.tracking_type, unit: e.unit, category: (e.category as { name: string } | null)?.name ?? null }));
}

export async function listTaxRates(db: Db) {
  const { data, error } = await db.from("tax_rates").select("id,code,name,rate_percent,is_default").eq("is_active", true).order("rate_percent", { ascending: false });
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

export async function listWarehouses(db: Db) {
  const { data } = await db.from("warehouses").select("id,code,name,is_default").eq("is_active", true).order("name");
  return data ?? [];
}

export interface AssignableUser { id: string; full_name: string; email: string }
type UntypedRpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string; details?: string; hint?: string } | null }>;

/** Users who can process rental requests (migration 0017; profiles RLS hides colleagues otherwise). */
export async function assignableUsers(db: Db): Promise<AssignableUser[]> {
  const rpc = db.rpc.bind(db) as unknown as UntypedRpc;
  const { data, error } = await rpc("rental_assignable_users");
  if (error) return [];
  return (data ?? []) as AssignableUser[];
}

export async function availabilityCalendar(db: Db, q: In<typeof rental.availabilityCalendarQuery>) {
  const warehouseId = q.warehouseId ?? (await defaultWarehouseId(db));
  if (!warehouseId) throw errors.validation("No warehouse configured");
  const days = throwIfError(await db.rpc("availability_calendar", { p_equipment_id: q.equipmentId, p_warehouse_id: warehouseId, p_from: q.from, p_to: q.to }));
  return { equipmentId: q.equipmentId, warehouseId, days: days ?? [] };
}

async function defaultWarehouseId(db: Db): Promise<string | null> {
  const { data } = await db.from("warehouses").select("id").eq("is_default", true).limit(1).maybeSingle();
  return data?.id ?? null;
}

/* ═════════════════════════ Requests ═════════════════════════ */

const REQUEST_COLUMNS = "id,request_number,kind,status,source,customer_id,lead_id,contact_name,contact_email,contact_phone,company_name,customer_type,starts_at,ends_at,delivery_required,delivery_address,venue_name,event_type,notes,internal_notes,currency,estimated_subtotal,estimated_total,assigned_to,converted_quotation_id,converted_order_id,declined_reason,created_at,updated_at";

export async function listRequests(db: Db, q: In<typeof rental.listRequestsQuery>) {
  let query = db.from("rental_requests").select(`${REQUEST_COLUMNS},customer:customers(id,display_name),rental_request_items(count)`, { count: "exact" });
  const t = searchTerm(q.q);
  if (t) query = query.or(`request_number.ilike.%${t}%,contact_name.ilike.%${t}%,company_name.ilike.%${t}%,contact_email.ilike.%${t}%,contact_phone.ilike.%${t}%`);
  if (q.kind) query = query.eq("kind", q.kind);
  if (q.status) query = query.eq("status", q.status);
  if (q.assignedTo) query = query.eq("assigned_to", q.assignedTo);
  const w = periodWindow(q.from, q.to);
  if (w.fromUtc) query = query.gt("ends_at", w.fromUtc);
  if (w.toUtc) query = query.lt("starts_at", w.toUtc);
  query = applyPage(query, q, ["created_at", "starts_at", "request_number", "status", "estimated_total", "contact_name"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getRequest(db: Db, id: string) {
  const { data, error } = await db
    .from("rental_requests")
    .select(`${REQUEST_COLUMNS},customer:customers(id,display_name,customer_number,email,phone,type),rental_request_items(id,equipment_id,quantity,days,unit_period_price,line_total,availability_ok,notes,sort_order,equipment(id,sku,name,tracking_type))`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Rental request", id);
  const items = [...(data.rental_request_items ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  return { ...data, rental_request_items: items };
}

/** Live availability (check_availability_many) for every line of a request, in the default warehouse. */
export async function requestAvailability(db: Db, request: { starts_at: string; ends_at: string; rental_request_items: { equipment_id: string; quantity: number }[] }) {
  if (!request.rental_request_items.length) return [];
  const items = request.rental_request_items.map((i) => ({ equipmentId: i.equipment_id, quantity: i.quantity, startsAt: request.starts_at, endsAt: request.ends_at }));
  const { data, error } = await db.rpc("check_availability_many", { p_items: items as unknown as Json });
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

export async function createRequest(db: Db, input: In<typeof rental.createRequest>, idempotencyKey?: string | null) {
  const payload = {
    ...input,
    idempotencyKey: idempotencyKey ?? undefined,
    items: input.items.map((i) => ({ equipmentId: i.equipmentId, quantity: i.quantity, notes: i.notes })),
  };
  const r = throwIfError(await db.rpc("submit_rental_request", { p_payload: payload as unknown as Json }));
  return getRequest(db, (r as { id: string }).id);
}

export async function updateRequest(db: Db, id: string, input: In<typeof rental.updateRequest>, actorId: string) {
  const patch: TablesUpdate<"rental_requests"> = { updated_by: actorId };
  if (input.assignedTo !== undefined) patch.assigned_to = input.assignedTo;
  if (input.internalNotes !== undefined) patch.internal_notes = input.internalNotes ?? null;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.status !== undefined) {
    const current = await getRequest(db, id);
    if (!["NEW", "REVIEWING"].includes(current.status)) throw errors.invalidTransition(current.status, input.status, "request");
    patch.status = input.status;
  }
  const { data, error } = await db.from("rental_requests").update(patch).eq("id", id).select("id").maybeSingle();
  if (error) throw throwable(error);
  if (!data) throw errors.notFound("Rental request", id);
  return getRequest(db, id);
}

export async function identifyRequestCustomer(db: Db, id: string, customerId?: string) {
  throwIfError(await db.rpc("identify_request_customer", { p_request_id: id, p_customer_id: customerId }));
  return getRequest(db, id);
}

export async function createQuotationFromRequest(db: Db, id: string) {
  // create_quotation_from_request sets the request back to QUOTED whatever its state: a declined, cancelled or
  // already ordered request must stay as it is.
  const { data: r } = await db.from("rental_requests").select("status").eq("id", id).maybeSingle();
  if (r && ["DECLINED", "CANCELLED", "CONVERTED"].includes(r.status)) {
    throw new AppError("INVALID_STATE_TRANSITION", `Request is ${r.status}; it can no longer be quoted${r.status === "CONVERTED" ? " (revise its quotation or record a new request)" : ""}`, { from: r.status, to: "QUOTED" });
  }
  const q = throwIfError(await db.rpc("create_quotation_from_request", { p_request_id: id })) as { id: string; quotation_number: string };
  return { id: q.id, quotationNumber: q.quotation_number };
}

/** No SQL workflow exists for declining: guarded status update + lead marked LOST (best effort). */
export async function declineRequest(db: Db, id: string, reason: string, actorId: string) {
  const r = await getRequest(db, id);
  if (!["NEW", "REVIEWING", "QUOTED"].includes(r.status)) throw errors.invalidTransition(r.status, "DECLINED", "request");
  const { error } = await db.from("rental_requests").update({ status: "DECLINED", declined_reason: reason, updated_by: actorId }).eq("id", id).in("status", ["NEW", "REVIEWING", "QUOTED"]);
  if (error) throw throwable(error);
  if (r.lead_id) await db.from("leads").update({ status: "LOST", lost_reason: reason }).eq("id", r.lead_id).not("status", "in", "(WON,LOST)");
  return getRequest(db, id);
}

/* ═════════════════════════ Quotations ═════════════════════════ */

const QUOTATION_COLUMNS = "id,quotation_number,request_id,customer_id,contact_id,status,version,supersedes_id,currency,starts_at,ends_at,warehouse_id,delivery_required,delivery_address,subtotal,discount_total,net_total,tax_total,total,deposit_amount,valid_until,payment_terms,terms_and_conditions,notes,internal_notes,sent_at,sent_to_email,accepted_at,accepted_by_name,acceptance_method,rejected_at,rejection_reason,document_id,converted_order_id,created_at,updated_at";

export async function listQuotations(db: Db, q: In<typeof rental.listQuotationsQuery>) {
  let query = db.from("rental_quotations").select(`${QUOTATION_COLUMNS},customer:customers(id,display_name,customer_number)`, { count: "exact" });
  const t = searchTerm(q.q);
  if (t) query = query.or(`quotation_number.ilike.%${t}%,sent_to_email.ilike.%${t}%,accepted_by_name.ilike.%${t}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.customerId) query = query.eq("customer_id", q.customerId);
  const w = periodWindow(q.from, q.to);
  if (w.fromUtc) query = query.gt("ends_at", w.fromUtc);
  if (w.toUtc) query = query.lt("starts_at", w.toUtc);
  query = applyPage(query, q, ["created_at", "quotation_number", "status", "total", "starts_at", "valid_until"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getQuotation(db: Db, id: string) {
  const { data, error } = await db
    .from("rental_quotations")
    .select(`${QUOTATION_COLUMNS},customer:customers(id,display_name,customer_number,email,phone,type),request:rental_requests!rental_quotations_request_id_fkey(id,request_number,contact_name,contact_email),rental_quotation_items(id,equipment_id,description,quantity,days,daily_rate,unit_price,discount_percent,discount_amount,tax_rate_id,tax_rate_percent,gross,discount,net,tax,total,is_optional,sort_order,notes,equipment(id,sku,name,tracking_type))`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Quotation", id);
  const items = [...(data.rental_quotation_items ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const [contacts, versions] = await Promise.all([
    db.from("customer_contacts").select("id,first_name,last_name,email,phone,is_primary").eq("customer_id", data.customer_id).order("is_primary", { ascending: false }),
    quotationVersions(db, data),
  ]);
  return { ...data, rental_quotation_items: items, contacts: contacts.data ?? [], versions };
}

async function quotationVersions(db: Db, q: { id: string; request_id: string | null; supersedes_id: string | null }) {
  const cols = "id,quotation_number,version,status,total,currency,sent_at,created_at,supersedes_id";
  if (q.request_id) {
    const { data } = await db.from("rental_quotations").select(cols).eq("request_id", q.request_id).order("version", { ascending: false }).order("created_at", { ascending: false });
    return data ?? [];
  }
  // No request: walk the supersedes chain in both directions (bounded).
  const seen = new Map<string, NonNullable<Awaited<ReturnType<typeof fetchOne>>>>();
  async function fetchOne(id: string) { return (await db.from("rental_quotations").select(cols).eq("id", id).maybeSingle()).data; }
  let cursor: string | null = q.id;
  for (let i = 0; cursor && i < 20; i++) {
    const row = await fetchOne(cursor);
    if (!row || seen.has(row.id)) break;
    seen.set(row.id, row);
    cursor = row.supersedes_id;
  }
  let parent = q.id;
  for (let i = 0; i < 20; i++) {
    const { data } = await db.from("rental_quotations").select(cols).eq("supersedes_id", parent).limit(1).maybeSingle();
    if (!data || seen.has(data.id)) break;
    seen.set(data.id, data);
    parent = data.id;
  }
  return [...seen.values()].sort((a, b) => b.version - a.version);
}

async function loadQuotationHeader(db: Db, id: string) {
  const { data, error } = await db.from("rental_quotations").select("id,status,customer_id,starts_at,ends_at,currency,deposit_amount,quotation_number").eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Quotation", id);
  return data;
}

function assertDraft(status: string) {
  if (status !== "DRAFT") throw errors.documentImmutable(`Quotation is ${status}; create a new version to change it`);
}

export async function updateQuotation(db: Db, id: string, input: In<typeof rental.updateQuotation>, actorId: string) {
  const q = await loadQuotationHeader(db, id);
  const onlyInternal = Object.entries(input).every(([k, v]) => v === undefined || k === "internalNotes");
  if (!onlyInternal) assertDraft(q.status);
  const patch: TablesUpdate<"rental_quotations"> = { updated_by: actorId };
  if (input.startsAt !== undefined) patch.starts_at = input.startsAt;
  if (input.endsAt !== undefined) patch.ends_at = input.endsAt;
  const startsAt = input.startsAt ?? q.starts_at;
  const endsAt = input.endsAt ?? q.ends_at;
  if (new Date(endsAt) <= new Date(startsAt)) throw errors.validation("endsAt must be after startsAt");
  if (input.depositAmount !== undefined) patch.deposit_amount = Number(input.depositAmount);
  if (input.validUntil !== undefined) patch.valid_until = input.validUntil;
  if (input.paymentTerms !== undefined) patch.payment_terms = input.paymentTerms ?? null;
  if (input.termsAndConditions !== undefined) patch.terms_and_conditions = input.termsAndConditions ?? null;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.internalNotes !== undefined) patch.internal_notes = input.internalNotes ?? null;
  if (input.deliveryRequired !== undefined) patch.delivery_required = input.deliveryRequired;
  if (input.deliveryAddress !== undefined) patch.delivery_address = (input.deliveryAddress ?? null) as Json;
  if (input.contactId !== undefined) patch.contact_id = input.contactId;
  const { error } = await db.from("rental_quotations").update(patch).eq("id", id);
  if (error) throw throwable(error);
  const periodChanged = (input.startsAt !== undefined && input.startsAt !== q.starts_at) || (input.endsAt !== undefined && input.endsAt !== q.ends_at);
  if (periodChanged) await repriceQuotation(db, id, { recomputeDeposit: input.depositAmount === undefined });
  return getQuotation(db, id);
}

async function priceLine(db: Db, equipmentId: string, startsAt: string, endsAt: string, quantity: number, customerId: string, currency: string) {
  const { data: c } = await db.from("customers").select("type").eq("id", customerId).maybeSingle();
  const rows = throwIfError(await db.rpc("price_rental_line", {
    p_equipment_id: equipmentId, p_period: toRange(startsAt, endsAt), p_quantity: Math.max(1, Math.round(quantity)), p_customer_type: c?.type ?? undefined, p_currency: currency,
  }));
  const pr = rows?.[0];
  if (!pr) throw errors.notFound("Pricing for equipment", equipmentId);
  return pr;
}

async function defaultTaxRate(db: Db) {
  const { data } = await db.from("tax_rates").select("id,rate_percent").eq("is_default", true).eq("is_active", true).limit(1).maybeSingle();
  return data;
}

async function nextSortOrder(db: Db, quotationId: string) {
  const { data } = await db.from("rental_quotation_items").select("sort_order").eq("quotation_id", quotationId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  return (data?.sort_order ?? 0) + 1;
}

export async function addQuotationItem(db: Db, id: string, input: In<typeof rental.addQuotationItem>) {
  const q = await loadQuotationHeader(db, id);
  assertDraft(q.status);
  const tax = input.taxRateId === undefined ? await defaultTaxRate(db) : null;
  const taxRateId = input.taxRateId === undefined ? tax?.id ?? null : input.taxRateId;
  const sort = await nextSortOrder(db, id);
  const common = {
    quotation_id: id, quantity: input.quantity, discount_percent: input.discountPercent ?? 0, discount_amount: input.discountAmount ? Number(input.discountAmount) : 0,
    tax_rate_id: taxRateId, tax_rate_percent: taxRateId ? Number(tax?.rate_percent ?? 0) : 0, is_optional: input.isOptional ?? false, notes: input.notes ?? null, sort_order: sort,
  };
  if (input.equipmentId) {
    const { data: eq } = await db.from("equipment").select("id,name").eq("id", input.equipmentId).maybeSingle();
    if (!eq) throw errors.notFound("Equipment", input.equipmentId);
    const pr = await priceLine(db, input.equipmentId, q.starts_at, q.ends_at, input.quantity, q.customer_id, q.currency);
    const { error } = await db.from("rental_quotation_items").insert({
      ...common, equipment_id: eq.id, description: input.description || eq.name, days: pr.days, daily_rate: Number(dec(pr.unit_period_price).div(pr.days).toFixed(3)), unit_price: pr.unit_period_price,
    });
    if (error) throw throwable(error);
    if (!common.is_optional && Number(pr.deposit_per_unit) > 0) {
      const deposit = dec(q.deposit_amount).plus(dec(pr.deposit_per_unit).times(input.quantity));
      await db.from("rental_quotations").update({ deposit_amount: Number(toMoneyString(deposit)) }).eq("id", id);
    }
  } else {
    const manual = input as Extract<In<typeof rental.addQuotationItem>, { unitPrice: string }>;
    const { error } = await db.from("rental_quotation_items").insert({ ...common, equipment_id: null, description: manual.description, days: manual.days, unit_price: Number(manual.unitPrice) });
    if (error) throw throwable(error);
  }
  return getQuotation(db, id);
}

export async function updateQuotationItem(db: Db, id: string, itemId: string, input: In<typeof rental.updateQuotationItem>) {
  const q = await loadQuotationHeader(db, id);
  assertDraft(q.status);
  const { data: item } = await db.from("rental_quotation_items").select("id,equipment_id,quantity,unit_price,is_optional").eq("id", itemId).eq("quotation_id", id).maybeSingle();
  if (!item) throw errors.notFound("Quotation line", itemId);
  const patch: TablesUpdate<"rental_quotation_items"> = {};
  if (input.description !== undefined) patch.description = input.description;
  if (input.quantity !== undefined) patch.quantity = input.quantity;
  if (input.days !== undefined) patch.days = input.days;
  if (input.unitPrice !== undefined) patch.unit_price = Number(input.unitPrice);
  if (input.discountPercent !== undefined) patch.discount_percent = input.discountPercent;
  if (input.discountAmount !== undefined) patch.discount_amount = Number(input.discountAmount);
  if (input.taxRateId !== undefined) {
    patch.tax_rate_id = input.taxRateId;
    if (input.taxRateId === null) patch.tax_rate_percent = 0;
  }
  if (input.isOptional !== undefined) patch.is_optional = input.isOptional;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.sortOrder !== undefined) patch.sort_order = input.sortOrder;
  // Quantity change on a catalog line: re-price from the catalog (volume rules) unless a manual price is given.
  if (item.equipment_id && input.quantity !== undefined && input.quantity !== Number(item.quantity) && input.unitPrice === undefined) {
    const pr = await priceLine(db, item.equipment_id, q.starts_at, q.ends_at, input.quantity, q.customer_id, q.currency);
    patch.unit_price = pr.unit_period_price;
    patch.days = pr.days;
    patch.daily_rate = Number(dec(pr.unit_period_price).div(pr.days).toFixed(3));
  }
  // The deposit follows the billable quantity of a catalog line, as it does when the line is added.
  const newQuantity = input.quantity ?? Number(item.quantity);
  const newOptional = input.isOptional ?? item.is_optional;
  const depositChanges = Boolean(item.equipment_id) && (newQuantity !== Number(item.quantity) || newOptional !== item.is_optional);
  const depositPerUnit = depositChanges ? await catalogDepositPerUnit(db, item.equipment_id!, q, newQuantity) : dec(0);
  const { error } = await db.from("rental_quotation_items").update(patch).eq("id", itemId).eq("quotation_id", id);
  if (error) throw throwable(error);
  if (depositChanges) {
    const before = item.is_optional ? dec(0) : depositPerUnit.times(item.quantity);
    const after = newOptional ? dec(0) : depositPerUnit.times(newQuantity);
    await adjustQuotationDeposit(db, id, q.deposit_amount, after.minus(before));
  }
  return getQuotation(db, id);
}

export async function deleteQuotationItem(db: Db, id: string, itemId: string) {
  const q = await loadQuotationHeader(db, id);
  assertDraft(q.status);
  const { data, error } = await db.from("rental_quotation_items").delete().eq("id", itemId).eq("quotation_id", id).select("id,equipment_id,quantity,is_optional");
  if (error) throw throwable(error);
  const removed = data?.[0];
  if (!removed) throw errors.notFound("Quotation line", itemId);
  // A removed catalog line takes its deposit with it.
  if (removed.equipment_id && !removed.is_optional) {
    const perUnit = await catalogDepositPerUnit(db, removed.equipment_id, q, Number(removed.quantity));
    await adjustQuotationDeposit(db, id, q.deposit_amount, perUnit.times(removed.quantity).negated());
  }
  return getQuotation(db, id);
}

type QuotationHeader = Awaited<ReturnType<typeof loadQuotationHeader>>;

/** Catalog deposit of one unit for the quotation period; zero when the item has no price any more. */
async function catalogDepositPerUnit(db: Db, equipmentId: string, q: QuotationHeader, quantity: number) {
  try { return dec((await priceLine(db, equipmentId, q.starts_at, q.ends_at, quantity, q.customer_id, q.currency)).deposit_per_unit); } catch { return dec(0); }
}

/** Moves the quotation deposit by a delta (never below zero), so a deposit set by hand keeps its offset. */
async function adjustQuotationDeposit(db: Db, id: string, current: number | string, delta: ReturnType<typeof dec>) {
  if (delta.isZero()) return;
  const next = dec(current).plus(delta);
  const { error } = await db.from("rental_quotations").update({ deposit_amount: Number(toMoneyString(next.isNegative() ? dec(0) : next)) }).eq("id", id);
  if (error) throw throwable(error);
}

/** reprice_quotation + (optionally) deposit = Σ catalog deposit × quantity over billable equipment lines. */
export async function repriceQuotation(db: Db, id: string, opts: { recomputeDeposit?: boolean } = {}) {
  throwIfError(await db.rpc("reprice_quotation", { p_quotation_id: id }));
  if (opts.recomputeDeposit !== false) {
    const q = await loadQuotationHeader(db, id);
    const { data: items } = await db.from("rental_quotation_items").select("equipment_id,quantity,is_optional").eq("quotation_id", id).not("equipment_id", "is", null);
    let deposit = dec(0);
    for (const it of items ?? []) {
      if (it.is_optional || !it.equipment_id) continue;
      const pr = await priceLine(db, it.equipment_id, q.starts_at, q.ends_at, Number(it.quantity), q.customer_id, q.currency);
      deposit = deposit.plus(dec(pr.deposit_per_unit).times(it.quantity));
    }
    await db.from("rental_quotations").update({ deposit_amount: Number(toMoneyString(deposit)) }).eq("id", id);
  }
  return getQuotation(db, id);
}

export async function sendQuotation(db: Db, id: string, input: In<typeof rental.sendQuotation>) {
  const q = await getQuotation(db, id);
  assertDraft(q.status);
  const customer = q.customer as { display_name: string; email: string | null } | null;
  const contact = q.contacts.find((c) => c.id === q.contact_id) ?? q.contacts.find((c) => c.is_primary) ?? null;
  const to = input.email ?? contact?.email ?? customer?.email ?? null;
  if (!to) throw errors.validation("No recipient e-mail: add one to the customer or enter it when sending", [{ path: "email", message: "Recipient e-mail is required" }]);
  throwIfError(await db.rpc("send_rental_quotation", { p_quotation_id: id, p_to_email: to }));

  const warnings: string[] = [];
  let documentId: string | null = null;
  let emailLogId: string | null = null;
  let url: string | undefined;
  try {
    const doc = await generateQuotationPdf(db, id);
    documentId = doc.id;
    url = await signedDocumentUrl(doc.storagePath, 7 * 24 * 3600, `${q.quotation_number}.pdf`);
  } catch (e) {
    warnings.push(`PDF not generated: ${(e as Error).message}`);
  }
  try {
    const tpl = templates.quotationSent({
      contactName: contact ? `${contact.first_name} ${contact.last_name}`.trim() : customer?.display_name ?? "",
      number: q.quotation_number, total: `${toMoneyString(q.total)} ${q.currency}`, validUntil: q.valid_until ? formatTunisDate(q.valid_until) : "—", url,
    });
    const html = input.message ? tpl.html.replace("<p>Reply to this email to confirm.</p>", `<p>${escape(input.message)}</p><p>Reply to this email to confirm.</p>`) : tpl.html;
    emailLogId = await queueEmail({ to, subject: tpl.subject, html, template: "quotationSent", entityType: "rental_quotation", entityId: id, payload: { documentId } });
  } catch (e) {
    warnings.push(`E-mail not queued: ${(e as Error).message}`);
  }
  return { quotation: await getQuotation(db, id), documentId, emailLogId, sentTo: to, warnings };
}

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function acceptQuotation(db: Db, id: string, input: In<typeof rental.acceptQuotation>) {
  throwIfError(await db.rpc("record_quotation_acceptance", { p_quotation_id: id, p_accepted_by_name: input.acceptedByName, p_method: input.method, p_notes: input.notes }));
  return getQuotation(db, id);
}

export async function rejectQuotation(db: Db, id: string, reason?: string) {
  throwIfError(await db.rpc("reject_quotation", { p_quotation_id: id, p_reason: reason }));
  return getQuotation(db, id);
}

export async function reviseQuotation(db: Db, id: string) {
  const q = throwIfError(await db.rpc("revise_quotation", { p_quotation_id: id })) as { id: string; quotation_number: string; version: number };
  return { id: q.id, quotationNumber: q.quotation_number, version: q.version };
}

export async function createOrderFromQuotation(db: Db, id: string) {
  const o = throwIfError(await db.rpc("create_order_from_quotation", { p_quotation_id: id })) as { id: string; order_number: string; status: string };
  return { id: o.id, orderNumber: o.order_number, status: o.status };
}

/** Signed URL of the quotation PDF; regenerated for drafts (lines may have changed) or when missing. */
export async function quotationPdf(db: Db, id: string) {
  const { data: q } = await db.from("rental_quotations").select("id,status,quotation_number,document_id").eq("id", id).maybeSingle();
  if (!q) throw errors.notFound("Quotation", id);
  let path: string | null = null;
  if (q.document_id && q.status !== "DRAFT") {
    const { data: doc } = await db.from("documents").select("storage_path").eq("id", q.document_id).maybeSingle();
    path = doc?.storage_path ?? null;
  }
  if (!path) path = (await generateQuotationPdf(db, id)).storagePath;
  return { url: await signedDocumentUrl(path, 600, `${q.quotation_number}.pdf`) };
}

/* ═════════════════════════ Orders ═════════════════════════ */

/**
 * Who may see the money of a rental order (unit prices, discounts, totals, deposit amounts, invoices): readers of
 * quotations, invoices or the finance overview. Technicians, warehouse, technical and logistics staff read orders
 * for the operational data only, so these figures are blanked for them (API, order pages, calendar, boards).
 * Charges they record themselves on a return (damage, missing units) stay visible; the late fee, which is a
 * percentage of the order net, does not.
 */
export const RENTAL_FINANCIALS_READ = ["rental.quotations.read", "finance.invoices.read", "finance.overview.read"];
type Viewer = Pick<Actor, "permissions"> | null | undefined;
export const canSeeRentalFinancials = (actor: Viewer) => hasAnyPermission(actor, RENTAL_FINANCIALS_READ);

type Blanked<T, K extends PropertyKey> = Omit<T, Extract<K, keyof T>> & { [P in Extract<K, keyof T>]: null };
function blank<T extends object, K extends string>(row: T, keys: readonly K[]): Blanked<T, K> {
  const out = { ...row } as Record<string, unknown>;
  for (const k of keys) if (k in out) out[k] = null;
  return out as Blanked<T, K>;
}

const ORDER_MONEY = ["subtotal", "discount_total", "net_total", "tax_total", "total", "deposit_required"] as const;
const LINE_MONEY = ["unit_price", "discount_percent", "discount_amount", "tax_rate_percent", "net", "tax", "total"] as const;
const DEPOSIT_MONEY = ["amount", "retained_amount", "refunded_amount"] as const;

/** An order row (list, calendar) without its money. */
export function withoutOrderFinancials<T extends object>(row: T) {
  return blank(row, ORDER_MONEY);
}
/** A return row without the late fee (a share of the order net). */
export function withoutReturnFinancials<T extends object>(row: T) {
  return blank(row, ["late_fee"] as const);
}
/** An incident row: the charge of a late-return incident is the late fee. */
export function withoutIncidentFinancials<T extends { type: string }>(row: T) {
  return row.type === "LATE_RETURN" ? blank(row, ["charge_amount"] as const) : row;
}
/** A full order (detail) without prices, totals, deposit amounts and invoices. */
export function withoutOrderDetailFinancials<T extends {
  rental_order_items: object[]; deposits: object[]; returns: object[]; incidents: { type: string }[]; invoices: unknown[];
}>(order: T) {
  return {
    ...blank(order, ORDER_MONEY),
    rental_order_items: order.rental_order_items.map((l) => blank(l, LINE_MONEY)),
    deposits: order.deposits.map((d) => blank(d, DEPOSIT_MONEY)),
    returns: order.returns.map(withoutReturnFinancials),
    incidents: order.incidents.map(withoutIncidentFinancials),
    invoices: [] as T["invoices"],
  };
}
/** The order as this user may see it. */
export function orderFor<T extends Parameters<typeof withoutOrderDetailFinancials>[0]>(actor: Viewer, order: T) {
  return canSeeRentalFinancials(actor) ? order : withoutOrderDetailFinancials(order);
}

const ORDER_COLUMNS = "id,order_number,quotation_id,request_id,customer_id,contact_id,status,currency,starts_at,ends_at,warehouse_id,delivery_required,delivery_address,subtotal,discount_total,net_total,tax_total,total,deposit_required,deposit_status,payment_terms,terms_and_conditions,notes,internal_notes,owner_id,confirmed_at,dispatched_at,activated_at,return_due_at,returned_at,completed_at,cancelled_at,cancellation_reason,pick_list_document_id,final_invoice_id,created_at,updated_at";

export async function listOrders(db: Db, q: In<typeof rental.listOrdersQuery>) {
  let query = db.from("rental_orders").select(`${ORDER_COLUMNS},customer:customers(id,display_name,customer_number),warehouse:warehouses(id,code,name)`, { count: "exact" });
  const t = searchTerm(q.q);
  if (t) query = query.or(`order_number.ilike.%${t}%,notes.ilike.%${t}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.customerId) query = query.eq("customer_id", q.customerId);
  if (q.warehouseId) query = query.eq("warehouse_id", q.warehouseId);
  const w = periodWindow(q.from, q.to);
  if (w.fromUtc) query = query.gt("ends_at", w.fromUtc);
  if (w.toUtc) query = query.lt("starts_at", w.toUtc);
  if (q.overdue === "true") query = query.in("status", ["DISPATCHED", "ACTIVE"]).lt("ends_at", new Date().toISOString());
  query = applyPage(query, q, ["created_at", "order_number", "status", "starts_at", "ends_at", "total"], "starts_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getOrder(db: Db, id: string) {
  const { data, error } = await db
    .from("rental_orders")
    .select(`${ORDER_COLUMNS},customer:customers(id,display_name,customer_number,email,phone),warehouse:warehouses(id,code,name),quotation:rental_quotations!rental_orders_quotation_id_fkey(id,quotation_number,version),rental_order_items(id,equipment_id,description,quantity,days,unit_price,discount_percent,discount_amount,tax_rate_percent,net,tax,total,reserved_quantity,dispatched_quantity,returned_quantity,sort_order,notes,equipment(id,sku,name,tracking_type))`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Rental order", id);
  const items = [...(data.rental_order_items ?? [])].sort((a, b) => a.sort_order - b.sort_order);

  const [deposits, returns, incidents, deliveries, invoices, reservations] = await Promise.all([
    db.from("rental_deposits").select("id,amount,currency,status,method,received_at,retained_amount,refunded_amount,settled_at,reason,notes,created_at").eq("order_id", id).order("created_at"),
    db.from("rental_returns").select("id,equipment_return_id,status,scheduled_at,received_at,late_days,late_fee,damage_charges,missing_charges,notes,created_at").eq("order_id", id).order("created_at", { ascending: false }),
    db.from("rental_incidents").select("id,order_item_id,inspection_id,type,severity,title,description,quantity,charge_amount,charge_to_customer,invoiced,resolved_at,resolution,occurred_at,created_at").eq("order_id", id).order("occurred_at", { ascending: false }),
    db.from("deliveries").select("id,delivery_number,kind,status,scheduled_window,contact_name,contact_phone,completed_at").eq("rental_order_id", id).order("created_at"),
    db.from("invoices").select("id,invoice_number,kind,status,total,balance_due,currency,issue_date,due_date,created_at").eq("rental_order_id", id).order("created_at"),
    db.from("inventory_reservations")
      .select("id,equipment_id,quantity,status,source_line_id,asset_id,asset:inventory_assets!inventory_reservations_asset_id_fkey(asset_tag),inventory_allocations(id,quantity,quantity_returned,status,asset_id,checked_out_at,returned_at,return_id,inventory_assets(asset_tag))")
      .eq("source_type", "RENTAL_ORDER").eq("source_id", id),
  ]);

  const returnIds = (returns.data ?? []).map((r) => r.equipment_return_id).filter((x): x is string => Boolean(x));
  const inspections = returnIds.length
    ? (await db.from("equipment_inspections").select("id,return_id,allocation_id,equipment_id,quantity_inspected,quantity_ok,quantity_damaged,quantity_missing,result,condition,damage_description,charge_to_customer,charge_amount,inspected_at").in("return_id", returnIds).order("inspected_at")).data ?? []
    : [];

  const itemByLine = new Map(items.map((i) => [i.id, i]));
  const allocations = (reservations.data ?? []).flatMap((r) =>
    (r.inventory_allocations ?? []).map((a) => ({
      id: a.id, reservationId: r.id, orderItemId: r.source_line_id, equipmentId: r.equipment_id,
      equipmentName: itemByLine.get(r.source_line_id ?? "")?.description ?? "",
      assetTag: (a.inventory_assets as { asset_tag: string } | null)?.asset_tag ?? null,
      quantity: a.quantity, quantityReturned: a.quantity_returned, status: a.status, checkedOutAt: a.checked_out_at, returnedAt: a.returned_at,
    })),
  );

  return {
    ...data,
    rental_order_items: items,
    deposits: deposits.data ?? [],
    returns: returns.data ?? [],
    incidents: incidents.data ?? [],
    deliveries: (deliveries.data ?? []).map((d) => ({ ...d, window: parseRange(d.scheduled_window as string | null) })),
    invoices: invoices.data ?? [],
    allocations,
    inspections,
  };
}

export async function updateOrder(db: Db, id: string, input: In<typeof rental.updateOrder>, actorId: string) {
  const patch: TablesUpdate<"rental_orders"> = { updated_by: actorId };
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.internalNotes !== undefined) patch.internal_notes = input.internalNotes ?? null;
  const { data, error } = await db.from("rental_orders").update(patch).eq("id", id).select("id").maybeSingle();
  if (error) throw throwable(error);
  if (!data) throw errors.notFound("Rental order", id);
  return getOrder(db, id);
}

/**
 * confirm_rental_order is atomic; on INSUFFICIENT_STOCK we attach the per-line shortage
 * (check_availability_many excluding this order) so the UI can list every short line.
 */
export async function confirmOrder(db: Db, id: string) {
  const { error } = await db.rpc("confirm_rental_order", { p_order_id: id });
  if (error) {
    let mapped: AppError;
    try { throwIfError({ data: null, error }); mapped = errors.internal(); } catch (e) { mapped = isAppError(e) ? e : errors.internal(); }
    if (mapped.code === "INSUFFICIENT_STOCK") {
      const lines = await orderShortages(db, id).catch(() => [] as InsufficientLine[]);
      throw new AppError("INSUFFICIENT_STOCK", error.message ?? mapped.message, { ...(mapped.details as object), lines });
    }
    throw mapped;
  }
  return getOrder(db, id);
}

async function orderShortages(db: Db, id: string): Promise<InsufficientLine[]> {
  const { data: o } = await db.from("rental_orders").select("starts_at,ends_at,warehouse_id,rental_order_items(equipment_id,quantity,description)").eq("id", id).maybeSingle();
  if (!o) return [];
  const lines = (o.rental_order_items ?? []).filter((i) => i.equipment_id);
  if (!lines.length) return [];
  // Aggregate quantities per equipment (several lines may book the same item).
  const byEq = new Map<string, { quantity: number; name: string }>();
  for (const l of lines) {
    const cur = byEq.get(l.equipment_id!) ?? { quantity: 0, name: l.description };
    cur.quantity += Number(l.quantity);
    byEq.set(l.equipment_id!, cur);
  }
  const items = [...byEq.entries()].map(([equipmentId, v]) => ({ equipmentId, warehouseId: o.warehouse_id, quantity: v.quantity, startsAt: o.starts_at, endsAt: o.ends_at }));
  const { data } = await db.rpc("check_availability_many", { p_items: items as unknown as Json, p_exclude_source_id: id });
  return (data ?? []).filter((r) => !r.is_available).map((r) => ({ equipmentId: r.equipment_id, name: byEq.get(r.equipment_id)?.name, requested: r.requested, available: r.available }));
}

export async function transitionOrder(db: Db, id: string, input: In<typeof rental.transitionOrder>) {
  throwIfError(await db.rpc("transition_rental_order", { p_order_id: id, p_status: input.status, p_reason: input.reason }));
  return getOrder(db, id);
}

export async function pickList(db: Db, id: string): Promise<PickListJson> {
  const data = throwIfError(await db.rpc("rental_pick_list", { p_order_id: id }));
  if (!data) throw errors.notFound("Rental order", id);
  return data as unknown as PickListJson;
}

export async function pickListPdf(db: Db, id: string) {
  const doc = await generatePickListPdf(db, id);
  const { data: o } = await db.from("rental_orders").select("order_number").eq("id", id).maybeSingle();
  return { url: await signedDocumentUrl(doc.storagePath, 600, `pick-list-${o?.order_number ?? id}.pdf`), documentId: doc.id };
}

export async function checkout(db: Db, id: string, input: In<typeof rental.checkoutReservation>) {
  const pl = await pickList(db, id);
  if (pl.order.status !== "PREPARING") throw new AppError("INVALID_STATE_TRANSITION", `Order is ${pl.order.status}; move it to PREPARING before checking out`);
  const line = pl.lines.find((l) => l.reservations.some((r) => r.id === input.reservationId));
  if (!line) throw errors.notFound("Reservation for this order", input.reservationId);
  // A serialized unit never leaves without its asset tag (checkout_reservation would move an anonymous unit).
  if (line.trackingType === "SERIALIZED" && !input.assetId && !line.reservations.find((r) => r.id === input.reservationId)?.assetId) {
    throw errors.validation(`Choose the asset of ${line.name} that leaves the warehouse`, [{ path: "assetId", message: "An asset is required for serialized equipment" }]);
  }
  const checkoutId = pl.checkout && ["DRAFT", "PICKING"].includes(pl.checkout.status) ? pl.checkout.id : undefined;
  const allocation = throwIfError(await db.rpc("checkout_reservation", { p_reservation_id: input.reservationId, p_quantity: input.quantity, p_asset_id: input.assetId, p_checkout_id: checkoutId }));
  return { allocation, pickList: await pickList(db, id) };
}

export async function openReturn(db: Db, id: string, input: In<typeof rental.openReturn>) {
  return throwIfError(await db.rpc("open_rental_return", { p_order_id: id, p_returned_by_name: input.returnedByName, p_notes: input.notes }));
}

async function loadReturn(db: Db, orderId: string, returnId: string) {
  const { data } = await db.from("rental_returns").select("id,order_id,status,equipment_return_id").eq("id", returnId).eq("order_id", orderId).maybeSingle();
  if (!data) throw errors.notFound("Rental return", returnId);
  return data;
}

export async function inspectAllocation(db: Db, id: string, returnId: string, input: In<typeof rental.inspectAllocation>) {
  const rr = await loadReturn(db, id, returnId);
  if (rr.status !== "RECEIVED" || !rr.equipment_return_id) throw new AppError("INVALID_STATE_TRANSITION", `Return is ${rr.status}; open a new return to inspect more equipment`);
  const { data: alloc } = await db.from("inventory_allocations").select("id,reservation:inventory_reservations!inner(source_id,source_type)").eq("id", input.allocationId).maybeSingle();
  const res = alloc?.reservation as { source_id: string; source_type: string } | null | undefined;
  if (!alloc || !res || res.source_id !== id || res.source_type !== "RENTAL_ORDER") throw errors.notFound("Allocation for this order", input.allocationId);
  return throwIfError(await db.rpc("return_allocation", {
    p_allocation_id: input.allocationId, p_return_id: rr.equipment_return_id, p_quantity_ok: input.quantityOk, p_quantity_damaged: input.quantityDamaged, p_quantity_missing: input.quantityMissing,
    p_condition: input.condition, p_damage_description: input.damageDescription, p_repair_cost_estimate: input.repairCostEstimate !== undefined ? Number(input.repairCostEstimate) : undefined,
    p_charge_to_customer: input.chargeToCustomer, p_charge_amount: input.chargeAmount !== undefined ? Number(input.chargeAmount) : undefined,
  }));
}

/** finalize_rental_return creates incidents; it is not idempotent, so only RECEIVED returns are finalized. */
export async function finalizeReturn(db: Db, id: string, returnId: string) {
  const rr = await loadReturn(db, id, returnId);
  if (rr.status !== "RECEIVED") throw new AppError("INVALID_STATE_TRANSITION", `Return is already ${rr.status}`);
  return throwIfError(await db.rpc("finalize_rental_return", { p_return_id: returnId }));
}

export async function createIncident(db: Db, id: string, input: In<typeof rental.createIncident>, actorId: string) {
  const { data, error } = await db.from("rental_incidents").insert({
    order_id: id, order_item_id: input.orderItemId ?? null, type: input.type, severity: input.severity, title: input.title, description: input.description ?? null,
    quantity: input.quantity ?? null, charge_amount: Number(input.chargeAmount), charge_to_customer: input.chargeToCustomer, occurred_at: input.occurredAt ?? new Date().toISOString(), created_by: actorId,
  }).select("*").single();
  if (error) throw throwable(error);
  return data;
}

export async function updateIncident(db: Db, id: string, incidentId: string, input: In<typeof rental.updateIncident>, actorId: string) {
  const { data: cur } = await db.from("rental_incidents").select("id,invoiced").eq("id", incidentId).eq("order_id", id).maybeSingle();
  if (!cur) throw errors.notFound("Incident", incidentId);
  if (cur.invoiced && (input.chargeAmount !== undefined || input.chargeToCustomer !== undefined)) throw errors.documentImmutable("This incident is already invoiced; use a credit note to change its charge");
  const patch: TablesUpdate<"rental_incidents"> = { updated_by: actorId };
  if (input.severity !== undefined) patch.severity = input.severity;
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description ?? null;
  if (input.chargeAmount !== undefined) patch.charge_amount = Number(input.chargeAmount);
  if (input.chargeToCustomer !== undefined) patch.charge_to_customer = input.chargeToCustomer;
  if (input.resolution !== undefined) patch.resolution = input.resolution ?? null;
  if (input.resolved !== undefined) patch.resolved_at = input.resolved ? new Date().toISOString() : null;
  const { data, error } = await db.from("rental_incidents").update(patch).eq("id", incidentId).eq("order_id", id).select("*").maybeSingle();
  if (error) throw throwable(error);
  if (!data) throw errors.forbidden("You cannot update this incident");
  return data;
}

export async function recordDepositPayment(db: Db, id: string, input: In<typeof rental.recordDepositPayment>) {
  const { data: o } = await db.from("rental_orders").select("id,customer_id,currency,order_number").eq("id", id).maybeSingle();
  if (!o) throw errors.notFound("Rental order", id);
  const { data: dep } = await db.from("rental_deposits").select("id,status,amount").eq("order_id", id).eq("status", "PENDING").order("created_at").limit(1).maybeSingle();
  if (!dep) throw errors.conflict("This order has no pending deposit");
  const payment = throwIfError(await db.rpc("record_payment", {
    p_payload: {
      direction: "INBOUND", amount: input.amount, method: input.method, currency: o.currency, customerId: o.customer_id, rentalOrderId: o.id, rentalDepositId: dep.id,
      reference: input.reference ?? `Deposit ${o.order_number}`, receivedAt: input.receivedAt, notes: input.notes, accountId: input.accountId,
    } as unknown as Json,
  })) as { id: string; payment_number?: string };
  return { paymentId: payment.id, depositId: dep.id };
}

export async function settleDeposit(db: Db, id: string, input: In<typeof rental.settleDeposit>) {
  const { data: dep } = await db.from("rental_deposits").select("id,status,amount").eq("order_id", id).eq("status", "HELD").order("created_at").limit(1).maybeSingle();
  if (!dep) throw errors.conflict("No held deposit to settle");
  if (dec(input.retainAmount).greaterThan(dec(dep.amount))) throw errors.validation("Retained amount exceeds the deposit", [{ path: "retainAmount", message: `Maximum ${toMoneyString(dep.amount)}` }]);
  return throwIfError(await db.rpc("settle_rental_deposit", {
    p_deposit_id: dep.id, p_retain_amount: Number(input.retainAmount), p_reason: input.reason, p_refund_method: input.refundMethod, p_account_id: input.accountId,
  }));
}

export async function createOrderInvoice(db: Db, id: string, kind: In<typeof rental.createOrderInvoice>["kind"]) {
  // One final invoice per order: a second one would bill every line again.
  if (kind === "FINAL") {
    const { data: existing } = await db.from("invoices").select("id,invoice_number,status").eq("rental_order_id", id).eq("kind", "FINAL").neq("status", "CANCELLED").limit(1).maybeSingle();
    if (existing) throw errors.conflict(`This order already has a final invoice (${existing.invoice_number ?? "draft"}); cancel or delete it before creating another`, { invoiceId: existing.id, status: existing.status });
  }
  const inv = throwIfError(await db.rpc("create_invoice_from_rental_order", { p_order_id: id, p_kind: kind })) as { id: string; kind: string; status: string; total: number };
  return { id: inv.id, kind: inv.kind, status: inv.status, total: inv.total, url: `/finance/invoices/${inv.id}` };
}

export async function orderProfitability(db: Db, id: string) {
  return throwIfError(await db.rpc("rental_order_profitability", { p_order_id: id })) as Record<string, number | string> | null;
}

export async function ordersCalendar(db: Db, q: In<typeof rental.calendarQuery>) {
  let query = db.from("rental_orders")
    .select("id,order_number,status,starts_at,ends_at,return_due_at,total,currency,warehouse_id,delivery_required,customer:customers(id,display_name)")
    .neq("status", "CANCELLED").lt("starts_at", tunisDayEndUtc(q.to)).gt("ends_at", tunisDayStartUtc(q.from)).order("starts_at").limit(500);
  if (q.warehouseId) query = query.eq("warehouse_id", q.warehouseId);
  const { data, error } = await query;
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

/* ═════════════════════════ Returns & incidents boards ═════════════════════════ */

export async function listReturns(db: Db, q: In<typeof rental.listReturnsQuery>) {
  let query = db.from("rental_returns").select("id,order_id,equipment_return_id,status,scheduled_at,received_at,late_days,late_fee,damage_charges,missing_charges,notes,created_at,order:rental_orders!inner(id,order_number,status,currency,customer:customers(id,display_name))", { count: "exact" });
  const t = searchTerm(q.q);
  if (t) query = query.ilike("order.order_number", `%${t}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.late === "true") query = query.gt("late_days", 0);
  if (q.late === "false") query = query.eq("late_days", 0);
  query = applyPage(query, q, ["created_at", "received_at", "late_days", "status", "damage_charges"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function listIncidents(db: Db, q: In<typeof rental.listIncidentsQuery>) {
  let query = db.from("rental_incidents").select("id,order_id,type,severity,title,description,quantity,charge_amount,charge_to_customer,invoiced,resolved_at,resolution,occurred_at,created_at,order:rental_orders!inner(id,order_number,currency,customer:customers(id,display_name))", { count: "exact" });
  const t = searchTerm(q.q);
  if (t) query = query.ilike("title", `%${t}%`);
  if (q.type) query = query.eq("type", q.type);
  if (q.severity) query = query.eq("severity", q.severity);
  if (q.orderId) query = query.eq("order_id", q.orderId);
  if (q.resolved === "true") query = query.not("resolved_at", "is", null);
  if (q.resolved === "false") query = query.is("resolved_at", null);
  query = applyPage(query, q, ["occurred_at", "created_at", "charge_amount", "severity", "type"], "occurred_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

/* ═════════════════════════ helpers ═════════════════════════ */

function throwable(e: { code?: string; message?: string; details?: string; hint?: string }): AppError {
  try { throwIfError({ data: null, error: e }); } catch (err) { if (isAppError(err)) return err; }
  return errors.internal(e.message ?? "Rental operation failed");
}

