import "server-only";
import type { TablesInsert, TablesUpdate } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import type { procurement } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { must, opsError, searchTerm, type Db } from "./common";

type In<T extends z.ZodType> = z.output<T>;

/* ───────────────────────── Suppliers ───────────────────────── */

const SUPPLIER_COLUMNS = "id,supplier_number,name,legal_name,tax_id,category,email,phone,website,address,payment_terms_days,currency,rating,is_preferred,is_active,notes,tags,created_at,updated_at";

export async function listSuppliers(db: Db, q: In<typeof procurement.listSuppliersQuery>) {
  let query = db.from("suppliers").select(SUPPLIER_COLUMNS, { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.or(`name.ilike.%${s}%,legal_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%,supplier_number.ilike.%${s}%,category.ilike.%${s}%`);
  if (q.category) query = query.eq("category", q.category);
  if (q.preferred) query = query.eq("is_preferred", q.preferred === "true");
  if (q.active) query = query.eq("is_active", q.active === "true");
  query = applyPage(query, q, ["name", "supplier_number", "category", "rating", "payment_terms_days", "created_at"], "name");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  return paginated(data ?? [], count ?? 0, q);
}

export async function supplierCategories(db: Db): Promise<string[]> {
  const data = must(await db.from("suppliers").select("category").not("category", "is", null).limit(1000));
  return [...new Set(data.map((r) => r.category).filter((c): c is string => Boolean(c)))].sort();
}

export async function getSupplier(db: Db, id: string) {
  const data = must(await db.from("suppliers")
    .select(`${SUPPLIER_COLUMNS},supplier_contacts(*),supplier_services(*),supplier_rate_cards(*)`)
    .eq("id", id).maybeSingle());
  if (!data) throw errors.notFound("Supplier", id);
  return data;
}

function supplierPatch(input: Partial<In<typeof procurement.createSupplier>>): TablesUpdate<"suppliers"> {
  const p: TablesUpdate<"suppliers"> = {};
  if (input.name !== undefined) p.name = input.name;
  if (input.legalName !== undefined) p.legal_name = input.legalName ?? null;
  if (input.taxId !== undefined) p.tax_id = input.taxId ?? null;
  if (input.category !== undefined) p.category = input.category ? input.category.toUpperCase() : null;
  if (input.email !== undefined) p.email = input.email ?? null;
  if (input.phone !== undefined) p.phone = input.phone ?? null;
  if (input.website !== undefined) p.website = input.website ?? null;
  if (input.address !== undefined) p.address = input.address ?? null;
  if (input.paymentTermsDays !== undefined) p.payment_terms_days = input.paymentTermsDays;
  if (input.currency !== undefined) p.currency = input.currency;
  if (input.rating !== undefined) p.rating = input.rating ?? null;
  if (input.isPreferred !== undefined) p.is_preferred = input.isPreferred;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  if (input.tags !== undefined) p.tags = input.tags;
  return p;
}

export async function createSupplier(db: Db, input: In<typeof procurement.createSupplier>, actorId: string) {
  const row = { ...supplierPatch(input), supplier_number: "", name: input.name, created_by: actorId } as TablesInsert<"suppliers">;
  const data = must(await db.from("suppliers").insert(row).select("id").single());
  return getSupplier(db, data.id);
}

export async function updateSupplier(db: Db, id: string, input: In<typeof procurement.updateSupplier>, actorId: string) {
  const patch = { ...supplierPatch(input), updated_by: actorId };
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  const data = must(await db.from("suppliers").update(patch).eq("id", id).select("id").maybeSingle());
  if (!data) throw errors.notFound("Supplier", id);
  return getSupplier(db, id);
}

/* contacts */

export async function addSupplierContact(db: Db, supplierId: string, input: In<typeof procurement.createSupplierContact>) {
  if (input.isPrimary) must(await db.from("supplier_contacts").update({ is_primary: false }).eq("supplier_id", supplierId).eq("is_primary", true));
  return must(await db.from("supplier_contacts").insert({
    supplier_id: supplierId, first_name: input.firstName, last_name: input.lastName, job_title: input.jobTitle ?? null, email: input.email ?? null, phone: input.phone ?? null, is_primary: input.isPrimary, notes: input.notes ?? null,
  }).select("*").single());
}

export async function updateSupplierContact(db: Db, supplierId: string, contactId: string, input: In<typeof procurement.updateSupplierContact>) {
  if (input.isPrimary) must(await db.from("supplier_contacts").update({ is_primary: false }).eq("supplier_id", supplierId).eq("is_primary", true).neq("id", contactId));
  const p: TablesUpdate<"supplier_contacts"> = {};
  if (input.firstName !== undefined) p.first_name = input.firstName;
  if (input.lastName !== undefined) p.last_name = input.lastName;
  if (input.jobTitle !== undefined) p.job_title = input.jobTitle ?? null;
  if (input.email !== undefined) p.email = input.email ?? null;
  if (input.phone !== undefined) p.phone = input.phone ?? null;
  if (input.isPrimary !== undefined) p.is_primary = input.isPrimary;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  const data = must(await db.from("supplier_contacts").update(p).eq("id", contactId).eq("supplier_id", supplierId).select("*").maybeSingle());
  if (!data) throw errors.notFound("Contact", contactId);
  return data;
}

export async function deleteSupplierContact(db: Db, supplierId: string, contactId: string) {
  must(await db.from("supplier_contacts").delete().eq("id", contactId).eq("supplier_id", supplierId));
}

/* services */

export async function addSupplierService(db: Db, supplierId: string, input: In<typeof procurement.createSupplierService>) {
  return must(await db.from("supplier_services").insert({ supplier_id: supplierId, category: input.category, name: input.name, description: input.description ?? null, is_active: input.isActive }).select("*").single());
}

export async function updateSupplierService(db: Db, supplierId: string, serviceId: string, input: In<typeof procurement.updateSupplierService>) {
  const p: TablesUpdate<"supplier_services"> = {};
  if (input.category !== undefined) p.category = input.category;
  if (input.name !== undefined) p.name = input.name;
  if (input.description !== undefined) p.description = input.description ?? null;
  if (input.isActive !== undefined) p.is_active = input.isActive;
  const data = must(await db.from("supplier_services").update(p).eq("id", serviceId).eq("supplier_id", supplierId).select("*").maybeSingle());
  if (!data) throw errors.notFound("Service", serviceId);
  return data;
}

export async function deleteSupplierService(db: Db, supplierId: string, serviceId: string) {
  must(await db.from("supplier_services").delete().eq("id", serviceId).eq("supplier_id", supplierId));
}

/* rate cards */

export async function addRateCard(db: Db, supplierId: string, input: In<typeof procurement.createRateCard>) {
  return must(await db.from("supplier_rate_cards").insert({
    supplier_id: supplierId, service_id: input.serviceId ?? null, name: input.name, unit: input.unit, unit_cost: Number(input.unitCost), currency: input.currency,
    min_quantity: input.minQuantity ?? null, ...(input.validFrom ? { valid_from: input.validFrom } : {}), valid_to: input.validTo ?? null, is_active: input.isActive, notes: input.notes ?? null,
  }).select("*").single());
}

export async function updateRateCard(db: Db, supplierId: string, cardId: string, input: In<typeof procurement.updateRateCard>) {
  const p: TablesUpdate<"supplier_rate_cards"> = {};
  if (input.serviceId !== undefined) p.service_id = input.serviceId ?? null;
  if (input.name !== undefined) p.name = input.name;
  if (input.unit !== undefined) p.unit = input.unit;
  if (input.unitCost !== undefined) p.unit_cost = Number(input.unitCost);
  if (input.currency !== undefined) p.currency = input.currency;
  if (input.minQuantity !== undefined) p.min_quantity = input.minQuantity ?? null;
  if (input.validFrom !== undefined) p.valid_from = input.validFrom;
  if (input.validTo !== undefined) p.valid_to = input.validTo ?? null;
  if (input.isActive !== undefined) p.is_active = input.isActive;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  const data = must(await db.from("supplier_rate_cards").update(p).eq("id", cardId).eq("supplier_id", supplierId).select("*").maybeSingle());
  if (!data) throw errors.notFound("Rate card", cardId);
  return data;
}

export async function deleteRateCard(db: Db, supplierId: string, cardId: string) {
  must(await db.from("supplier_rate_cards").delete().eq("id", cardId).eq("supplier_id", supplierId));
}

/* ───────────────────────── Purchase orders ───────────────────────── */

const PO_COLUMNS = "id,po_number,supplier_id,status,event_project_id,rental_order_id,supplier_requirement_id,currency,subtotal,discount_total,net_total,tax_total,total,expected_delivery_at,delivery_address,payment_terms,notes,internal_notes,sent_at,confirmed_at,received_at,cancelled_at,approved_by,document_id,created_at,updated_at";
const PO_EMBEDS = "supplier:suppliers(id,name,supplier_number,email,phone),project:event_projects(id,project_number,title),order:rental_orders(id,order_number)";

export async function listPurchaseOrders(db: Db, q: In<typeof procurement.listPurchaseOrdersQuery>) {
  let query = db.from("purchase_orders").select(`${PO_COLUMNS},${PO_EMBEDS}`, { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.or(`po_number.ilike.%${s}%,notes.ilike.%${s}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.supplierId) query = query.eq("supplier_id", q.supplierId);
  if (q.projectId) query = query.eq("event_project_id", q.projectId);
  if (q.orderId) query = query.eq("rental_order_id", q.orderId);
  query = applyPage(query, q, ["created_at", "po_number", "status", "total", "expected_delivery_at"], "created_at");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getPurchaseOrder(db: Db, id: string) {
  const data = must(await db.from("purchase_orders")
    .select(`${PO_COLUMNS},supplier:suppliers(id,name,legal_name,supplier_number,email,phone,tax_id,address,payment_terms_days),project:event_projects(id,project_number,title,venue_name),order:rental_orders(id,order_number),purchase_order_items(*),approver:profiles!purchase_orders_approved_by_fkey(id,full_name)`)
    .eq("id", id).maybeSingle());
  if (!data) throw errors.notFound("Purchase order", id);
  const items = [...(data.purchase_order_items ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
  return { ...data, purchase_order_items: items };
}

function itemRow(input: Partial<In<typeof procurement.createPurchaseOrderItem>>): TablesUpdate<"purchase_order_items"> {
  const p: TablesUpdate<"purchase_order_items"> = {};
  if (input.rateCardId !== undefined) p.rate_card_id = input.rateCardId ?? null;
  if (input.description !== undefined) p.description = input.description;
  if (input.category !== undefined) p.category = input.category;
  if (input.quantity !== undefined) p.quantity = input.quantity;
  if (input.unit !== undefined) p.unit = input.unit;
  if (input.unitCost !== undefined) p.unit_cost = Number(input.unitCost);
  if (input.discountPercent !== undefined) p.discount_percent = input.discountPercent;
  if (input.discountAmount !== undefined) p.discount_amount = Number(input.discountAmount);
  if (input.taxRateId !== undefined) { p.tax_rate_id = input.taxRateId ?? null; if (!input.taxRateId) p.tax_rate_percent = 0; }
  if (input.budgetItemId !== undefined) p.budget_item_id = input.budgetItemId ?? null;
  if (input.sortOrder !== undefined) p.sort_order = input.sortOrder;
  return p;
}

export async function createPurchaseOrder(db: Db, input: In<typeof procurement.createPurchaseOrder>, actorId: string) {
  let id: string;
  if (input.requirementId) {
    const po = must(await db.rpc("create_purchase_order_from_requirement", { p_requirement_id: input.requirementId, p_supplier_id: input.supplierId })) as unknown as { id: string };
    id = po.id;
  } else {
    const row: TablesInsert<"purchase_orders"> = {
      po_number: "", supplier_id: input.supplierId!, event_project_id: input.eventProjectId ?? null, rental_order_id: input.rentalOrderId ?? null,
      expected_delivery_at: input.expectedDeliveryAt ?? null, delivery_address: input.deliveryAddress ?? null, payment_terms: input.paymentTerms ?? null,
      notes: input.notes ?? null, internal_notes: input.internalNotes ?? null, created_by: actorId,
    };
    if (!row.payment_terms) {
      const sup = must(await db.from("suppliers").select("payment_terms_days,currency").eq("id", input.supplierId!).maybeSingle());
      if (!sup) throw errors.notFound("Supplier", input.supplierId);
      row.payment_terms = `${sup.payment_terms_days} days`;
      row.currency = sup.currency;
    }
    id = must(await db.from("purchase_orders").insert(row).select("id").single()).id;
  }
  if (input.items.length) {
    const rows = input.items.map((it, i) => ({ ...itemRow(it), purchase_order_id: id, description: it.description, quantity: it.quantity, unit_cost: Number(it.unitCost), sort_order: it.sortOrder ?? (i + 1) * 10 })) as TablesInsert<"purchase_order_items">[];
    must(await db.from("purchase_order_items").insert(rows));
  }
  return getPurchaseOrder(db, id);
}

export async function updatePurchaseOrder(db: Db, id: string, input: In<typeof procurement.updatePurchaseOrder>, actorId: string) {
  const cur = must(await db.from("purchase_orders").select("status").eq("id", id).maybeSingle());
  if (!cur) throw errors.notFound("Purchase order", id);
  const p: TablesUpdate<"purchase_orders"> = { updated_by: actorId };
  const headerOnly = input.supplierId !== undefined || input.eventProjectId !== undefined || input.rentalOrderId !== undefined;
  if (headerOnly && cur.status !== "DRAFT") throw errors.documentImmutable(`Purchase order is ${cur.status}; supplier and references are frozen`);
  if (cur.status === "CANCELLED" || cur.status === "RECEIVED") throw errors.documentImmutable(`Purchase order is ${cur.status}`);
  if (input.supplierId !== undefined) p.supplier_id = input.supplierId;
  if (input.eventProjectId !== undefined) p.event_project_id = input.eventProjectId ?? null;
  if (input.rentalOrderId !== undefined) p.rental_order_id = input.rentalOrderId ?? null;
  if (input.expectedDeliveryAt !== undefined) p.expected_delivery_at = input.expectedDeliveryAt ?? null;
  if (input.deliveryAddress !== undefined) p.delivery_address = input.deliveryAddress ?? null;
  if (input.paymentTerms !== undefined) p.payment_terms = input.paymentTerms ?? null;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  if (input.internalNotes !== undefined) p.internal_notes = input.internalNotes ?? null;
  must(await db.from("purchase_orders").update(p).eq("id", id));
  return getPurchaseOrder(db, id);
}

export async function addPurchaseOrderItem(db: Db, poId: string, input: In<typeof procurement.createPurchaseOrderItem>) {
  let sort = input.sortOrder;
  if (sort === undefined) {
    const last = must(await db.from("purchase_order_items").select("sort_order").eq("purchase_order_id", poId).order("sort_order", { ascending: false }).limit(1));
    sort = (last[0]?.sort_order ?? 0) + 10;
  }
  const row = { ...itemRow(input), purchase_order_id: poId, description: input.description, quantity: input.quantity, unit_cost: Number(input.unitCost), sort_order: sort } as TablesInsert<"purchase_order_items">;
  return must(await db.from("purchase_order_items").insert(row).select("*").single());
}

export async function updatePurchaseOrderItem(db: Db, poId: string, itemId: string, input: In<typeof procurement.updatePurchaseOrderItem>) {
  const data = must(await db.from("purchase_order_items").update(itemRow(input)).eq("id", itemId).eq("purchase_order_id", poId).select("*").maybeSingle());
  if (!data) throw errors.notFound("Purchase order line", itemId);
  return data;
}

export async function deletePurchaseOrderItem(db: Db, poId: string, itemId: string) {
  must(await db.from("purchase_order_items").delete().eq("id", itemId).eq("purchase_order_id", poId));
}

export async function transitionPurchaseOrder(db: Db, id: string, status: In<typeof procurement.transitionPurchaseOrder>["status"]) {
  if (status === "SENT") {
    const { count } = await db.from("purchase_order_items").select("id", { count: "exact", head: true }).eq("purchase_order_id", id);
    if (!count) throw errors.validation("Add at least one line before sending the purchase order");
  }
  if (status === "RECEIVED") must(await db.rpc("receive_purchase_order", { p_id: id }));
  else must(await db.rpc("transition_purchase_order", { p_id: id, p_status: status }));
  return getPurchaseOrder(db, id);
}

export async function receivePurchaseOrder(db: Db, id: string, input: In<typeof procurement.receivePurchaseOrder>) {
  must(await db.rpc("receive_purchase_order", { p_id: id, p_lines: (input.lines?.length ? input.lines : undefined) as never }));
  return getPurchaseOrder(db, id);
}

export async function supplierPurchaseOrders(db: Db, supplierId: string) {
  return must(await db.from("purchase_orders").select("id,po_number,status,total,currency,expected_delivery_at,created_at,project:event_projects(id,project_number,title)").eq("supplier_id", supplierId).order("created_at", { ascending: false }).limit(100));
}

export async function activeTaxRates(db: Db) {
  return must(await db.from("tax_rates").select("id,code,name,rate_percent,is_default").eq("is_active", true).order("rate_percent", { ascending: false }));
}

export async function supplierOptions(db: Db) {
  return must(await db.from("suppliers").select("id,name,supplier_number,category,is_preferred,payment_terms_days").eq("is_active", true).order("is_preferred", { ascending: false }).order("name").limit(500));
}

export async function rateCardsFor(db: Db, supplierId: string) {
  return must(await db.from("supplier_rate_cards").select("id,name,unit,unit_cost,currency,min_quantity,valid_from,valid_to,service:supplier_services(id,name,category)").eq("supplier_id", supplierId).eq("is_active", true).order("name"));
}

