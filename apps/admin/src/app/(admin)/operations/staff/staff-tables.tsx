"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import { Badge, Button, Panel, PanelBody, PanelHeader, TBody, TD, TH, THead, TR, Table, cn } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { api } from "@/lib/api-client";
import { date, money } from "@/lib/format";
import { useOpsAction } from "@/components/operations/ui";
import { SkillDialog } from "./staff-dialogs";

type Paging = { total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" };

export interface EmployeeRow {
  id: string; employee_number: string; first_name: string; last_name: string; email: string | null; phone: string | null; job_title: string | null; department: string | null;
  employment_type: string; hire_date: string | null; hourly_cost: number | null; daily_cost: number | null; is_active: boolean; profile: { id: string; full_name: string } | null;
}
export interface FreelancerRow {
  id: string; freelancer_number: string; first_name: string; last_name: string; email: string | null; phone: string | null; specialty: string | null; company_name: string | null;
  city: string | null; daily_rate: number | null; hourly_rate: number | null; rating: number | null; is_active: boolean;
}

const Person = ({ first, last, number }: { first: string; last: string; number: string }) => (
  <span className="block min-w-0">
    <span className="block truncate font-semibold text-strong">{first} {last}</span>
    <span className="block font-mono text-[11px] text-muted">{number}</span>
  </span>
);

export function EmployeesTable({ rows, departments, ...paging }: Paging & { rows: EmployeeRow[]; departments: string[] }) {
  return (
    <DataTable<EmployeeRow>
      {...paging}
      rows={rows}
      rowKey={(r) => r.id}
      rowHref={(r) => `/operations/staff/employee/${r.id}`}
      searchPlaceholder="Search name, email, phone, title or number…"
      filters={<>
        <FilterSelect param="department" label="Department" options={departments.map((d) => ({ value: d, label: humanize(d) }))} />
        <FilterSelect param="employmentType" label="Contract" options={["FULL_TIME", "PART_TIME", "INTERN", "SEASONAL"].map((t) => ({ value: t, label: humanize(t) }))} />
        <FilterSelect param="active" label="Status" options={[{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }]} />
      </>}
      emptyTitle="No employees"
      emptyDescription="Create employees to assign them to projects, rental orders and deliveries."
      columns={[
        { key: "last_name", header: "Employee", sortable: true, cell: (r) => <Person first={r.first_name} last={r.last_name} number={r.employee_number} /> },
        { key: "job_title", header: "Title", sortable: true, cell: (r) => r.job_title ?? <span className="text-neutral-400">—</span> },
        { key: "department", header: "Department", sortable: true, cell: (r) => r.department ? <Badge tone="neutral">{humanize(r.department)}</Badge> : <span className="text-neutral-400">—</span> },
        { key: "employment_type", header: "Contract", cell: (r) => <span className="text-xs">{humanize(r.employment_type)}</span> },
        { key: "contact", header: "Contact", cell: (r) => <span className="text-xs"><span className="block">{r.email ?? "—"}</span><span className="block text-muted">{r.phone ?? ""}</span></span> },
        { key: "cost", header: "Cost / day", align: "right", cell: (r) => <span className="num text-sm">{money(r.daily_cost)}</span> },
        { key: "hire_date", header: "Hired", sortable: true, cell: (r) => <span className="num text-xs text-muted">{date(r.hire_date)}</span> },
        { key: "status", header: "", align: "right", cell: (r) => <span className="flex justify-end gap-1">{r.profile ? <Badge tone="voltage">Login</Badge> : null}{r.is_active ? null : <Badge tone="danger">Inactive</Badge>}</span> },
      ]}
    />
  );
}

export function FreelancersTable({ rows, ...paging }: Paging & { rows: FreelancerRow[] }) {
  return (
    <DataTable<FreelancerRow>
      {...paging}
      rows={rows}
      rowKey={(r) => r.id}
      rowHref={(r) => `/operations/staff/freelancer/${r.id}`}
      searchPlaceholder="Search name, specialty, company or number…"
      filters={<FilterSelect param="active" label="Status" options={[{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }]} />}
      emptyTitle="No freelancers"
      emptyDescription="Freelancers are hired per day or per hour for events and rentals."
      columns={[
        { key: "last_name", header: "Freelancer", sortable: true, cell: (r) => <Person first={r.first_name} last={r.last_name} number={r.freelancer_number} /> },
        { key: "specialty", header: "Specialty", sortable: true, cell: (r) => r.specialty ?? <span className="text-neutral-400">—</span> },
        { key: "company", header: "Company", cell: (r) => r.company_name ?? <span className="text-neutral-400">—</span> },
        { key: "city", header: "City", sortable: true, cell: (r) => r.city ?? <span className="text-neutral-400">—</span> },
        { key: "daily_rate", header: "Day rate", sortable: true, align: "right", cell: (r) => <span className="num text-sm">{money(r.daily_rate)}</span> },
        { key: "hourly", header: "Hourly", align: "right", cell: (r) => <span className="num text-xs text-muted">{money(r.hourly_rate)}</span> },
        { key: "rating", header: "Rating", sortable: true, align: "right", cell: (r) => r.rating != null ? <span className="num text-sm">{Number(r.rating).toFixed(1)} / 5</span> : <span className="text-neutral-400">—</span> },
        { key: "status", header: "", align: "right", cell: (r) => r.is_active ? null : <Badge tone="danger">Inactive</Badge> },
      ]}
    />
  );
}

export function SkillsPanel({ skills, canWrite }: { skills: { code: string; name: string; category: string | null; staff_count: number }[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const remove = (code: string, n: number) => {
    if (!confirm(n ? `Remove this skill from ${n} people and delete it?` : "Delete this skill?")) return;
    void run(code, () => api.delete(`/api/v1/workforce/skills/${code}`), "Skill deleted");
  };
  return (
    <Panel>
      <PanelHeader title="Skills catalogue" description="Levels (1–5) are set on each person's page." actions={canWrite ? <SkillDialog /> : null} />
      <PanelBody flush>
        {skills.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No skills defined.</p> : (
          <Table>
            <THead><tr><TH>Skill</TH><TH>Code</TH><TH>Category</TH><TH align="right">People</TH>{canWrite ? <TH /> : null}</tr></THead>
            <TBody>
              {skills.map((s) => (
                <TR key={s.code}>
                  <TD className="font-semibold text-strong">{s.name}</TD>
                  <TD className="font-mono text-xs text-muted">{s.code}</TD>
                  <TD>{s.category ? <Badge tone="neutral">{humanize(s.category)}</Badge> : "—"}</TD>
                  <TD align="right" className="num">{s.staff_count}</TD>
                  {canWrite ? <TD align="right"><span className="inline-flex gap-1"><SkillDialog skill={s} /><Button size="sm" variant="ghost" aria-label="Delete skill" loading={busy === s.code} onClick={() => remove(s.code, s.staff_count)}><Trash2 className="h-3.5 w-3.5" /></Button></span></TD> : null}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}

export function StaffTabsNav({ tab, tabs }: { tab: string; tabs: { key: string; label: string }[] }) {
  return (
    <nav className="mb-4 inline-flex items-center gap-1 rounded-full bg-sunken p-1" aria-label="Staff sections">
      {tabs.map((t) => (
        <Link key={t.key} href={`/operations/staff?tab=${t.key}`} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-muted transition-colors", tab === t.key && "bg-card text-strong shadow-[var(--shadow-xs)]")} aria-current={tab === t.key ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
