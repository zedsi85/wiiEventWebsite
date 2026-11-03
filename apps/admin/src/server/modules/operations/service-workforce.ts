import "server-only";
import type { TablesInsert, TablesUpdate } from "@wiievent/database";
import { errors } from "@wiievent/shared/errors";
import { paginated } from "@wiievent/shared/pagination";
import type { workforce } from "@wiievent/validation";
import type { z } from "zod";
import { applyPage } from "@/server/http/pagination";
import { STAFF_OVERLAP, must, num, opsError, searchTerm, staffLookup, type Db } from "./common";
import { dayBounds, parseRange, staffTypeFromSlug, toRange, type StaffSlug } from "./helpers";

type In<T extends z.ZodType> = z.output<T>;

/* ───────────────────────── Employees ───────────────────────── */

const EMPLOYEE_COLUMNS = "id,employee_number,profile_id,first_name,last_name,email,phone,job_title,department,employment_type,hire_date,end_date,hourly_cost,daily_cost,emergency_contact,is_active,notes,created_at,updated_at";

export async function listEmployees(db: Db, q: In<typeof workforce.listEmployeesQuery>) {
  let query = db.from("employees").select(`${EMPLOYEE_COLUMNS},profile:profiles!employees_profile_id_fkey(id,full_name,email)`, { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%,employee_number.ilike.%${s}%,job_title.ilike.%${s}%`);
  if (q.department) query = query.eq("department", q.department);
  if (q.employmentType) query = query.eq("employment_type", q.employmentType);
  if (q.active) query = query.eq("is_active", q.active === "true");
  query = applyPage(query, q, ["last_name", "first_name", "employee_number", "department", "job_title", "hire_date", "created_at"], "last_name");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getEmployee(db: Db, id: string) {
  const { data, error } = await db.from("employees").select(`${EMPLOYEE_COLUMNS},profile:profiles!employees_profile_id_fkey(id,full_name,email)`).eq("id", id).maybeSingle();
  if (error) throw opsError(error);
  if (!data) throw errors.notFound("Employee", id);
  return data;
}

function employeePatch(input: Partial<In<typeof workforce.createEmployee>>): TablesUpdate<"employees"> {
  const p: TablesUpdate<"employees"> = {};
  if (input.firstName !== undefined) p.first_name = input.firstName;
  if (input.lastName !== undefined) p.last_name = input.lastName;
  if (input.email !== undefined) p.email = input.email ?? null;
  if (input.phone !== undefined) p.phone = input.phone ?? null;
  if (input.jobTitle !== undefined) p.job_title = input.jobTitle ?? null;
  if (input.department !== undefined) p.department = input.department ?? null;
  if (input.employmentType !== undefined) p.employment_type = input.employmentType;
  if (input.hireDate !== undefined) p.hire_date = input.hireDate ?? null;
  if (input.endDate !== undefined) p.end_date = input.endDate ?? null;
  if (input.hourlyCost !== undefined) p.hourly_cost = num(input.hourlyCost);
  if (input.dailyCost !== undefined) p.daily_cost = num(input.dailyCost);
  if (input.emergencyContact !== undefined) p.emergency_contact = input.emergencyContact ?? null;
  if (input.profileId !== undefined) p.profile_id = input.profileId ?? null;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  return p;
}

export async function createEmployee(db: Db, input: In<typeof workforce.createEmployee>, actorId: string) {
  const row = { ...employeePatch(input), employee_number: "", first_name: input.firstName, last_name: input.lastName, created_by: actorId } as TablesInsert<"employees">;
  const data = must(await db.from("employees").insert(row).select("id").single());
  return getEmployee(db, data.id);
}

export async function updateEmployee(db: Db, id: string, input: In<typeof workforce.updateEmployee>, actorId: string) {
  const patch = { ...employeePatch(input), updated_by: actorId };
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  const data = must(await db.from("employees").update(patch).eq("id", id).select("id").maybeSingle());
  if (!data) throw errors.notFound("Employee", id);
  return getEmployee(db, id);
}

/* ───────────────────────── Freelancers ───────────────────────── */

const FREELANCER_COLUMNS = "id,freelancer_number,profile_id,first_name,last_name,email,phone,specialty,company_name,tax_id,daily_rate,hourly_rate,currency,rating,city,is_active,notes,created_at,updated_at";

export async function listFreelancers(db: Db, q: In<typeof workforce.listFreelancersQuery>) {
  let query = db.from("freelancers").select(`${FREELANCER_COLUMNS},profile:profiles!freelancers_profile_id_fkey(id,full_name,email)`, { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%,freelancer_number.ilike.%${s}%,specialty.ilike.%${s}%,company_name.ilike.%${s}%`);
  if (q.specialty) query = query.ilike("specialty", `%${searchTerm(q.specialty) ?? ""}%`);
  if (q.city) query = query.ilike("city", `%${searchTerm(q.city) ?? ""}%`);
  if (q.active) query = query.eq("is_active", q.active === "true");
  query = applyPage(query, q, ["last_name", "first_name", "freelancer_number", "specialty", "city", "daily_rate", "rating", "created_at"], "last_name");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  return paginated(data ?? [], count ?? 0, q);
}

export async function getFreelancer(db: Db, id: string) {
  const { data, error } = await db.from("freelancers").select(`${FREELANCER_COLUMNS},profile:profiles!freelancers_profile_id_fkey(id,full_name,email)`).eq("id", id).maybeSingle();
  if (error) throw opsError(error);
  if (!data) throw errors.notFound("Freelancer", id);
  return data;
}

function freelancerPatch(input: Partial<In<typeof workforce.createFreelancer>>): TablesUpdate<"freelancers"> {
  const p: TablesUpdate<"freelancers"> = {};
  if (input.firstName !== undefined) p.first_name = input.firstName;
  if (input.lastName !== undefined) p.last_name = input.lastName;
  if (input.email !== undefined) p.email = input.email ?? null;
  if (input.phone !== undefined) p.phone = input.phone ?? null;
  if (input.specialty !== undefined) p.specialty = input.specialty ?? null;
  if (input.companyName !== undefined) p.company_name = input.companyName ?? null;
  if (input.taxId !== undefined) p.tax_id = input.taxId ?? null;
  if (input.dailyRate !== undefined) p.daily_rate = num(input.dailyRate);
  if (input.hourlyRate !== undefined) p.hourly_rate = num(input.hourlyRate);
  if (input.city !== undefined) p.city = input.city ?? null;
  if (input.rating !== undefined) p.rating = input.rating ?? null;
  if (input.profileId !== undefined) p.profile_id = input.profileId ?? null;
  if (input.notes !== undefined) p.notes = input.notes ?? null;
  return p;
}

export async function createFreelancer(db: Db, input: In<typeof workforce.createFreelancer>, actorId: string) {
  const row = { ...freelancerPatch(input), freelancer_number: "", first_name: input.firstName, last_name: input.lastName, created_by: actorId } as TablesInsert<"freelancers">;
  const data = must(await db.from("freelancers").insert(row).select("id").single());
  return getFreelancer(db, data.id);
}

export async function updateFreelancer(db: Db, id: string, input: In<typeof workforce.updateFreelancer>, actorId: string) {
  const patch = { ...freelancerPatch(input), updated_by: actorId };
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  const data = must(await db.from("freelancers").update(patch).eq("id", id).select("id").maybeSingle());
  if (!data) throw errors.notFound("Freelancer", id);
  return getFreelancer(db, id);
}

/* ───────────────────────── Skills ───────────────────────── */

export async function listSkills(db: Db) {
  const [skills, counts] = await Promise.all([
    db.from("skills").select("code,name,category,created_at").order("category").order("name"),
    db.from("staff_skills").select("skill_code"),
  ]);
  if (skills.error) throw opsError(skills.error);
  const tally = new Map<string, number>();
  for (const r of counts.data ?? []) tally.set(r.skill_code, (tally.get(r.skill_code) ?? 0) + 1);
  return (skills.data ?? []).map((s) => ({ ...s, staff_count: tally.get(s.code) ?? 0 }));
}

export async function createSkill(db: Db, input: In<typeof workforce.createSkill>) {
  return must(await db.from("skills").insert({ code: input.code, name: input.name, category: input.category ?? null }).select("*").single());
}

export async function updateSkill(db: Db, code: string, input: In<typeof workforce.updateSkill>) {
  const patch: TablesUpdate<"skills"> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.category !== undefined) patch.category = input.category ?? null;
  const data = must(await db.from("skills").update(patch).eq("code", code).select("*").maybeSingle());
  if (!data) throw errors.notFound("Skill", code);
  return data;
}

export async function deleteSkill(db: Db, code: string) {
  must(await db.from("skills").delete().eq("code", code));
}

/* ───────────────────────── Staff profile (skills / rates / availability) ───────────────────────── */

async function assertStaff(db: Db, slug: StaffSlug, id: string) {
  const type = staffTypeFromSlug(slug);
  const table = type === "EMPLOYEE" ? "employees" : "freelancers";
  const { data, error } = await db.from(table).select("id").eq("id", id).maybeSingle();
  if (error) throw opsError(error);
  if (!data) throw errors.notFound(type === "EMPLOYEE" ? "Employee" : "Freelancer", id);
  return type;
}

export async function getStaffProfile(db: Db, slug: StaffSlug, id: string) {
  const type = staffTypeFromSlug(slug);
  const person = type === "EMPLOYEE" ? await getEmployee(db, id) : await getFreelancer(db, id);
  const [skills, rates, availability, assignments, timesheets, driver] = await Promise.all([
    db.from("staff_skills").select("skill_code,level,certified,notes,skill:skills(code,name,category)").eq("staff_id", id).order("level", { ascending: false }),
    db.from("staff_rates").select("*").eq("staff_id", id).order("valid_from", { ascending: false }),
    db.from("staff_availability").select("*").eq("staff_id", id).order("period", { ascending: false }).limit(100),
    db.from("staff_assignments").select(`${ASSIGNMENT_COLUMNS},project:event_projects(id,project_number,title),order:rental_orders(id,order_number)`).eq("staff_id", id).order("period", { ascending: false }).limit(100),
    db.from("staff_timesheets").select(`${TIMESHEET_COLUMNS},assignment:staff_assignments(id,role_title),project:event_projects(id,project_number,title),order:rental_orders(id,order_number)`).eq("staff_id", id).order("work_date", { ascending: false }).limit(100),
    db.from("drivers").select("id,license_number,license_categories,license_until,is_active").eq("staff_id", id).maybeSingle(),
  ]);
  for (const r of [skills, rates, availability, assignments, timesheets]) if (r.error) throw opsError(r.error);
  return {
    type,
    person,
    skills: skills.data ?? [],
    rates: rates.data ?? [],
    availability: (availability.data ?? []).map((a) => ({ ...a, range: parseRange(a.period) })),
    assignments: (assignments.data ?? []).map((a) => ({ ...a, range: parseRange(a.period) })),
    timesheets: timesheets.data ?? [],
    driver: driver.data ?? null,
  };
}

export async function setStaffSkill(db: Db, slug: StaffSlug, id: string, input: In<typeof workforce.setStaffSkill>) {
  const type = await assertStaff(db, slug, id);
  return must(await db.from("staff_skills").upsert({ staff_type: type, staff_id: id, skill_code: input.skillCode, level: input.level, certified: input.certified, notes: input.notes ?? null }, { onConflict: "staff_id,skill_code" }).select("*").single());
}

export async function removeStaffSkill(db: Db, id: string, code: string) {
  must(await db.from("staff_skills").delete().eq("staff_id", id).eq("skill_code", code));
}

export async function listStaffRates(db: Db, id: string) {
  return must(await db.from("staff_rates").select("*").eq("staff_id", id).order("valid_from", { ascending: false }));
}

export async function createStaffRate(db: Db, slug: StaffSlug, id: string, input: In<typeof workforce.createStaffRate>) {
  const type = await assertStaff(db, slug, id);
  return must(await db.from("staff_rates").insert({
    staff_type: type, staff_id: id, rate_kind: input.rateKind, amount: Number(input.amount), role_title: input.roleTitle ?? null,
    ...(input.validFrom ? { valid_from: input.validFrom } : {}), valid_to: input.validTo ?? null, is_active: input.isActive,
  }).select("*").single());
}

export async function updateStaffRate(db: Db, id: string, rateId: string, input: In<typeof workforce.updateStaffRate>) {
  const patch: TablesUpdate<"staff_rates"> = {};
  if (input.rateKind !== undefined) patch.rate_kind = input.rateKind;
  if (input.amount !== undefined) patch.amount = Number(input.amount);
  if (input.roleTitle !== undefined) patch.role_title = input.roleTitle ?? null;
  if (input.validFrom !== undefined) patch.valid_from = input.validFrom;
  if (input.validTo !== undefined) patch.valid_to = input.validTo ?? null;
  if (input.isActive !== undefined) patch.is_active = input.isActive;
  const data = must(await db.from("staff_rates").update(patch).eq("id", rateId).eq("staff_id", id).select("*").maybeSingle());
  if (!data) throw errors.notFound("Rate", rateId);
  return data;
}

export async function deleteStaffRate(db: Db, id: string, rateId: string) {
  must(await db.from("staff_rates").delete().eq("id", rateId).eq("staff_id", id));
}

export async function listAvailability(db: Db, id: string) {
  const rows = must(await db.from("staff_availability").select("*").eq("staff_id", id).order("period", { ascending: false }));
  return rows.map((a) => ({ ...a, range: parseRange(a.period) }));
}

export async function createAvailability(db: Db, slug: StaffSlug, id: string, input: In<typeof workforce.createAvailability>, actorId: string) {
  const type = await assertStaff(db, slug, id);
  return must(await db.from("staff_availability").insert({ staff_type: type, staff_id: id, kind: input.kind, period: toRange(input.startsAt, input.endsAt), notes: input.notes ?? null, created_by: actorId }).select("*").single());
}

export async function updateAvailability(db: Db, id: string, childId: string, input: In<typeof workforce.updateAvailability>) {
  const patch: TablesUpdate<"staff_availability"> = {};
  if (input.kind !== undefined) patch.kind = input.kind;
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.startsAt || input.endsAt) {
    const current = must(await db.from("staff_availability").select("period").eq("id", childId).eq("staff_id", id).maybeSingle());
    if (!current) throw errors.notFound("Availability period", childId);
    const r = parseRange(current.period);
    const start = input.startsAt ?? r?.start; const end = input.endsAt ?? r?.end;
    if (!start || !end || new Date(end) <= new Date(start)) throw errors.validation("End must be after start");
    patch.period = toRange(start, end);
  }
  const data = must(await db.from("staff_availability").update(patch).eq("id", childId).eq("staff_id", id).select("*").maybeSingle());
  if (!data) throw errors.notFound("Availability period", childId);
  return data;
}

export async function deleteAvailability(db: Db, id: string, childId: string) {
  must(await db.from("staff_availability").delete().eq("id", childId).eq("staff_id", id));
}

/* ───────────────────────── Assignments ───────────────────────── */

const ASSIGNMENT_COLUMNS = "id,staff_type,staff_id,event_project_id,rental_order_id,staff_requirement_id,role_title,period,status,rate_kind,rate_amount,planned_cost,actual_cost,notes,confirmed_at,created_at,updated_at";

export async function listAssignments(db: Db, q: In<typeof workforce.listAssignmentsQuery>) {
  let query = db.from("staff_assignments").select(`${ASSIGNMENT_COLUMNS},project:event_projects(id,project_number,title),order:rental_orders(id,order_number)`, { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.ilike("role_title", `%${s}%`);
  if (q.staffId) query = query.eq("staff_id", q.staffId);
  if (q.staffType) query = query.eq("staff_type", q.staffType);
  if (q.status) query = query.eq("status", q.status);
  if (q.projectId) query = query.eq("event_project_id", q.projectId);
  if (q.orderId) query = query.eq("rental_order_id", q.orderId);
  if (q.from || q.to) {
    const b = dayBounds(q.from ?? "2000-01-01", q.to ?? "2100-01-01");
    query = query.overlaps("period", toRange(b.start, b.end));
  }
  query = applyPage(query, q, ["period", "created_at", "status", "role_title", "planned_cost", "actual_cost"], "period");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  const staff = await staffLookup(db, (data ?? []).map((a) => a.staff_id));
  return paginated((data ?? []).map((a) => ({ ...a, range: parseRange(a.period), staff: staff.get(a.staff_id) ?? null })), count ?? 0, q);
}

export async function getAssignment(db: Db, id: string) {
  const data = must(await db.from("staff_assignments").select(`${ASSIGNMENT_COLUMNS},project:event_projects(id,project_number,title),order:rental_orders(id,order_number)`).eq("id", id).maybeSingle());
  if (!data) throw errors.notFound("Assignment", id);
  const staff = await staffLookup(db, [data.staff_id]);
  return { ...data, range: parseRange(data.period), staff: staff.get(data.staff_id) ?? null };
}

export async function assignStaff(db: Db, input: In<typeof workforce.assignStaff>) {
  const row = must(await db.rpc("assign_staff", {
    p_staff_type: input.staffType, p_staff_id: input.staffId, p_period: toRange(input.startsAt, input.endsAt), p_role_title: input.roleTitle,
    p_event_project_id: input.eventProjectId ?? undefined, p_rental_order_id: input.rentalOrderId ?? undefined, p_staff_requirement_id: input.staffRequirementId ?? undefined,
    p_rate_kind: input.rateKind, p_rate_amount: input.rateAmount != null ? Number(input.rateAmount) : undefined, p_status: input.status, p_notes: input.notes ?? undefined,
  }), STAFF_OVERLAP) as unknown as { id: string };
  return getAssignment(db, row.id);
}

export async function updateAssignment(db: Db, id: string, input: In<typeof workforce.updateAssignment>, actorId: string) {
  const patch: TablesUpdate<"staff_assignments"> = { updated_by: actorId };
  if (input.status !== undefined) patch.status = input.status;
  if (input.roleTitle !== undefined) patch.role_title = input.roleTitle;
  if (input.rateKind !== undefined) patch.rate_kind = input.rateKind;
  if (input.rateAmount !== undefined) patch.rate_amount = num(input.rateAmount);
  if (input.notes !== undefined) patch.notes = input.notes ?? null;
  if (input.startsAt || input.endsAt) {
    const cur = await getAssignment(db, id);
    const start = input.startsAt ?? cur.range?.start; const end = input.endsAt ?? cur.range?.end;
    if (!start || !end || new Date(end) <= new Date(start)) throw errors.validation("End must be after start");
    patch.period = toRange(start, end);
  }
  const data = must(await db.from("staff_assignments").update(patch).eq("id", id).select("id").maybeSingle(), STAFF_OVERLAP);
  if (!data) throw errors.notFound("Assignment", id);
  return getAssignment(db, id);
}

/* ───────────────────────── Timesheets ───────────────────────── */

const TIMESHEET_COLUMNS = "id,staff_type,staff_id,assignment_id,event_project_id,rental_order_id,work_date,hours,rate_amount,cost,status,description,submitted_at,approved_at,approved_by,rejection_reason,created_at,updated_at";

export async function listTimesheets(db: Db, q: In<typeof workforce.listTimesheetsQuery>) {
  let query = db.from("staff_timesheets").select(`${TIMESHEET_COLUMNS},assignment:staff_assignments(id,role_title),project:event_projects(id,project_number,title),order:rental_orders(id,order_number)`, { count: "exact" });
  const s = searchTerm(q.q);
  if (s) query = query.ilike("description", `%${s}%`);
  if (q.staffId) query = query.eq("staff_id", q.staffId);
  if (q.status) query = query.eq("status", q.status);
  if (q.projectId) query = query.eq("event_project_id", q.projectId);
  if (q.assignmentId) query = query.eq("assignment_id", q.assignmentId);
  if (q.from) query = query.gte("work_date", q.from);
  if (q.to) query = query.lte("work_date", q.to);
  query = applyPage(query, q, ["work_date", "created_at", "status", "hours", "cost"], "work_date");
  const { data, error, count } = await query;
  if (error) throw opsError(error);
  const staff = await staffLookup(db, (data ?? []).map((t) => t.staff_id));
  return paginated((data ?? []).map((t) => ({ ...t, staff: staff.get(t.staff_id) ?? null })), count ?? 0, q);
}

async function getTimesheet(db: Db, id: string) {
  const data = must(await db.from("staff_timesheets").select(TIMESHEET_COLUMNS).eq("id", id).maybeSingle());
  if (!data) throw errors.notFound("Timesheet", id);
  return data;
}

export async function createTimesheet(db: Db, input: In<typeof workforce.createTimesheet>, actorId: string) {
  let projectId = input.eventProjectId ?? null;
  let orderId = input.rentalOrderId ?? null;
  if (input.assignmentId) {
    const a = must(await db.from("staff_assignments").select("staff_id,event_project_id,rental_order_id").eq("id", input.assignmentId).maybeSingle());
    if (!a) throw errors.notFound("Assignment", input.assignmentId);
    if (a.staff_id !== input.staffId) throw errors.validation("The assignment belongs to another staff member");
    projectId = projectId ?? a.event_project_id;
    orderId = orderId ?? a.rental_order_id;
  }
  const row: TablesInsert<"staff_timesheets"> = {
    staff_type: input.staffType, staff_id: input.staffId, assignment_id: input.assignmentId ?? null, event_project_id: projectId, rental_order_id: orderId,
    work_date: input.workDate, hours: input.hours, rate_amount: input.rateAmount != null ? Number(input.rateAmount) : 0, description: input.description ?? null,
    status: input.submit ? "SUBMITTED" : "DRAFT", submitted_at: input.submit ? new Date().toISOString() : null, created_by: actorId,
  };
  const data = must(await db.from("staff_timesheets").insert(row).select("id").single());
  return getTimesheet(db, data.id);
}

export async function updateTimesheet(db: Db, id: string, input: In<typeof workforce.updateTimesheet>, actorId: string) {
  const current = await getTimesheet(db, id);
  if (current.status === "APPROVED") throw errors.documentImmutable("Approved timesheets cannot be edited");
  const patch: TablesUpdate<"staff_timesheets"> = { updated_by: actorId };
  if (input.workDate !== undefined) patch.work_date = input.workDate;
  if (input.hours !== undefined) patch.hours = input.hours;
  if (input.rateAmount !== undefined) patch.rate_amount = input.rateAmount != null ? Number(input.rateAmount) : 0;
  if (input.description !== undefined) patch.description = input.description ?? null;
  if (input.status !== undefined) {
    if (input.status === "REJECTED" && current.status !== "SUBMITTED") throw errors.invalidTransition(current.status, "REJECTED", "timesheet");
    patch.status = input.status;
    patch.rejection_reason = input.status === "REJECTED" ? input.rejectionReason ?? null : null;
  }
  const data = must(await db.from("staff_timesheets").update(patch).eq("id", id).select("id").maybeSingle());
  if (!data) throw errors.forbidden("You cannot change this timesheet");
  return getTimesheet(db, id);
}

export async function approveTimesheets(db: Db, ids: string[]) {
  const approved = must(await db.rpc("approve_timesheets", { p_ids: ids }));
  return { approved: Number(approved ?? 0), requested: ids.length };
}

/* ───────────────────────── Directory & schedule ───────────────────────── */

export async function staffDirectory(db: Db, q: In<typeof workforce.directoryQuery>) {
  let query = db.from("staff_directory").select("id,staff_type,number,display_name,first_name,last_name,email,phone,title,is_active,profile_id,daily_rate,hourly_rate");
  const s = searchTerm(q.q);
  if (s) query = query.or(`display_name.ilike.%${s}%,number.ilike.%${s}%,title.ilike.%${s}%,email.ilike.%${s}%`);
  if (q.type) query = query.eq("staff_type", q.type);
  if (q.active === "true") query = query.eq("is_active", true);
  const data = must(await query.order("last_name").order("first_name").limit(q.limit));
  return data;
}

export async function schedule(db: Db, q: In<typeof workforce.scheduleQuery>) {
  const b = dayBounds(q.from, q.to);
  const window = toRange(b.start, b.end);
  let aq = db.from("staff_assignments").select(`${ASSIGNMENT_COLUMNS},project:event_projects(id,project_number,title),order:rental_orders(id,order_number)`).overlaps("period", window).neq("status", "CANCELLED");
  let vq = db.from("staff_availability").select("id,staff_type,staff_id,kind,period,notes").overlaps("period", window).neq("kind", "AVAILABLE");
  if (q.staffId) { aq = aq.eq("staff_id", q.staffId); vq = vq.eq("staff_id", q.staffId); }
  const [assignments, availability, people] = await Promise.all([
    aq.order("period").limit(1000),
    vq.limit(1000),
    db.from("staff_directory").select("id,staff_type,number,display_name,title,is_active").order("last_name").limit(500),
  ]);
  if (assignments.error) throw opsError(assignments.error);
  if (availability.error) throw opsError(availability.error);
  if (people.error) throw opsError(people.error);
  const busy = new Set([...(assignments.data ?? []).map((a) => a.staff_id), ...(availability.data ?? []).map((a) => a.staff_id)]);
  return {
    from: q.from,
    to: q.to,
    people: (people.data ?? []).filter((p) => p.id && (p.is_active || busy.has(p.id)) && (!q.staffId || p.id === q.staffId)),
    assignments: (assignments.data ?? []).map((a) => ({ ...a, range: parseRange(a.period) })),
    unavailability: (availability.data ?? []).map((a) => ({ ...a, range: parseRange(a.period) })),
  };
}

/** Recent projects/orders to attach assignments, POs and deliveries to (pickers). */
export async function referenceTargets(db: Db) {
  const [projects, orders] = await Promise.all([
    db.from("event_projects").select("id,project_number,title,status,starts_at,venue_address,venue_name").not("status", "in", "(COMPLETED,CANCELLED,LOST)").order("starts_at", { ascending: false, nullsFirst: false }).limit(200),
    db.from("rental_orders").select("id,order_number,status,starts_at,ends_at,delivery_address,customer:customers(display_name)").not("status", "in", "(COMPLETED,CANCELLED)").order("starts_at", { ascending: false }).limit(200),
  ]);
  return {
    projects: (projects.data ?? []).map((p) => ({ id: p.id, label: `${p.project_number} · ${p.title}`, status: p.status, startsAt: p.starts_at, address: p.venue_address })),
    orders: (orders.data ?? []).map((o) => ({ id: o.id, label: `${o.order_number}${(o.customer as { display_name?: string } | null)?.display_name ? " · " + (o.customer as { display_name: string }).display_name : ""}`, status: o.status, startsAt: o.starts_at, address: o.delivery_address })),
  };
}

