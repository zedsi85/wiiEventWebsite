import "server-only";
import type { TablesInsert, TablesUpdate, TypedSupabaseClient } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import { formatMoney } from "@wiievent/shared/money";
import { formatTunisDate } from "@wiievent/shared/dates";
import type { events } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { throwIfError } from "@/server/http/errors";
import { supabaseService } from "@/lib/supabase/server";
import { hasServiceRole, publicEnv } from "@/lib/env";
import { generateDocument } from "@/server/pdf/generate";
import { signedDocumentUrl } from "@/server/pdf/storage";
import { queueEmail } from "@/server/email/send";
import { templates } from "@/server/email/templates";
import { toRange } from "@/components/events/lib";
import { hasAnyPermission, type Actor } from "@/lib/permissions";

type Db = TypedSupabaseClient;
type In<T extends z.ZodType> = z.output<T>;
type PgError = { code?: string; message?: string; details?: string; hint?: string } | null;

/** RPC helper for functions added by migration 0018 (not yet in the generated types until the integrator regenerates them). */
async function rpcUntyped<T>(db: Db, fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await (db as unknown as { rpc: (f: string, a: Record<string, unknown>) => PromiseLike<{ data: unknown; error: PgError }> }).rpc(fn, args);
  return throwIfError(res as { data: unknown; error: PgError }) as T;
}

const n = (v: string | number | null | undefined) => (v === null || v === undefined ? null : Number(v));
const orNull = <T>(v: T | undefined | null) => (v === undefined ? undefined : v ?? null);
/** Escape characters PostgREST treats specially inside or() filters. */
const like = (q: string) => q.replace(/[,()%*]/g, " ").trim();

/* ───────────────────────── People & pickers ───────────────────────── */

export interface Person { id: string; full_name: string; email: string; phone: string | null; job_title: string | null }

/**
 * Active staff profiles for pickers and name resolution. Profiles are only visible to
 * `identity.users.read` under RLS, so the service client is used (names/e-mail only).
 */
export async function listPeople(db: Db): Promise<Person[]> {
  const client = hasServiceRole() ? supabaseService() : db;
  const { data, error } = await client.from("profiles").select("id,full_name,email,phone,job_title").eq("is_active", true).order("full_name").limit(500);
  if (error) throw errors.internal(error.message);
  return (data ?? []).map((p) => ({ ...p, email: String(p.email) }));
}

export async function peopleMap(db: Db): Promise<Record<string, Person>> {
  const people = await listPeople(db);
  return Object.fromEntries(people.map((p) => [p.id, p]));
}

export async function searchEquipment(db: Db, q: string, limit = 15) {
  let query = db.from("equipment").select("id,sku,name,unit,internal_daily_cost,equipment_pricing(daily_price,is_active)").eq("is_active", true).order("name").limit(limit);
  if (q) query = query.or(`name.ilike.%${like(q)}%,sku.ilike.%${like(q)}%`);
  const { data, error } = await query;
  if (error) throw errors.internal(error.message);
  return (data ?? []).map((e) => {
    const pricing = (e.equipment_pricing as { daily_price: number; is_active: boolean }[] | null)?.find((p) => p.is_active) ?? null;
    return { id: e.id, sku: e.sku, name: e.name, unit: e.unit, dailyPrice: pricing?.daily_price ?? null, internalDailyCost: e.internal_daily_cost };
  });
}

export async function listSuppliers(db: Db) {
  const { data, error } = await db.from("suppliers").select("id,name,category,email,phone,is_preferred").eq("is_active", true).order("name").limit(300);
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

export async function listTaxRates(db: Db) {
  const { data } = await db.from("tax_rates").select("id,code,name,rate_percent,is_default").eq("is_active", true).order("rate_percent", { ascending: false });
  return data ?? [];
}

export async function staffDirectory(db: Db) {
  const { data, error } = await db.from("staff_directory").select("id,staff_type,number,display_name,email,phone,title,is_active,daily_rate,hourly_rate").eq("is_active", true).order("display_name").limit(500);
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

/* ───────────────────────── Event leads ───────────────────────── */

export async function listEventLeads(db: Db, q: In<typeof events.listBriefsQuery> & { leadStatus?: string }) {
  let query = db.from("leads").select("id,lead_number,status,source,title,contact_name,company_name,contact_email,contact_phone,event_date,estimated_value,currency,owner_id,converted_event_project_id,created_at,customer:customers(id,display_name)", { count: "exact" })
    .eq("division", "EVENT_PRODUCTION");
  if (q.q) query = query.or(`title.ilike.%${like(q.q)}%,contact_name.ilike.%${like(q.q)}%,company_name.ilike.%${like(q.q)}%,lead_number.ilike.%${like(q.q)}%`);
  if (q.leadStatus) query = query.eq("status", q.leadStatus as never);
  query = applyPage(query, q, ["created_at", "title", "status", "estimated_value", "event_date"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

/* ───────────────────────── Briefs ───────────────────────── */

const BRIEF_LIST = "id,brief_number,status,source,title,event_type,event_date,city,location_name,expected_attendees,estimated_budget,currency,contact_name,company_name,contact_email,contact_phone,assigned_to,converted_project_id,created_at";

export async function listBriefs(db: Db, q: In<typeof events.listBriefsQuery>) {
  let query = db.from("event_briefs").select(`${BRIEF_LIST},customer:customers(id,display_name)`, { count: "exact" });
  if (q.q) query = query.or(`title.ilike.%${like(q.q)}%,contact_name.ilike.%${like(q.q)}%,company_name.ilike.%${like(q.q)}%,brief_number.ilike.%${like(q.q)}%,city.ilike.%${like(q.q)}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.eventType) query = query.eq("event_type", q.eventType);
  if (q.assignedTo) query = query.eq("assigned_to", q.assignedTo);
  query = applyPage(query, q, ["created_at", "event_date", "title", "status", "estimated_budget"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getBrief(db: Db, id: string) {
  const { data, error } = await db.from("event_briefs").select("*,customer:customers(id,display_name,customer_number,email,phone)").eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Event brief", id);
  return data;
}

export async function createBrief(db: Db, input: In<typeof events.createBrief>) {
  const payload = { ...input, estimatedBudget: input.estimatedBudget != null ? Number(input.estimatedBudget) : undefined };
  const b = throwIfError(await db.rpc("submit_event_brief", { p_payload: payload as never }));
  return b;
}

export async function updateBrief(db: Db, id: string, input: In<typeof events.updateBrief>) {
  const patch: TablesUpdate<"event_briefs"> = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.eventType !== undefined) patch.event_type = input.eventType;
  if (input.eventDate !== undefined) patch.event_date = input.eventDate;
  if (input.eventEndDate !== undefined) patch.event_end_date = input.eventEndDate;
  if (input.locationName !== undefined) patch.location_name = input.locationName;
  if (input.city !== undefined) patch.city = input.city;
  if (input.expectedAttendees !== undefined) patch.expected_attendees = input.expectedAttendees;
  if (input.estimatedBudget !== undefined) patch.estimated_budget = n(input.estimatedBudget);
  if (input.notes !== undefined) patch.notes = input.notes;
  if (input.internalNotes !== undefined) patch.internal_notes = input.internalNotes;
  throwIfError(await db.from("event_briefs").update(patch).eq("id", id));
  return getBrief(db, id);
}

export async function assignBrief(db: Db, id: string, userId: string | null) {
  return rpcUntyped(db, "assign_event_brief", { p_brief_id: id, p_user_id: userId });
}

export async function convertBrief(db: Db, id: string, input: In<typeof events.convertBrief>) {
  // create_project_from_brief does not look at the brief status: a DECLINED brief (lead LOST) would become a project.
  const { data: brief } = await db.from("event_briefs").select("status").eq("id", id).maybeSingle();
  if (brief?.status === "DECLINED") throw errors.invalidTransition("DECLINED", "CONVERTED", "event brief");
  return throwIfError(await db.rpc("create_project_from_brief", {
    p_brief_id: id, p_customer_id: input.customerId, p_project_manager_id: input.projectManagerId, p_sales_owner_id: input.salesOwnerId,
  }));
}

export async function declineBrief(db: Db, id: string, reason: string) {
  return rpcUntyped(db, "decline_event_brief", { p_brief_id: id, p_reason: reason });
}

/* ───────────────────────── Projects ───────────────────────── */

/**
 * Who may see a project's money (contract value, estimated / actual cost, margin): readers of budgets,
 * proposals or the finance overview. Crew, logistics and warehouse roles read projects for the
 * operational data only, so these figures are blanked for them (API, project pages, execution screen).
 */
export const PROJECT_FINANCIALS_READ = ["events.budgets.read", "events.proposals.read", "finance.overview.read"];
export const canSeeProjectFinancials = (actor: Pick<Actor, "permissions"> | null | undefined) => hasAnyPermission(actor, PROJECT_FINANCIALS_READ);
export function withoutFinancials<T extends object>(row: T): Omit<T, "contract_value" | "estimated_cost" | "actual_cost"> & { contract_value: null; estimated_cost: null; actual_cost: null } {
  return { ...row, contract_value: null, estimated_cost: null, actual_cost: null };
}

const PROJECT_LIST = "id,project_number,status,title,event_type,starts_at,ends_at,setup_starts_at,dismantle_ends_at,venue_name,city,expected_attendees,project_manager_id,sales_owner_id,contract_value,estimated_cost,actual_cost,currency,created_at,customer:customers(id,display_name)";

export async function listProjects(db: Db, q: In<typeof events.listProjectsQuery>) {
  let query = db.from("event_projects").select(PROJECT_LIST, { count: "exact" });
  if (q.q) query = query.or(`title.ilike.%${like(q.q)}%,project_number.ilike.%${like(q.q)}%,venue_name.ilike.%${like(q.q)}%,city.ilike.%${like(q.q)}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.projectManagerId) query = query.eq("project_manager_id", q.projectManagerId);
  if (q.customerId) query = query.eq("customer_id", q.customerId);
  if (q.eventType) query = query.eq("event_type", q.eventType);
  if (q.from) query = query.gte("starts_at", `${q.from}T00:00:00+01:00`);
  if (q.to) query = query.lte("starts_at", `${q.to}T23:59:59+01:00`);
  query = applyPage(query, q, ["starts_at", "created_at", "title", "status", "contract_value", "project_number"], "starts_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getProject(db: Db, id: string) {
  const { data, error } = await db.from("event_projects")
    .select("*,customer:customers(id,display_name,customer_number,email,phone),contact:customer_contacts(id,first_name,last_name,email,phone),event_project_contacts(*)")
    .eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Event project", id);
  return data;
}

export async function projectActivity(db: Db, id: string, limit = 50) {
  const { data } = await db.from("event_project_activity_logs").select("id,type,message,metadata,created_by,created_at").eq("project_id", id).order("created_at", { ascending: false }).limit(limit);
  return data ?? [];
}

function projectPatch(input: In<typeof events.updateProject>): TablesUpdate<"event_projects"> {
  const p: TablesUpdate<"event_projects"> = {};
  if (input.customerId !== undefined) p.customer_id = input.customerId;
  if (input.title !== undefined) p.title = input.title;
  if (input.eventType !== undefined) p.event_type = input.eventType;
  if (input.description !== undefined) p.description = input.description;
  if (input.startsAt !== undefined) p.starts_at = input.startsAt;
  if (input.endsAt !== undefined) p.ends_at = input.endsAt;
  if (input.setupStartsAt !== undefined) p.setup_starts_at = input.setupStartsAt;
  if (input.dismantleEndsAt !== undefined) p.dismantle_ends_at = input.dismantleEndsAt;
  if (input.venueName !== undefined) p.venue_name = input.venueName;
  if (input.city !== undefined) p.city = input.city;
  if (input.expectedAttendees !== undefined) p.expected_attendees = input.expectedAttendees;
  if (input.projectManagerId !== undefined) p.project_manager_id = input.projectManagerId;
  if (input.salesOwnerId !== undefined) p.sales_owner_id = input.salesOwnerId;
  if (input.contactId !== undefined) p.contact_id = input.contactId;
  if (input.internalNotes !== undefined) p.internal_notes = input.internalNotes;
  if (input.riskNotes !== undefined) p.risk_notes = input.riskNotes;
  return p;
}

export async function createProject(db: Db, input: In<typeof events.createProject>, actorId: string) {
  const row: TablesInsert<"event_projects"> = {
    project_number: "", customer_id: input.customerId, title: input.title, event_type: input.eventType, description: input.description ?? null,
    starts_at: input.startsAt ?? null, ends_at: input.endsAt ?? null, setup_starts_at: input.setupStartsAt ?? null, dismantle_ends_at: input.dismantleEndsAt ?? null,
    venue_name: input.venueName ?? null, city: input.city ?? null, expected_attendees: input.expectedAttendees ?? null,
    project_manager_id: input.projectManagerId ?? null, sales_owner_id: input.salesOwnerId ?? actorId, contact_id: input.contactId ?? null,
    internal_notes: input.internalNotes ?? null, risk_notes: input.riskNotes ?? null, created_by: actorId,
  };
  const { data: wh } = await db.from("warehouses").select("id").eq("is_default", true).limit(1).maybeSingle();
  if (wh) row.warehouse_id = wh.id;
  const created = throwIfError(await db.from("event_projects").insert(row).select("id").single())!;
  await db.from("event_project_activity_logs").insert({ project_id: created.id, type: "CREATED", message: "Project created", created_by: actorId });
  return getProject(db, created.id);
}

export async function updateProject(db: Db, id: string, input: In<typeof events.updateProject>) {
  throwIfError(await db.from("event_projects").update(projectPatch(input)).eq("id", id));
  return getProject(db, id);
}

export async function transitionProject(db: Db, id: string, input: In<typeof events.transitionProject>) {
  if (input.status === "APPROVED") throw errors.conflict("Projects are approved by recording the customer's approval of a proposal");
  return throwIfError(await db.rpc("transition_event_project", { p_project_id: id, p_status: input.status, p_reason: input.reason }));
}

export async function addActivityNote(db: Db, projectId: string, message: string, actorId: string) {
  return throwIfError(await db.from("event_project_activity_logs").insert({ project_id: projectId, type: "NOTE", message, created_by: actorId }).select("*").single());
}

export async function createProjectContact(db: Db, projectId: string, input: In<typeof events.createProjectContact>) {
  return throwIfError(await db.from("event_project_contacts").insert({
    project_id: projectId, name: input.name, role: input.role, phone: input.phone ?? null, email: input.email ?? null, is_emergency: input.isEmergency || input.role === "EMERGENCY", notes: input.notes ?? null,
  }).select("*").single());
}

export async function updateProjectContact(db: Db, projectId: string, contactId: string, input: In<typeof events.updateProjectContact>) {
  const p: TablesUpdate<"event_project_contacts"> = {};
  if (input.name !== undefined) p.name = input.name;
  if (input.role !== undefined) p.role = input.role;
  if (input.phone !== undefined) p.phone = input.phone;
  if (input.email !== undefined) p.email = input.email;
  if (input.isEmergency !== undefined) p.is_emergency = input.isEmergency;
  if (input.notes !== undefined) p.notes = input.notes;
  const { data, error } = await db.from("event_project_contacts").update(p).eq("id", contactId).eq("project_id", projectId).select("*").maybeSingle();
  if (error) throwIfError({ data: null, error });
  if (!data) throw errors.notFound("Contact", contactId);
  return data;
}

export async function deleteProjectContact(db: Db, projectId: string, contactId: string) {
  throwIfError(await db.from("event_project_contacts").delete().eq("id", contactId).eq("project_id", projectId));
}

/* Documents ------------------------------------------------------------- */

const MAX_UPLOAD = 25 * 1024 * 1024;
const ALLOWED_MIME = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/plain"]);

export async function listProjectDocuments(db: Db, projectId: string, withUrls = true) {
  const { data, error } = await db.from("event_project_documents").select("id,title,kind,storage_bucket,storage_path,mime_type,size_bytes,uploaded_by,created_at").eq("project_id", projectId).order("created_at", { ascending: false });
  if (error) throw errors.internal(error.message);
  const rows = data ?? [];
  if (!withUrls || !hasServiceRole()) return rows.map((d) => ({ ...d, url: null as string | null }));
  return Promise.all(rows.map(async (d) => ({ ...d, url: await signedDocumentUrl(d.storage_path, 600, d.title).catch(() => null) })));
}

export async function uploadProjectDocument(db: Db, projectId: string, form: FormData, actorId: string) {
  const file = form.get("file");
  if (!(file instanceof File)) throw errors.validation("A file is required", [{ path: "file", message: "Required" }]);
  if (file.size === 0 || file.size > MAX_UPLOAD) throw errors.validation("File must be between 1 byte and 25 MB", [{ path: "file", message: "Invalid size" }]);
  if (!ALLOWED_MIME.has(file.type)) throw errors.validation("Unsupported file type", [{ path: "file", message: file.type || "unknown" }]);
  const title = String(form.get("title") ?? "").trim() || file.name;
  const kindRaw = String(form.get("kind") ?? "OTHER");
  const kind = /^[A-Z_]{1,30}$/.test(kindRaw) ? kindRaw : "OTHER";
  // Make sure the caller can see the project before touching storage.
  const { data: project } = await db.from("event_projects").select("id").eq("id", projectId).maybeSingle();
  if (!project) throw errors.notFound("Event project", projectId);
  if (!hasServiceRole()) throw errors.integrationUnavailable("Supabase storage (service role)");
  const safe = file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-120);
  const path = `event-projects/${projectId}/${Date.now()}-${safe}`;
  const { error: upErr } = await supabaseService().storage.from("documents").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (upErr) throw errors.internal(`Storage upload failed: ${upErr.message}`);
  const row = throwIfError(await db.from("event_project_documents").insert({
    project_id: projectId, title, kind, storage_bucket: "documents", storage_path: path, mime_type: file.type, size_bytes: file.size, uploaded_by: actorId,
  }).select("*").single());
  await db.from("event_project_activity_logs").insert({ project_id: projectId, type: "DOCUMENT", message: `Document uploaded: ${title}`, created_by: actorId });
  return row;
}

export async function deleteProjectDocument(db: Db, projectId: string, docId: string) {
  const { data } = await db.from("event_project_documents").select("storage_path").eq("id", docId).eq("project_id", projectId).maybeSingle();
  if (!data) throw errors.notFound("Document", docId);
  throwIfError(await db.from("event_project_documents").delete().eq("id", docId).eq("project_id", projectId));
  if (hasServiceRole()) await supabaseService().storage.from("documents").remove([data.storage_path]);
}

/* Finance --------------------------------------------------------------- */

export interface Profitability {
  projectId: string; projectNumber: string; currency: string; status: string; contractValue: number; invoicedNet: number; invoicedTotal: number; collected: number; outstanding: number;
  estimatedCost: number; actualCost: number; costBreakdown: Record<string, number>; expectedProfit: number; expectedMarginPercent: number; actualProfit: number; actualMarginPercent: number;
}

export async function projectProfitability(db: Db, id: string): Promise<Profitability> {
  const data = throwIfError(await db.rpc("project_profitability", { p_project_id: id }));
  if (!data) throw errors.notFound("Event project", id);
  return data as unknown as Profitability;
}

export async function projectInvoices(db: Db, id: string) {
  const { data } = await db.from("invoices").select("id,invoice_number,draft_reference,kind,status,issue_date,due_date,net_total,total,balance_due,currency").eq("event_project_id", id).order("created_at", { ascending: false });
  return data ?? [];
}

export async function createProjectInvoice(db: Db, id: string, input: In<typeof events.createProjectInvoice>) {
  // create_invoice_from_event_project re-bills every proposal line each time it is called: a second FINAL invoice
  // (or a deposit after the balance) would invoice the customer twice.
  const { data: existing } = await db.from("invoices").select("id,invoice_number,draft_reference,status").eq("event_project_id", id).eq("kind", "FINAL").neq("status", "CANCELLED").limit(1);
  const final = existing?.[0];
  if (final) throw errors.conflict(`This project already has a final invoice (${final.invoice_number ?? final.draft_reference ?? "draft"}, ${final.status}). Cancel or delete it first, or use a credit note.`, { invoiceId: final.id });
  return throwIfError(await db.rpc("create_invoice_from_event_project", { p_project_id: id, p_kind: input.kind, p_percent: input.kind === "DEPOSIT" ? input.percent : 100 }));
}

/* Requirements ---------------------------------------------------------- */

export async function projectRequirements(db: Db, id: string) {
  const [eq, staff, sup, assignments] = await Promise.all([
    db.from("event_equipment_requirements").select("id,equipment_id,warehouse_id,quantity,starts_at,ends_at,status,internal_cost,notes,equipment:equipment(id,sku,name,tracking_type),warehouse:warehouses(id,name)").eq("project_id", id).order("created_at"),
    db.from("event_staff_requirements").select("id,role_title,skill_code,headcount,starts_at,ends_at,budgeted_cost,status,notes").eq("project_id", id).order("created_at"),
    db.from("event_supplier_requirements").select("id,supplier_id,category,description,quantity,estimated_cost,purchase_order_id,status,notes,supplier:suppliers(id,name),purchase_order:purchase_orders!event_supplier_requirements_po_fk(id,po_number,status,total)").eq("project_id", id).order("created_at"),
    db.from("staff_assignments").select("id,staff_type,staff_id,staff_requirement_id,role_title,period,status,rate_kind,rate_amount,planned_cost,actual_cost").eq("event_project_id", id).neq("status", "CANCELLED"),
  ]);
  // Requirements and purchase orders reference each other (two foreign keys), so the embed above names its
  // relationship; a failing query must surface instead of showing an empty list.
  for (const r of [eq, staff, sup]) if (r.error) throw errors.internal(r.error.message);
  return { equipment: eq.data ?? [], staff: staff.data ?? [], suppliers: sup.data ?? [], assignments: assignments.data ?? [] };
}

export async function reserveEquipment(db: Db, id: string, requirementIds?: string[]) {
  const reserved = throwIfError(await db.rpc("reserve_project_equipment", { p_project_id: id, p_requirement_ids: requirementIds?.length ? requirementIds : undefined }));
  return { reserved };
}

export async function assignStaffToRequirement(db: Db, projectId: string, reqId: string, input: In<typeof events.assignStaff>) {
  const { data: req } = await db.from("event_staff_requirements").select("id,role_title,project_id").eq("id", reqId).eq("project_id", projectId).maybeSingle();
  if (!req) throw errors.notFound("Staff requirement", reqId);
  return throwIfError(await db.rpc("assign_staff", {
    p_staff_type: input.staffType, p_staff_id: input.staffId, p_period: toRange(input.startsAt, input.endsAt), p_role_title: input.roleTitle ?? req.role_title,
    p_event_project_id: projectId, p_staff_requirement_id: reqId, p_rate_kind: input.rateKind, p_rate_amount: input.rateAmount != null ? Number(input.rateAmount) : undefined,
    p_status: input.status, p_notes: input.notes,
  }));
}

export async function createPurchaseOrderFromRequirement(db: Db, projectId: string, reqId: string, supplierId?: string) {
  const { data: req } = await db.from("event_supplier_requirements").select("id,supplier_id,purchase_order_id").eq("id", reqId).eq("project_id", projectId).maybeSingle();
  if (!req) throw errors.notFound("Supplier requirement", reqId);
  // The SQL function raises invalid_parameter_value (a 500 through the shared mapper) when no supplier is known.
  if (!supplierId && !req.supplier_id && !req.purchase_order_id) throw errors.validation("Choose a supplier for this requirement", [{ path: "supplierId", message: "A supplier must be chosen" }]);
  return throwIfError(await db.rpc("create_purchase_order_from_requirement", { p_requirement_id: reqId, p_supplier_id: supplierId }));
}

/** Lightweight project list for filters/pickers (open projects first). */
export async function projectOptions(db: Db) {
  const { data } = await db.from("event_projects").select("id,project_number,title,status").not("status", "in", "(COMPLETED,CANCELLED,LOST)").order("starts_at", { ascending: true, nullsFirst: false }).limit(300);
  return data ?? [];
}

/* Calendar -------------------------------------------------------------- */

export async function calendar(db: Db, from: string, to: string) {
  const fromTs = `${from}T00:00:00+01:00`; const toTs = `${to}T23:59:59+01:00`;
  // Overlap on the widest window: setup → dismantling, falling back to event dates.
  const { data, error } = await db.from("event_projects")
    .select("id,project_number,title,status,starts_at,ends_at,setup_starts_at,dismantle_ends_at,venue_name,city,customer:customers(id,display_name)")
    .not("starts_at", "is", null)
    .not("status", "in", "(CANCELLED,LOST)")
    .lte("starts_at", toTs)
    .or(`dismantle_ends_at.gte.${fromTs},and(dismantle_ends_at.is.null,ends_at.gte.${fromTs}),and(dismantle_ends_at.is.null,ends_at.is.null,starts_at.gte.${fromTs})`)
    .order("starts_at")
    .limit(500);
  if (error) throw errors.internal(error.message);
  // Include projects whose setup starts before `to` even if the event itself starts later.
  const { data: setupOnly } = await db.from("event_projects")
    .select("id,project_number,title,status,starts_at,ends_at,setup_starts_at,dismantle_ends_at,venue_name,city,customer:customers(id,display_name)")
    .not("status", "in", "(CANCELLED,LOST)").gt("starts_at", toTs).lte("setup_starts_at", toTs).limit(100);
  const seen = new Set((data ?? []).map((p) => p.id));
  return [...(data ?? []), ...(setupOnly ?? []).filter((p) => !seen.has(p.id))];
}

/* ───────────────────────── Proposals ───────────────────────── */

export async function listProposals(db: Db, q: In<typeof events.listProposalsQuery>) {
  let query = db.from("event_proposals")
    .select("id,proposal_number,status,title,currency,valid_until,sent_at,accepted_at,created_at,project_id,current_version_id,project:event_projects(id,project_number,title,status),customer:customers(id,display_name),current:event_proposal_versions!event_proposals_current_version_fk(id,version_number,status,net_total,total,expected_margin_percent)", { count: "exact" });
  if (q.q) query = query.or(`title.ilike.%${like(q.q)}%,proposal_number.ilike.%${like(q.q)}%`);
  if (q.status) query = query.eq("status", q.status);
  if (q.projectId) query = query.eq("project_id", q.projectId);
  if (q.customerId) query = query.eq("customer_id", q.customerId);
  query = applyPage(query, q, ["created_at", "proposal_number", "title", "status", "valid_until", "sent_at"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getProposal(db: Db, id: string, versionId?: string) {
  const { data: pr, error } = await db.from("event_proposals")
    .select("*,project:event_projects(id,project_number,title,status,starts_at,ends_at,venue_name,city,project_manager_id),customer:customers(id,display_name,email,phone,customer_number)")
    .eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!pr) throw errors.notFound("Proposal", id);
  const { data: versions } = await db.from("event_proposal_versions").select("*").eq("proposal_id", id).order("version_number", { ascending: false });
  const all = versions ?? [];
  const version = all.find((v) => v.id === (versionId ?? pr.current_version_id)) ?? all[0] ?? null;
  let sections: { id: string; title: string; description: string | null; sort_order: number }[] = [];
  let items: Awaited<ReturnType<typeof versionItems>> = [];
  if (version) {
    const [s, it] = await Promise.all([
      db.from("event_proposal_sections").select("id,title,description,sort_order").eq("version_id", version.id).order("sort_order").order("created_at"),
      versionItems(db, version.id),
    ]);
    sections = s.data ?? [];
    items = it;
  }
  return { ...pr, versions: all, version, sections, items };
}

async function versionItems(db: Db, versionId: string) {
  const { data, error } = await db.from("event_proposal_items")
    .select("*,equipment:equipment(id,sku,name),supplier:suppliers(id,name)")
    .eq("version_id", versionId).order("sort_order").order("created_at");
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

export async function createProposal(db: Db, input: In<typeof events.createProposal>) {
  return throwIfError(await db.rpc("create_event_proposal", { p_project_id: input.projectId, p_title: input.title }));
}

export async function updateProposal(db: Db, id: string, input: In<typeof events.updateProposal>) {
  const p: TablesUpdate<"event_proposals"> = {};
  if (input.title !== undefined) p.title = input.title;
  if (input.validUntil !== undefined) p.valid_until = input.validUntil;
  if (input.paymentTerms !== undefined) p.payment_terms = input.paymentTerms;
  if (input.termsAndConditions !== undefined) p.terms_and_conditions = input.termsAndConditions;
  if (input.notes !== undefined) p.notes = input.notes;
  if (input.internalNotes !== undefined) p.internal_notes = input.internalNotes;
  const { data: pr } = await db.from("event_proposals").select("id,status,current_version_id").eq("id", id).maybeSingle();
  if (!pr) throw errors.notFound("Proposal", id);
  if (pr.status === "ACCEPTED" || pr.status === "CANCELLED") throw errors.conflict(`Proposal is ${pr.status} and can no longer be edited`);
  if (Object.keys(p).length) throwIfError(await db.from("event_proposals").update(p).eq("id", id));
  if (input.summary !== undefined && pr.current_version_id) {
    const { data: v } = await db.from("event_proposal_versions").select("status").eq("id", pr.current_version_id).maybeSingle();
    if (v?.status !== "DRAFT") throw errors.documentImmutable("The current version is issued; create a new version to change its summary");
    throwIfError(await db.from("event_proposal_versions").update({ summary: input.summary }).eq("id", pr.current_version_id));
  }
  return getProposal(db, id);
}

async function currentDraftVersion(db: Db, proposalId: string): Promise<string> {
  const { data: pr } = await db.from("event_proposals").select("current_version_id").eq("id", proposalId).maybeSingle();
  if (!pr?.current_version_id) throw errors.notFound("Proposal", proposalId);
  return pr.current_version_id;
}

export async function createSection(db: Db, proposalId: string, input: In<typeof events.createSection>) {
  const versionId = await currentDraftVersion(db, proposalId);
  let sort = input.sortOrder;
  if (sort === undefined) {
    const { data } = await db.from("event_proposal_sections").select("sort_order").eq("version_id", versionId).order("sort_order", { ascending: false }).limit(1);
    sort = (data?.[0]?.sort_order ?? 0) + 1;
  }
  return throwIfError(await db.from("event_proposal_sections").insert({ version_id: versionId, title: input.title, description: input.description ?? null, sort_order: sort }).select("*").single());
}

async function assertChildOfProposal(db: Db, proposalId: string, table: "event_proposal_sections" | "event_proposal_items", childId: string) {
  const { data: child } = await db.from(table).select("id,version_id").eq("id", childId).maybeSingle();
  if (!child) throw errors.notFound(table === "event_proposal_sections" ? "Section" : "Item", childId);
  const { data: v } = await db.from("event_proposal_versions").select("proposal_id").eq("id", child.version_id).maybeSingle();
  if (v?.proposal_id !== proposalId) throw errors.notFound(table === "event_proposal_sections" ? "Section" : "Item", childId);
}

export async function updateSection(db: Db, proposalId: string, sectionId: string, input: In<typeof events.updateSection>) {
  await assertChildOfProposal(db, proposalId, "event_proposal_sections", sectionId);
  const p: TablesUpdate<"event_proposal_sections"> = {};
  if (input.title !== undefined) p.title = input.title;
  if (input.description !== undefined) p.description = input.description;
  if (input.sortOrder !== undefined) p.sort_order = input.sortOrder;
  return throwIfError(await db.from("event_proposal_sections").update(p).eq("id", sectionId).select("*").single());
}

export async function deleteSection(db: Db, proposalId: string, sectionId: string) {
  await assertChildOfProposal(db, proposalId, "event_proposal_sections", sectionId);
  // Items of the section are removed with it (they would otherwise silently become unsectioned).
  throwIfError(await db.from("event_proposal_items").delete().eq("section_id", sectionId));
  throwIfError(await db.from("event_proposal_sections").delete().eq("id", sectionId));
}

function itemRow(input: Partial<In<typeof events.createItem>>): TablesUpdate<"event_proposal_items"> {
  const r: TablesUpdate<"event_proposal_items"> = {};
  if (input.sectionId !== undefined) r.section_id = input.sectionId;
  if (input.category !== undefined) r.category = input.category;
  if (input.description !== undefined) r.description = input.description;
  if (input.equipmentId !== undefined) r.equipment_id = input.equipmentId;
  if (input.supplierId !== undefined) r.supplier_id = input.supplierId;
  if (input.staffRole !== undefined) r.staff_role = input.staffRole;
  if (input.quantity !== undefined) r.quantity = input.quantity;
  if (input.duration !== undefined) r.duration = input.duration;
  if (input.unit !== undefined) r.unit = input.unit;
  if (input.unitCost !== undefined) r.unit_cost = Number(input.unitCost);
  if (input.unitPrice !== undefined) r.unit_price = Number(input.unitPrice);
  if (input.discountPercent !== undefined) r.discount_percent = input.discountPercent;
  if (input.discountAmount !== undefined) r.discount_amount = Number(input.discountAmount);
  if (input.taxRateId !== undefined) { r.tax_rate_id = input.taxRateId; if (input.taxRateId === null) r.tax_rate_percent = 0; }
  if (input.isOptional !== undefined) r.is_optional = input.isOptional;
  if (input.sortOrder !== undefined) r.sort_order = input.sortOrder;
  if (input.notes !== undefined) r.notes = input.notes;
  return r;
}

export async function createItem(db: Db, proposalId: string, input: In<typeof events.createItem>) {
  const versionId = await currentDraftVersion(db, proposalId);
  if (input.sectionId) {
    const { data: s } = await db.from("event_proposal_sections").select("version_id").eq("id", input.sectionId).maybeSingle();
    if (s?.version_id !== versionId) throw errors.validation("Section does not belong to the current version", [{ path: "sectionId", message: "Invalid section" }]);
  }
  let sort = input.sortOrder;
  if (sort === undefined) {
    const { data } = await db.from("event_proposal_items").select("sort_order").eq("version_id", versionId).order("sort_order", { ascending: false }).limit(1);
    sort = (data?.[0]?.sort_order ?? 0) + 1;
  }
  let taxRateId = input.taxRateId;
  if (taxRateId === undefined) {
    const { data: def } = await db.from("tax_rates").select("id").eq("is_default", true).eq("is_active", true).limit(1).maybeSingle();
    taxRateId = def?.id ?? null;
  }
  const row = { ...itemRow({ ...input, taxRateId, sortOrder: sort }), version_id: versionId, description: input.description } as TablesInsert<"event_proposal_items">;
  return throwIfError(await db.from("event_proposal_items").insert(row).select("*").single());
}

export async function updateItem(db: Db, proposalId: string, itemId: string, input: In<typeof events.updateItem>) {
  await assertChildOfProposal(db, proposalId, "event_proposal_items", itemId);
  return throwIfError(await db.from("event_proposal_items").update(itemRow(input)).eq("id", itemId).select("*").single());
}

export async function deleteItem(db: Db, proposalId: string, itemId: string) {
  await assertChildOfProposal(db, proposalId, "event_proposal_items", itemId);
  throwIfError(await db.from("event_proposal_items").delete().eq("id", itemId));
}

export async function newProposalVersion(db: Db, id: string) {
  return throwIfError(await db.rpc("new_proposal_version", { p_proposal_id: id }));
}

/**
 * Issue + send: freezes the current version (SQL), renders the PROPOSAL PDF for the issued
 * version, stores it, and e-mails the customer a short-lived link. PDF/e-mail failures are
 * reported back but never roll back the issued state.
 */
export async function sendProposal(db: Db, id: string, input: In<typeof events.sendProposal>, actorId: string) {
  // send_event_proposal sets the proposal to SENT whatever its status: re-sending an ACCEPTED proposal would
  // reopen it (and allow a second approval, with a second budget and task set).
  const { data: current } = await db.from("event_proposals").select("status").eq("id", id).maybeSingle();
  if (!current) throw errors.notFound("Proposal", id);
  if (["ACCEPTED", "CANCELLED", "SUPERSEDED", "EXPIRED"].includes(current.status)) throw errors.invalidTransition(current.status, "SENT", "proposal");
  const sent = throwIfError(await db.rpc("send_event_proposal", { p_proposal_id: id, p_to_email: input.toEmail }))!;
  const result: { proposal: typeof sent; documentId: string | null; emailQueued: boolean; warnings: string[] } = { proposal: sent, documentId: null, emailQueued: false, warnings: [] };
  const versionId = sent.current_version_id;
  if (!versionId) return result;
  try {
    const doc = await generateDocument("PROPOSAL", versionId, actorId);
    result.documentId = doc.id;
    await db.from("event_proposal_versions").update({ document_id: doc.id }).eq("id", versionId);
    const to = sent.sent_to_email;
    if (to) {
      const { data: v } = await db.from("event_proposal_versions").select("total").eq("id", versionId).maybeSingle();
      const { data: cust } = await db.from("customers").select("display_name").eq("id", sent.customer_id).maybeSingle();
      const url = await signedDocumentUrl(doc.storagePath, 60 * 60 * 24 * 7, `${sent.proposal_number}.pdf`);
      const mail = templates.proposalSent({
        contactName: input.contactName ?? cust?.display_name ?? "", number: sent.proposal_number, title: sent.title,
        total: formatMoney(v?.total ?? 0, sent.currency), validUntil: sent.valid_until ? formatTunisDate(sent.valid_until) : "—", url,
      });
      await queueEmail({ to, subject: mail.subject, html: mail.html, template: "proposalSent", entityType: "event_proposal", entityId: sent.id });
      result.emailQueued = true;
    } else {
      result.warnings.push("No recipient e-mail: the proposal was issued but not e-mailed.");
    }
  } catch (e) {
    result.warnings.push(`Proposal issued, but the PDF/e-mail step failed: ${(e as Error).message}`);
  }
  return result;
}

export async function approveProposal(db: Db, id: string, input: In<typeof events.approveProposal>) {
  return throwIfError(await db.rpc("approve_event_proposal", {
    p_proposal_id: id, p_accepted_by_name: input.acceptedByName, p_method: input.method, p_notes: input.notes, p_project_manager_id: input.projectManagerId,
  }));
}

export async function rejectProposal(db: Db, id: string, reason: string) {
  return rpcUntyped(db, "reject_event_proposal", { p_proposal_id: id, p_reason: reason });
}

/** Signed URL of the PROPOSAL PDF of a version: issued versions reuse their stored file; drafts are re-rendered. */
export async function proposalPdf(db: Db, id: string, versionId: string | undefined, actorId: string) {
  const { data: pr } = await db.from("event_proposals").select("id,proposal_number,current_version_id").eq("id", id).maybeSingle();
  if (!pr) throw errors.notFound("Proposal", id);
  const vid = versionId ?? pr.current_version_id;
  const { data: v } = await db.from("event_proposal_versions").select("id,version_number,status,document_id").eq("id", vid ?? "").eq("proposal_id", id).maybeSingle();
  if (!v) throw errors.notFound("Proposal version", vid ?? "");
  let path: string | null = null;
  if (v.status !== "DRAFT" && v.document_id) {
    const { data: doc } = await (hasServiceRole() ? supabaseService() : db).from("documents").select("storage_path").eq("id", v.document_id).maybeSingle();
    path = doc?.storage_path ?? null;
  }
  if (!path) {
    const doc = await generateDocument("PROPOSAL", v.id, actorId);
    path = doc.storagePath;
    if (v.status !== "DRAFT") await db.from("event_proposal_versions").update({ document_id: doc.id }).eq("id", v.id);
  }
  const name = `${pr.proposal_number}-v${v.version_number}${v.status === "DRAFT" ? "-draft" : ""}.pdf`;
  return { url: await signedDocumentUrl(path, 600, name), fileName: name, versionStatus: v.status };
}

/* ───────────────────────── Budgets ───────────────────────── */

export async function listBudgets(db: Db, q: In<typeof events.listBudgetsQuery>) {
  let query = db.from("event_budgets")
    .select("id,project_id,version,status,currency,total_revenue,total_estimated_cost,total_actual_cost,expected_margin_percent,approved_at,created_at,project:event_projects(id,project_number,title,status,starts_at)", { count: "exact" });
  if (q.status) query = query.eq("status", q.status);
  if (q.projectId) query = query.eq("project_id", q.projectId);
  if (q.q) {
    const { data: ids } = await db.from("event_projects").select("id").or(`title.ilike.%${like(q.q)}%,project_number.ilike.%${like(q.q)}%`).limit(200);
    query = query.in("project_id", (ids ?? []).map((r) => r.id).concat("00000000-0000-0000-0000-000000000000"));
  }
  query = applyPage(query, q, ["created_at", "total_revenue", "total_estimated_cost", "total_actual_cost", "expected_margin_percent", "status"], "created_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

export async function projectBudgets(db: Db, projectId: string) {
  const { data, error } = await db.from("event_budgets").select("*,event_budget_items(*)").eq("project_id", projectId).order("version", { ascending: false });
  if (error) throw errors.internal(error.message);
  return (data ?? []).map((b) => ({ ...b, event_budget_items: [...(b.event_budget_items ?? [])].sort((a, c) => a.sort_order - c.sort_order) }));
}

export async function getBudget(db: Db, id: string) {
  const { data, error } = await db.from("event_budgets").select("*,event_budget_items(*),project:event_projects(id,project_number,title,status)").eq("id", id).maybeSingle();
  if (error) throw errors.internal(error.message);
  if (!data) throw errors.notFound("Budget", id);
  return data;
}

export async function updateBudget(db: Db, id: string, input: In<typeof events.updateBudget>) {
  if (input.notes !== undefined) throwIfError(await db.from("event_budgets").update({ notes: input.notes }).eq("id", id));
  return getBudget(db, id);
}

export async function updateBudgetItem(db: Db, budgetId: string, itemId: string, input: In<typeof events.updateBudgetItem>) {
  const { data: b } = await db.from("event_budgets").select("status").eq("id", budgetId).maybeSingle();
  if (!b) throw errors.notFound("Budget", budgetId);
  const p: TablesUpdate<"event_budget_items"> = {};
  if (input.category !== undefined) p.category = input.category;
  if (input.description !== undefined) p.description = input.description;
  if (input.quantity !== undefined) p.quantity = input.quantity;
  if (input.estimatedUnitCost !== undefined) p.estimated_unit_cost = Number(input.estimatedUnitCost);
  if (input.revenue !== undefined) p.revenue = Number(input.revenue);
  if (input.notes !== undefined) p.notes = input.notes;
  const touchesEstimates = Object.keys(p).some((k) => k !== "notes");
  if (touchesEstimates && b.status !== "DRAFT") throw errors.documentImmutable(`Budget is ${b.status}; open a revision to change estimates`);
  const { data, error } = await db.from("event_budget_items").update(p).eq("id", itemId).eq("budget_id", budgetId).select("*").maybeSingle();
  if (error) throwIfError({ data: null, error });
  if (!data) throw errors.notFound("Budget item", itemId);
  return data;
}

export async function reviseBudget(db: Db, projectId: string) {
  return rpcUntyped(db, "revise_event_budget", { p_project_id: projectId });
}

export async function approveBudget(db: Db, budgetId: string) {
  return rpcUntyped(db, "approve_event_budget", { p_budget_id: budgetId });
}

/* ───────────────────────── Planning ───────────────────────── */

const TASK_COLUMNS = "id,project_id,milestone_id,title,description,status,priority,category,assignee_id,due_at,started_at,completed_at,estimated_hours,is_event_day,sort_order,created_at";

export async function listTasks(db: Db, q: In<typeof events.listTasksQuery>, actorId: string) {
  let query = db.from("event_tasks").select(`${TASK_COLUMNS},project:event_projects(id,project_number,title,status)`, { count: "exact" });
  if (q.q) query = query.ilike("title", `%${like(q.q)}%`);
  if (q.projectId) query = query.eq("project_id", q.projectId);
  if (q.mine === "true") query = query.eq("assignee_id", actorId);
  else if (q.assigneeId) query = query.eq("assignee_id", q.assigneeId);
  if (q.status) query = query.eq("status", q.status);
  if (q.category) query = query.eq("category", q.category);
  if (q.priority) query = query.eq("priority", q.priority);
  if (q.dueBefore) query = query.lte("due_at", `${q.dueBefore}T23:59:59+01:00`);
  if (q.eventDay) query = query.eq("is_event_day", q.eventDay === "true");
  query = applyPage(query, q, ["due_at", "created_at", "priority", "status", "title"], "due_at");
  const { data, error, count } = await query;
  if (error) throw errors.internal(error.message);
  return paginated(data ?? [], count ?? 0, q);
}

/** Tasks for the planning board (no pagination, capped). */
export async function boardTasks(db: Db, f: { projectId?: string; assigneeId?: string; category?: string; dueBefore?: string; q?: string }) {
  let query = db.from("event_tasks").select(`${TASK_COLUMNS},project:event_projects(id,project_number,title,status)`).order("due_at", { ascending: true, nullsFirst: false }).limit(600);
  if (f.projectId) query = query.eq("project_id", f.projectId);
  if (f.assigneeId) query = query.eq("assignee_id", f.assigneeId);
  if (f.category) query = query.eq("category", f.category as never);
  if (f.dueBefore) query = query.lte("due_at", `${f.dueBefore}T23:59:59+01:00`);
  if (f.q) query = query.ilike("title", `%${like(f.q)}%`);
  const { data, error } = await query;
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

export async function projectPlanning(db: Db, projectId: string) {
  const [ms, tasks] = await Promise.all([
    db.from("event_milestones").select("*").eq("project_id", projectId).order("sort_order").order("due_at"),
    db.from("event_tasks").select(`${TASK_COLUMNS},event_task_comments(id,body,created_by,created_at)`).eq("project_id", projectId).order("due_at", { ascending: true, nullsFirst: false }),
  ]);
  return { milestones: ms.data ?? [], tasks: tasks.data ?? [] };
}

export async function createTask(db: Db, input: In<typeof events.createTask>, actorId: string) {
  return throwIfError(await db.from("event_tasks").insert({
    project_id: input.projectId, milestone_id: input.milestoneId ?? null, title: input.title, description: input.description ?? null, status: input.status, priority: input.priority,
    category: input.category, assignee_id: input.assigneeId ?? null, due_at: input.dueAt ?? null, estimated_hours: input.estimatedHours ?? null, is_event_day: input.isEventDay, created_by: actorId,
  }).select("*").single());
}

export async function updateTask(db: Db, id: string, input: In<typeof events.updateTask>, actorId: string) {
  const p: TablesUpdate<"event_tasks"> = { updated_by: actorId };
  if (input.milestoneId !== undefined) p.milestone_id = input.milestoneId;
  if (input.title !== undefined) p.title = input.title;
  if (input.description !== undefined) p.description = input.description;
  if (input.status !== undefined) p.status = input.status;
  if (input.priority !== undefined) p.priority = input.priority;
  if (input.category !== undefined) p.category = input.category;
  if (input.assigneeId !== undefined) p.assignee_id = input.assigneeId;
  if (input.dueAt !== undefined) p.due_at = input.dueAt;
  if (input.estimatedHours !== undefined) p.estimated_hours = input.estimatedHours;
  if (input.isEventDay !== undefined) p.is_event_day = input.isEventDay;
  const { data, error } = await db.from("event_tasks").update(p).eq("id", id).select("*").maybeSingle();
  if (error) throwIfError({ data: null, error });
  // RLS hides rows the caller may not update (non-assignee without events.tasks.write).
  if (!data) throw errors.forbidden("You can only update tasks assigned to you");
  return data;
}

export async function deleteTask(db: Db, id: string) {
  const { data, error } = await db.from("event_tasks").delete().eq("id", id).select("id");
  if (error) throwIfError({ data: null, error });
  if (!data?.length) throw errors.notFound("Task", id);
}

export async function listTaskComments(db: Db, taskId: string) {
  const { data } = await db.from("event_task_comments").select("id,body,created_by,created_at").eq("task_id", taskId).order("created_at");
  return data ?? [];
}

export async function addTaskComment(db: Db, taskId: string, body: string, actorId: string) {
  return throwIfError(await db.from("event_task_comments").insert({ task_id: taskId, body, created_by: actorId }).select("*").single());
}

/* Milestones ------------------------------------------------------------ */

export async function listMilestones(db: Db, projectId: string) {
  const { data } = await db.from("event_milestones").select("*").eq("project_id", projectId).order("sort_order");
  return data ?? [];
}

export async function createMilestone(db: Db, input: In<typeof events.createMilestone>) {
  return throwIfError(await db.from("event_milestones").insert({
    project_id: input.projectId, title: input.title, kind: input.kind, description: input.description ?? null, due_at: input.dueAt ?? null, sort_order: input.sortOrder ?? 100,
  }).select("*").single());
}

export async function updateMilestone(db: Db, id: string, input: In<typeof events.updateMilestone>, actorId: string) {
  const p: TablesUpdate<"event_milestones"> = {};
  if (input.title !== undefined) p.title = input.title;
  if (input.description !== undefined) p.description = input.description;
  if (input.dueAt !== undefined) p.due_at = input.dueAt;
  if (input.sortOrder !== undefined) p.sort_order = input.sortOrder;
  if (input.status !== undefined) {
    p.status = input.status;
    p.completed_at = input.status === "DONE" ? new Date().toISOString() : null;
    p.completed_by = input.status === "DONE" ? actorId : null;
  }
  const { data, error } = await db.from("event_milestones").update(p).eq("id", id).select("*").maybeSingle();
  if (error) throwIfError({ data: null, error });
  if (!data) throw errors.notFound("Milestone", id);
  return data;
}

export async function deleteMilestone(db: Db, id: string) {
  throwIfError(await db.from("event_milestones").delete().eq("id", id));
}

/* ───────────────────────── Execution ───────────────────────── */

export async function listTimeline(db: Db, projectId: string) {
  const { data } = await db.from("event_timeline_entries").select("*").eq("project_id", projectId).order("starts_at").order("sort_order");
  return data ?? [];
}

export async function createTimelineEntry(db: Db, input: In<typeof events.createTimelineEntry>) {
  return throwIfError(await db.from("event_timeline_entries").insert({
    project_id: input.projectId, kind: input.kind, title: input.title, starts_at: input.startsAt, ends_at: input.endsAt ?? null, responsible_id: input.responsibleId ?? null,
    notes: input.notes ?? null, sort_order: input.sortOrder ?? 100,
  }).select("*").single());
}

export async function updateTimelineEntry(db: Db, id: string, input: In<typeof events.updateTimelineEntry>) {
  const p: TablesUpdate<"event_timeline_entries"> = {};
  if (input.kind !== undefined) p.kind = input.kind;
  if (input.title !== undefined) p.title = input.title;
  if (input.startsAt !== undefined) p.starts_at = input.startsAt;
  if (input.endsAt !== undefined) p.ends_at = input.endsAt;
  if (input.responsibleId !== undefined) p.responsible_id = input.responsibleId;
  if (input.status !== undefined) p.status = input.status;
  if (input.notes !== undefined) p.notes = input.notes;
  if (input.sortOrder !== undefined) p.sort_order = input.sortOrder;
  const { data, error } = await db.from("event_timeline_entries").update(p).eq("id", id).select("*").maybeSingle();
  if (error) throwIfError({ data: null, error });
  if (!data) throw errors.notFound("Timeline entry", id);
  return data;
}

export async function deleteTimelineEntry(db: Db, id: string) {
  throwIfError(await db.from("event_timeline_entries").delete().eq("id", id));
}

export async function listChecklists(db: Db, projectId: string) {
  const { data } = await db.from("event_checklists").select("*,event_checklist_items(*)").eq("project_id", projectId).order("sort_order");
  return (data ?? []).map((c) => ({ ...c, event_checklist_items: [...(c.event_checklist_items ?? [])].sort((a, b) => a.sort_order - b.sort_order) }));
}

export async function createChecklist(db: Db, input: In<typeof events.createChecklist>) {
  const c = throwIfError(await db.from("event_checklists").insert({ project_id: input.projectId, kind: input.kind, title: input.title, sort_order: 100 }).select("*").single())!;
  if (input.items.length) throwIfError(await db.from("event_checklist_items").insert(input.items.map((label, i) => ({ checklist_id: c.id, label, sort_order: i + 1 }))));
  return c;
}

export async function updateChecklist(db: Db, id: string, input: In<typeof events.updateChecklist>) {
  const p: TablesUpdate<"event_checklists"> = {};
  if (input.title !== undefined) p.title = input.title;
  if (input.kind !== undefined) p.kind = input.kind;
  if (input.sortOrder !== undefined) p.sort_order = input.sortOrder;
  return throwIfError(await db.from("event_checklists").update(p).eq("id", id).select("*").single());
}

export async function deleteChecklist(db: Db, id: string) {
  throwIfError(await db.from("event_checklists").delete().eq("id", id));
}

export async function createChecklistItem(db: Db, checklistId: string, input: In<typeof events.createChecklistItem>) {
  const { data: last } = await db.from("event_checklist_items").select("sort_order").eq("checklist_id", checklistId).order("sort_order", { ascending: false }).limit(1);
  return throwIfError(await db.from("event_checklist_items").insert({ checklist_id: checklistId, label: input.label, notes: input.notes ?? null, sort_order: (last?.[0]?.sort_order ?? 0) + 1 }).select("*").single());
}

export async function updateChecklistItem(db: Db, checklistId: string, itemId: string, input: In<typeof events.updateChecklistItem>, actorId: string) {
  const p: TablesUpdate<"event_checklist_items"> = {};
  if (input.label !== undefined) p.label = input.label;
  if (input.notes !== undefined) p.notes = input.notes;
  if (input.isDone !== undefined) {
    p.is_done = input.isDone;
    p.done_by = input.isDone ? actorId : null;
    p.done_at = input.isDone ? new Date().toISOString() : null;
  }
  const { data, error } = await db.from("event_checklist_items").update(p).eq("id", itemId).eq("checklist_id", checklistId).select("*").maybeSingle();
  if (error) throwIfError({ data: null, error });
  if (!data) throw errors.notFound("Checklist item", itemId);
  return data;
}

export async function deleteChecklistItem(db: Db, checklistId: string, itemId: string) {
  throwIfError(await db.from("event_checklist_items").delete().eq("id", itemId).eq("checklist_id", checklistId));
}

export async function listIncidents(db: Db, projectId: string) {
  const { data } = await db.from("event_incidents").select("*").eq("project_id", projectId).order("occurred_at", { ascending: false });
  return data ?? [];
}

export async function createIncident(db: Db, input: In<typeof events.createIncident>, actorId: string) {
  return throwIfError(await db.from("event_incidents").insert({
    project_id: input.projectId, severity: input.severity, title: input.title, description: input.description ?? null, occurred_at: input.occurredAt ?? new Date().toISOString(), reported_by: actorId,
  }).select("*").single());
}

export async function updateIncident(db: Db, id: string, input: In<typeof events.updateIncident>) {
  const p: TablesUpdate<"event_incidents"> = {};
  if (input.severity !== undefined) p.severity = input.severity;
  if (input.title !== undefined) p.title = input.title;
  if (input.description !== undefined) p.description = input.description;
  if (input.resolution !== undefined) p.resolution = input.resolution;
  if (input.status !== undefined) {
    p.status = input.status;
    p.resolved_at = input.status === "RESOLVED" ? new Date().toISOString() : null;
  }
  const { data, error } = await db.from("event_incidents").update(p).eq("id", id).select("*").maybeSingle();
  if (error) throwIfError({ data: null, error });
  if (!data) throw errors.notFound("Incident", id);
  return data;
}

export async function listExecutionProjects(db: Db) {
  const { data, error } = await db.from("event_projects").select(PROJECT_LIST).in("status", ["PRE_PRODUCTION", "PRODUCTION", "EVENT_LIVE", "DISMANTLING"]).order("starts_at", { ascending: true, nullsFirst: false }).limit(200);
  if (error) throw errors.internal(error.message);
  return data ?? [];
}

/** Done/total checklist items and open incidents per project (execution overview). */
export async function executionProgress(db: Db, projectIds: string[]) {
  if (!projectIds.length) return {} as Record<string, { done: number; total: number; openIncidents: number }>;
  const [cl, inc] = await Promise.all([
    db.from("event_checklists").select("project_id,event_checklist_items(is_done)").in("project_id", projectIds),
    db.from("event_incidents").select("project_id,status").in("project_id", projectIds).neq("status", "RESOLVED"),
  ]);
  const out: Record<string, { done: number; total: number; openIncidents: number }> = {};
  for (const id of projectIds) out[id] = { done: 0, total: 0, openIncidents: 0 };
  for (const c of cl.data ?? []) for (const i of c.event_checklist_items ?? []) { out[c.project_id]!.total++; if (i.is_done) out[c.project_id]!.done++; }
  for (const i of inc.data ?? []) out[i.project_id]!.openIncidents++;
  return out;
}

/** Everything the event-day screen shows, in one round of parallel queries. */
export async function executionBoard(db: Db, projectId: string) {
  const project = await getProject(db, projectId);
  const [timeline, checklists, incidents, reqs, deliveries, staff, tasks] = await Promise.all([
    listTimeline(db, projectId), listChecklists(db, projectId), listIncidents(db, projectId), projectRequirements(db, projectId),
    db.from("deliveries").select("id,delivery_number,kind,status,scheduled_window,contact_name,contact_phone,departed_at,arrived_at,completed_at,notes,vehicle:vehicles(id,name,plate_number)").eq("event_project_id", projectId).order("created_at"),
    db.from("staff_directory").select("id,staff_type,display_name,phone,title"),
    db.from("event_tasks").select(TASK_COLUMNS).eq("project_id", projectId).eq("is_event_day", true).order("due_at"),
  ]);
  return { project, timeline, checklists, incidents, requirements: reqs, deliveries: deliveries.data ?? [], staff: staff.data ?? [], eventDayTasks: tasks.data ?? [] };
}

export const appUrl = () => { try { return publicEnv().NEXT_PUBLIC_APP_URL; } catch { return ""; } };
export { orNull };
