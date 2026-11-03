import "server-only";
import type { TablesInsert, TablesUpdate, TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import type { crm } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";

type Db = TypedSupabaseClient;

/* ───────────────────────── Customers ───────────────────────── */

const CUSTOMER_COLUMNS = "id,customer_number,type,display_name,legal_name,tax_id,registration_number,email,phone,website,industry,preferred_language,payment_terms_days,credit_limit,tags,notes,is_active,source,owner_id,created_at,updated_at";

export async function listCustomers(db: Db, q: z.output<typeof crm.listCustomersQuery>) {
  let query = db.from("customers").select(`${CUSTOMER_COLUMNS},owner:profiles!customers_owner_id_fkey(id,full_name)`, { count: "exact" });
  if (q.q) query = query.or(`display_name.ilike.%${q.q}%,email.ilike.%${q.q}%,phone.ilike.%${q.q}%,customer_number.ilike.%${q.q}%`);
  if (q.type) query = query.eq("type", q.type);
  if (q.active) query = query.eq("is_active", q.active === "true");
  if (q.ownerId) query = query.eq("owner_id", q.ownerId);
  if (q.tag) query = query.contains("tags", [q.tag]);
  query = applyPage(query, q, ["display_name", "created_at", "type", "customer_number", "updated_at"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getCustomer(db: Db, id: string) {
  const { data, error } = await db
    .from("customers")
    .select(`${CUSTOMER_COLUMNS},owner:profiles!customers_owner_id_fkey(id,full_name),customer_contacts(*),customer_addresses(*),customer_notes(id,body,is_pinned,created_at,created_by,author:profiles!customer_notes_created_by_fkey(full_name)),customer_documents(id,title,kind,storage_path,mime_type,size_bytes,created_at)`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Customer", id);
  return data;
}

/** Summary figures shown on the customer page (orders, projects, invoices, outstanding). */
export async function customerStats(db: Db, id: string) {
  const [orders, projects, invoices, quotations] = await Promise.all([
    db.from("rental_orders").select("id,order_number,status,starts_at,ends_at,total,currency", { count: "exact" }).eq("customer_id", id).order("starts_at", { ascending: false }).limit(10),
    db.from("event_projects").select("id,project_number,title,status,starts_at,contract_value,currency", { count: "exact" }).eq("customer_id", id).order("starts_at", { ascending: false }).limit(10),
    db.from("invoices").select("id,invoice_number,status,issue_date,due_date,total,balance_due,currency", { count: "exact" }).eq("customer_id", id).neq("status", "DRAFT").order("issue_date", { ascending: false }).limit(10),
    db.from("rental_quotations").select("id,quotation_number,status,total,created_at", { count: "exact" }).eq("customer_id", id).order("created_at", { ascending: false }).limit(10),
  ]);
  const outstanding = (invoices.data ?? []).filter((i) => i.status === "ISSUED" || i.status === "PARTIALLY_PAID").reduce((s, i) => s + Number(i.balance_due ?? 0), 0);
  return {
    orders: { count: orders.count ?? 0, recent: orders.data ?? [] },
    projects: { count: projects.count ?? 0, recent: projects.data ?? [] },
    invoices: { count: invoices.count ?? 0, recent: invoices.data ?? [], outstanding: outstanding.toFixed(3) },
    quotations: { count: quotations.count ?? 0, recent: quotations.data ?? [] },
  };
}

export async function createCustomer(db: Db, input: z.output<typeof crm.createCustomer>, actorId: string) {
  const row: TablesInsert<"customers"> = {
    customer_number: "", // assigned by trigger
    type: input.type, display_name: input.displayName, legal_name: input.legalName ?? null, tax_id: input.taxId ?? null, registration_number: input.registrationNumber ?? null,
    email: input.email ?? null, phone: input.phone ?? null, website: input.website ?? null, industry: input.industry ?? null, preferred_language: input.preferredLanguage,
    payment_terms_days: input.paymentTermsDays, credit_limit: input.creditLimit != null ? Number(input.creditLimit) : null, tags: input.tags, notes: input.notes ?? null, owner_id: input.ownerId ?? actorId, source: input.source ?? null,
  };
  const { data, error } = await db.from("customers").insert(row).select("id").single();
  if (error) throw mapCrmError(error);
  if (input.address) await addAddress(db, data.id, { ...input.address, isDefault: true, isBilling: true });
  if (input.primaryContact) await addContact(db, data.id, { ...input.primaryContact, isPrimary: true, receivesInvoices: true, lastName: input.primaryContact.lastName ?? "" });
  return getCustomer(db, data.id);
}

export async function updateCustomer(db: Db, id: string, input: z.output<typeof crm.updateCustomer>) {
  const patch: TablesUpdate<"customers"> = {};
  if (input.type !== undefined) patch.type = input.type;
  if (input.displayName !== undefined) patch.display_name = input.displayName;
  if (input.legalName !== undefined) patch.legal_name = input.legalName ?? null;
  if (input.taxId !== undefined) patch.tax_id = input.taxId ?? null;
  if (input.registrationNumber !== undefined) patch.registration_number = input.registrationNumber ?? null;
  if (input.email !== undefined) patch.email = input.email ?? null;
  if (input.phone !== undefined) patch.phone = input.phone ?? null;
  if (input.website !== undefined) patch.website = input.website ?? null;
  if (input.industry !== undefined) patch.industry = input.industry ?? null;
  if (input.preferredLanguage !== undefined) patch.preferred_language = input.preferredLanguage;
  if (input.paymentTermsDays !== undefined) patch.payment_terms_days = input.paymentTermsDays;
  if (input.creditLimit !== undefined) patch.credit_limit = input.creditLimit != null ? Number(input.creditLimit) : null;
  if (input.tags !== undefined) patch.tags = input.tags;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.ownerId !== undefined) patch.owner_id = input.ownerId ?? null;
  if (input.source !== undefined) patch.source = input.source ?? null;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  const { error } = await db.from("customers").update(patch).eq("id", id);
  if (error) throw mapCrmError(error);
  return getCustomer(db, id);
}

export async function searchCustomers(db: Db, q: string, limit = 10) {
  const { data, error } = await db.rpc("search_customers", { p_query: q, p_limit: limit });
  if (error) throw errors.internal(error.message);
  return (data ?? []).map((c) => ({ id: c.id, customerNumber: c.customer_number, displayName: c.display_name, type: c.type, email: c.email, phone: c.phone }));
}

/* ───────────────────────── Contacts / addresses / notes ───────────────────────── */

export async function addContact(db: Db, customerId: string, input: z.output<typeof crm.createContact>) {
  if (input.isPrimary) await db.from("customer_contacts").update({ is_primary: false }).eq("customer_id", customerId).eq("is_primary", true);
  const { data, error } = await db.from("customer_contacts").insert({
    customer_id: customerId, first_name: input.firstName, last_name: input.lastName, job_title: input.jobTitle ?? null, email: input.email ?? null, phone: input.phone ?? null,
    mobile: input.mobile ?? null, is_primary: input.isPrimary, receives_invoices: input.receivesInvoices, notes: input.notes ?? null,
  }).select("*").single();
  if (error) throw mapCrmError(error);
  return data;
}

export async function updateContact(db: Db, customerId: string, contactId: string, input: z.output<typeof crm.updateContact>) {
  if (input.isPrimary) await db.from("customer_contacts").update({ is_primary: false }).eq("customer_id", customerId).eq("is_primary", true).neq("id", contactId);
  const patch: TablesUpdate<"customer_contacts"> = {};
  if (input.firstName !== undefined) patch.first_name = input.firstName;
  if (input.lastName !== undefined) patch.last_name = input.lastName;
  if (input.jobTitle !== undefined) patch.job_title = input.jobTitle ?? null;
  if (input.email !== undefined) patch.email = input.email ?? null;
  if (input.phone !== undefined) patch.phone = input.phone ?? null;
  if (input.mobile !== undefined) patch.mobile = input.mobile ?? null;
  if (input.isPrimary !== undefined) patch.is_primary = input.isPrimary;
  if (input.receivesInvoices !== undefined) patch.receives_invoices = input.receivesInvoices;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  const { data, error } = await db.from("customer_contacts").update(patch).eq("id", contactId).eq("customer_id", customerId).select("*").maybeSingle();
  if (error) throw mapCrmError(error);
  if (!data) throw errors.notFound("Contact", contactId);
  return data;
}

export async function deleteContact(db: Db, customerId: string, contactId: string) {
  throwIfError(await db.from("customer_contacts").delete().eq("id", contactId).eq("customer_id", customerId));
}

export async function addAddress(db: Db, customerId: string, input: z.output<typeof crm.createAddress> & { isBilling?: boolean }) {
  if (input.isDefault) await db.from("customer_addresses").update({ is_default: false }).eq("customer_id", customerId).eq("is_default", true);
  const { data, error } = await db.from("customer_addresses").insert({
    customer_id: customerId, label: input.label ?? null, line1: input.line1, line2: input.line2 ?? null, city: input.city, region: input.region ?? null, postal_code: input.postalCode ?? null,
    country: input.country, latitude: input.latitude ?? null, longitude: input.longitude ?? null, is_default: input.isDefault, is_billing: input.isBilling ?? false,
  }).select("*").single();
  if (error) throw mapCrmError(error);
  return data;
}

export async function updateAddress(db: Db, customerId: string, addressId: string, input: z.output<typeof crm.updateAddress> & { isBilling?: boolean }) {
  if (input.isDefault) await db.from("customer_addresses").update({ is_default: false }).eq("customer_id", customerId).eq("is_default", true).neq("id", addressId);
  const patch: TablesUpdate<"customer_addresses"> = {};
  if (input.label !== undefined) patch.label = input.label ?? null;
  if (input.line1 !== undefined) patch.line1 = input.line1;
  if (input.line2 !== undefined) patch.line2 = input.line2 ?? null;
  if (input.city !== undefined) patch.city = input.city;
  if (input.region !== undefined) patch.region = input.region ?? null;
  if (input.postalCode !== undefined) patch.postal_code = input.postalCode ?? null;
  if (input.country !== undefined) patch.country = input.country;
  if (input.isDefault !== undefined) patch.is_default = input.isDefault;
  if (input.isBilling !== undefined) patch.is_billing = input.isBilling;
  const { data, error } = await db.from("customer_addresses").update(patch).eq("id", addressId).eq("customer_id", customerId).select("*").maybeSingle();
  if (error) throw mapCrmError(error);
  if (!data) throw errors.notFound("Address", addressId);
  return data;
}

export async function deleteAddress(db: Db, customerId: string, addressId: string) {
  throwIfError(await db.from("customer_addresses").delete().eq("id", addressId).eq("customer_id", customerId));
}

export async function addNote(db: Db, customerId: string, input: z.output<typeof crm.createNote>, actorId: string) {
  const { data, error } = await db.from("customer_notes").insert({ customer_id: customerId, body: input.body, is_pinned: input.isPinned, created_by: actorId }).select("*").single();
  if (error) throw mapCrmError(error);
  return data;
}

export async function deleteNote(db: Db, customerId: string, noteId: string) {
  throwIfError(await db.from("customer_notes").delete().eq("id", noteId).eq("customer_id", customerId));
}

/* ───────────────────────── Leads ───────────────────────── */

const LEAD_COLUMNS = "id,lead_number,division,status,source,title,customer_id,contact_name,contact_email,contact_phone,company_name,event_date,estimated_value,currency,probability,description,owner_id,lost_reason,converted_rental_request_id,converted_event_project_id,next_action_at,closed_at,created_at,updated_at";

export async function listLeads(db: Db, q: z.output<typeof crm.listLeadsQuery>) {
  let query = db.from("leads").select(`${LEAD_COLUMNS},customer:customers(id,display_name),owner:profiles!leads_owner_id_fkey(id,full_name)`, { count: "exact" });
  if (q.q) query = query.or(`title.ilike.%${q.q}%,contact_name.ilike.%${q.q}%,company_name.ilike.%${q.q}%,lead_number.ilike.%${q.q}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.division) query = query.eq("division", q.division);
  if (q.ownerId) query = query.eq("owner_id", q.ownerId);
  if (q.source) query = query.eq("source", q.source);
  if (q.customerId) query = query.eq("customer_id", q.customerId);
  query = applyPage(query, q, ["created_at", "title", "status", "estimated_value", "event_date", "next_action_at"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

/** All leads (most recent 500) for the pipeline board, grouped client-side by status. */
export async function leadPipeline(db: Db, division?: "RENTAL" | "EVENT_PRODUCTION") {
  let query = db.from("leads").select(`${LEAD_COLUMNS},customer:customers(id,display_name),owner:profiles!leads_owner_id_fkey(id,full_name)`).order("created_at", { ascending: false }).limit(500);
  if (division) query = query.eq("division", division);
  const { data, error } = await query;
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

export async function getLead(db: Db, id: string) {
  const { data, error } = await db
    .from("leads")
    .select(`${LEAD_COLUMNS},customer:customers(id,display_name,customer_number,email,phone),owner:profiles!leads_owner_id_fkey(id,full_name),lead_activities(id,type,body,from_status,to_status,occurred_at,due_at,done_at,created_by,author:profiles!lead_activities_created_by_fkey(full_name))`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Lead", id);
  return data;
}

export async function createLead(db: Db, input: z.output<typeof crm.createLead>, actorId: string) {
  const row: TablesInsert<"leads"> = {
    lead_number: "", division: input.division, title: input.title, source: input.source, customer_id: input.customerId ?? null, contact_name: input.contactName ?? null,
    contact_email: input.contactEmail ?? null, contact_phone: input.contactPhone ?? null, company_name: input.companyName ?? null, event_date: input.eventDate ?? null,
    estimated_value: input.estimatedValue != null ? Number(input.estimatedValue) : null, probability: input.probability ?? null, description: input.description ?? null, owner_id: input.ownerId ?? actorId, next_action_at: input.nextActionAt ?? null,
  };
  const { data, error } = await db.from("leads").insert(row).select("id").single();
  if (error) throw mapCrmError(error);
  return getLead(db, data.id);
}

export async function updateLead(db: Db, id: string, input: z.output<typeof crm.updateLead>) {
  const patch: TablesUpdate<"leads"> = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.division !== undefined) patch.division = input.division;
  if (input.source !== undefined) patch.source = input.source;
  if (input.customerId !== undefined) patch.customer_id = input.customerId ?? null;
  if (input.contactName !== undefined) patch.contact_name = input.contactName ?? null;
  if (input.contactEmail !== undefined) patch.contact_email = input.contactEmail ?? null;
  if (input.contactPhone !== undefined) patch.contact_phone = input.contactPhone ?? null;
  if (input.companyName !== undefined) patch.company_name = input.companyName ?? null;
  if (input.eventDate !== undefined) patch.event_date = input.eventDate ?? null;
  if (input.estimatedValue !== undefined) patch.estimated_value = input.estimatedValue != null ? Number(input.estimatedValue) : null;
  if (input.probability !== undefined) patch.probability = input.probability ?? null;
  if (input.description !== undefined) patch.description = input.description ?? null;
  if (input.ownerId !== undefined) patch.owner_id = input.ownerId ?? null;
  if (input.nextActionAt !== undefined) patch.next_action_at = input.nextActionAt ?? null;
  if (input.lostReason !== undefined) patch.lost_reason = input.lostReason ?? null;
  const { error } = await db.from("leads").update(patch).eq("id", id);
  if (error) throw mapCrmError(error);
  return getLead(db, id);
}

export async function transitionLead(db: Db, id: string, input: z.output<typeof crm.transitionLead>) {
  const patch: TablesUpdate<"leads"> = { status: input.status };
  if (input.status === "LOST" && input.reason) patch.lost_reason = input.reason;
  const { error } = await db.from("leads").update(patch).eq("id", id);
  if (error) throw mapCrmError(error);
  return getLead(db, id);
}

export async function addLeadActivity(db: Db, leadId: string, input: z.output<typeof crm.createLeadActivity>, actorId: string) {
  const { data, error } = await db.from("lead_activities").insert({
    lead_id: leadId, type: input.type, body: input.body, occurred_at: input.occurredAt ?? new Date().toISOString(), due_at: input.dueAt ?? null, created_by: actorId,
  }).select("*").single();
  if (error) throw mapCrmError(error);
  return data;
}

function mapCrmError(e: { code?: string; message?: string; details?: string; hint?: string }) {
  if (e.code === "42501") return errors.forbidden("You do not have permission for this CRM operation");
  if (e.code === "23505") return errors.conflict("A record with the same unique value already exists", { detail: e.details });
  if (e.code === "WE003") return errors.conflict(e.message ?? "Invalid transition");
  return errors.internal(e.message ?? "CRM operation failed", { code: e.code, details: e.details });
}
