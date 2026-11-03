"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button, Checkbox, Field, Input, Select, Textarea } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { FormDialog, opt, optNull } from "@/components/operations/ui";

const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "INTERN", "SEASONAL"] as const;

/** Login profile picker (needs identity.users.read; degrades to a disabled select otherwise). */
function ProfileSelect({ defaultValue }: { defaultValue?: string | null }) {
  const [users, setUsers] = useState<{ id: string; fullName: string; email: string }[] | null>(null);
  const [denied, setDenied] = useState(false);
  useEffect(() => {
    let alive = true;
    api.get<{ data: { id: string; fullName: string; email: string }[] }>("/api/v1/users?pageSize=200&active=true&sort=full_name&order=asc")
      .then((r) => { if (alive) setUsers(r.data); })
      .catch(() => { if (alive) { setDenied(true); setUsers([]); } });
    return () => { alive = false; };
  }, []);
  return (
    <Field label="Login profile" htmlFor="st-profile" hint={denied ? "You cannot list users; ask an administrator to link the login." : "Lets the person see their own assignments and submit timesheets."}>
      <Select id="st-profile" name="profileId" defaultValue={defaultValue ?? ""} disabled={denied} key={users ? "loaded" : "loading"}>
        <option value="">{users ? "No login" : "Loading…"}</option>
        {defaultValue && users && !users.some((u) => u.id === defaultValue) ? <option value={defaultValue}>Current profile</option> : null}
        {(users ?? []).map((u) => <option key={u.id} value={u.id}>{u.fullName} — {u.email}</option>)}
      </Select>
    </Field>
  );
}

type Row = Record<string, unknown>;
const s = (r: Row | undefined, k: string) => (r && r[k] != null ? String(r[k]) : "");

/* ───────── Employees ───────── */

function EmployeeFields({ e }: { e?: Row }) {
  const ec = (e?.emergency_contact ?? {}) as { name?: string; phone?: string; relation?: string };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="First name" required htmlFor="em-fn"><Input id="em-fn" name="firstName" required defaultValue={s(e, "first_name")} /></Field>
      <Field label="Last name" required htmlFor="em-ln"><Input id="em-ln" name="lastName" required defaultValue={s(e, "last_name")} /></Field>
      <Field label="Email" htmlFor="em-em"><Input id="em-em" name="email" type="email" defaultValue={s(e, "email")} /></Field>
      <Field label="Phone" htmlFor="em-ph"><Input id="em-ph" name="phone" defaultValue={s(e, "phone")} /></Field>
      <Field label="Job title" htmlFor="em-jt"><Input id="em-jt" name="jobTitle" defaultValue={s(e, "job_title")} /></Field>
      <Field label="Department" htmlFor="em-dep"><Input id="em-dep" name="department" defaultValue={s(e, "department")} placeholder="TECHNICAL, PRODUCTION, LOGISTICS…" /></Field>
      <Field label="Employment type" htmlFor="em-type">
        <Select id="em-type" name="employmentType" defaultValue={s(e, "employment_type") || "FULL_TIME"}>{EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select>
      </Field>
      <Field label="Hire date" htmlFor="em-hire"><Input id="em-hire" name="hireDate" type="date" defaultValue={s(e, "hire_date")} /></Field>
      <Field label="Hourly cost (TND)" htmlFor="em-hc"><Input id="em-hc" name="hourlyCost" inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" defaultValue={s(e, "hourly_cost")} /></Field>
      <Field label="Daily cost (TND)" htmlFor="em-dc"><Input id="em-dc" name="dailyCost" inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" defaultValue={s(e, "daily_cost")} /></Field>
      <div className="sm:col-span-2 rounded-[14px] border border-line p-3 grid gap-3 sm:grid-cols-3">
        <p className="eyebrow sm:col-span-3">Emergency contact</p>
        <Field label="Name" htmlFor="em-ecn"><Input id="em-ecn" name="ecName" defaultValue={ec.name ?? ""} /></Field>
        <Field label="Phone" htmlFor="em-ecp"><Input id="em-ecp" name="ecPhone" defaultValue={ec.phone ?? ""} /></Field>
        <Field label="Relation" htmlFor="em-ecr"><Input id="em-ecr" name="ecRelation" defaultValue={ec.relation ?? ""} /></Field>
      </div>
      <div className="sm:col-span-2"><ProfileSelect defaultValue={(e?.profile_id as string | null) ?? null} /></div>
      <Field label="Notes" htmlFor="em-notes" className="sm:col-span-2"><Textarea id="em-notes" name="notes" rows={2} defaultValue={s(e, "notes")} /></Field>
    </div>
  );
}

function employeeBody(fd: FormData) {
  const ec = { name: opt(fd, "ecName"), phone: opt(fd, "ecPhone"), relation: opt(fd, "ecRelation") };
  return {
    firstName: opt(fd, "firstName"), lastName: opt(fd, "lastName"), email: optNull(fd, "email"), phone: optNull(fd, "phone"), jobTitle: optNull(fd, "jobTitle"),
    department: opt(fd, "department")?.toUpperCase() ?? null, employmentType: opt(fd, "employmentType"), hireDate: optNull(fd, "hireDate"),
    hourlyCost: optNull(fd, "hourlyCost"), dailyCost: optNull(fd, "dailyCost"), emergencyContact: ec.name || ec.phone ? ec : null, profileId: optNull(fd, "profileId"), notes: optNull(fd, "notes"),
  };
}

export function EmployeeDialog({ employee }: { employee?: Row }) {
  const [active, setActive] = useState(employee ? Boolean(employee.is_active) : true);
  return (
    <FormDialog
      trigger={employee ? <Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit</Button> : <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New employee</Button>}
      title={employee ? "Edit employee" : "New employee"}
      size="xl"
      submitLabel={employee ? "Save" : "Create employee"}
      success={employee ? "Employee updated" : "Employee created"}
      onSubmit={async (fd) => {
        if (employee) await api.patch(`/api/v1/workforce/employees/${employee.id}`, { ...employeeBody(fd), isActive: active });
        else await api.post("/api/v1/workforce/employees", employeeBody(fd));
      }}
    >
      <EmployeeFields e={employee} />
      {employee ? <Checkbox checked={active} onChange={(ev) => setActive(ev.target.checked)} label="Active (can be assigned)" /> : null}
    </FormDialog>
  );
}

/* ───────── Freelancers ───────── */

function freelancerBody(fd: FormData) {
  const rating = opt(fd, "rating");
  return {
    firstName: opt(fd, "firstName"), lastName: opt(fd, "lastName"), email: optNull(fd, "email"), phone: optNull(fd, "phone"), specialty: optNull(fd, "specialty"),
    companyName: optNull(fd, "companyName"), taxId: optNull(fd, "taxId"), dailyRate: optNull(fd, "dailyRate"), hourlyRate: optNull(fd, "hourlyRate"),
    city: optNull(fd, "city"), rating: rating ? Number(rating) : null, profileId: optNull(fd, "profileId"), notes: optNull(fd, "notes"),
  };
}

export function FreelancerDialog({ freelancer }: { freelancer?: Row }) {
  const [active, setActive] = useState(freelancer ? Boolean(freelancer.is_active) : true);
  const f = freelancer;
  return (
    <FormDialog
      trigger={f ? <Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit</Button> : <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New freelancer</Button>}
      title={f ? "Edit freelancer" : "New freelancer"}
      size="xl"
      submitLabel={f ? "Save" : "Create freelancer"}
      success={f ? "Freelancer updated" : "Freelancer created"}
      onSubmit={async (fd) => {
        if (f) await api.patch(`/api/v1/workforce/freelancers/${f.id}`, { ...freelancerBody(fd), isActive: active });
        else await api.post("/api/v1/workforce/freelancers", freelancerBody(fd));
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name" required htmlFor="fr-fn"><Input id="fr-fn" name="firstName" required defaultValue={s(f, "first_name")} /></Field>
        <Field label="Last name" required htmlFor="fr-ln"><Input id="fr-ln" name="lastName" required defaultValue={s(f, "last_name")} /></Field>
        <Field label="Email" htmlFor="fr-em"><Input id="fr-em" name="email" type="email" defaultValue={s(f, "email")} /></Field>
        <Field label="Phone" htmlFor="fr-ph"><Input id="fr-ph" name="phone" defaultValue={s(f, "phone")} /></Field>
        <Field label="Specialty" htmlFor="fr-sp"><Input id="fr-sp" name="specialty" defaultValue={s(f, "specialty")} placeholder="Lighting designer, LED technician…" /></Field>
        <Field label="City" htmlFor="fr-city"><Input id="fr-city" name="city" defaultValue={s(f, "city")} /></Field>
        <Field label="Company" htmlFor="fr-co"><Input id="fr-co" name="companyName" defaultValue={s(f, "company_name")} /></Field>
        <Field label="Tax ID (matricule fiscal)" htmlFor="fr-tax"><Input id="fr-tax" name="taxId" defaultValue={s(f, "tax_id")} /></Field>
        <Field label="Daily rate (TND)" htmlFor="fr-dr"><Input id="fr-dr" name="dailyRate" inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" defaultValue={s(f, "daily_rate")} /></Field>
        <Field label="Hourly rate (TND)" htmlFor="fr-hr"><Input id="fr-hr" name="hourlyRate" inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" defaultValue={s(f, "hourly_rate")} /></Field>
        <Field label="Rating (0–5)" htmlFor="fr-rt"><Input id="fr-rt" name="rating" type="number" min={0} max={5} step={0.5} defaultValue={s(f, "rating")} /></Field>
        <ProfileSelect defaultValue={(f?.profile_id as string | null) ?? null} />
        <Field label="Notes" htmlFor="fr-notes" className="sm:col-span-2"><Textarea id="fr-notes" name="notes" rows={2} defaultValue={s(f, "notes")} /></Field>
      </div>
      {f ? <Checkbox checked={active} onChange={(ev) => setActive(ev.target.checked)} label="Active (can be assigned)" /> : null}
    </FormDialog>
  );
}

/* ───────── Skills ───────── */

export function SkillDialog({ skill }: { skill?: { code: string; name: string; category: string | null } }) {
  return (
    <FormDialog
      trigger={skill ? <Button size="sm" variant="ghost" aria-label="Edit skill"><Pencil className="h-3.5 w-3.5" /></Button> : <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New skill</Button>}
      title={skill ? `Edit ${skill.name}` : "New skill"}
      size="sm"
      submitLabel={skill ? "Save" : "Create skill"}
      success={skill ? "Skill updated" : "Skill created"}
      onSubmit={async (fd) => {
        const category = opt(fd, "category")?.toUpperCase() ?? null;
        if (skill) await api.patch(`/api/v1/workforce/skills/${skill.code}`, { name: opt(fd, "name"), category });
        else await api.post("/api/v1/workforce/skills", { code: opt(fd, "code"), name: opt(fd, "name"), category });
      }}
    >
      {!skill ? <Field label="Code" required htmlFor="sk-code" hint="lowercase_with_underscores"><Input id="sk-code" name="code" required pattern="^[a-z0-9_]+$" /></Field> : null}
      <Field label="Name" required htmlFor="sk-name"><Input id="sk-name" name="name" required defaultValue={skill?.name ?? ""} /></Field>
      <Field label="Category" htmlFor="sk-cat"><Input id="sk-cat" name="category" defaultValue={skill?.category ?? ""} placeholder="TECHNICAL, PRODUCTION, LOGISTICS…" /></Field>
    </FormDialog>
  );
}

