import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { workforce } from "@wiievent/validation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import * as wf from "@/server/modules/operations/service-workforce";
import { date, money } from "@/lib/format";
import { AssignStaffDialog } from "@/components/operations/dialogs";
import { ExpiryBadge } from "@/components/operations/ui";
import { EmployeeDialog, FreelancerDialog } from "../../staff-dialogs";
import { AssignmentsPanel, AvailabilityPanel, RatesPanel, SkillsPanel, TimesheetsPanel, type AssignmentItem } from "./staff-panels";

export const dynamic = "force-dynamic";

export default async function StaffDetailPage({ params }: { params: Promise<{ type: string; id: string }> }) {
  const raw = await params;
  const parsed = workforce.staffParams.safeParse(raw);
  if (!parsed.success) notFound();
  const { type: slug, id } = parsed.data;
  const { db, actor } = await requirePermission("workforce.staff.read");
  const profile = await wf.getStaffProfile(db, slug, id);
  const canWrite = hasPermission(actor, "workforce.staff.write");
  const canAssign = hasPermission(actor, "workforce.assignments.write");
  const canTsWrite = hasPermission(actor, "workforce.timesheets.write");
  const canApprove = hasPermission(actor, "workforce.timesheets.approve");
  const p = profile.person as Record<string, unknown> & { id: string; first_name: string; last_name: string; is_active: boolean; profile: { full_name: string; email: string } | null };
  const isEmployee = profile.type === "EMPLOYEE";
  const name = `${p.first_name} ${p.last_name}`;
  const number = String(isEmployee ? p.employee_number : p.freelancer_number);

  const [catalogue, assignDialog] = await Promise.all([
    wf.listSkills(db),
    canAssign ? Promise.all([wf.staffDirectory(db, workforce.directoryQuery.parse({ limit: 500, active: "false" })), wf.referenceTargets(db)])
      .then(([directory, targets]) => <AssignStaffDialog directory={directory} targets={targets} defaultStaff={{ type: profile.type, id }} />) : Promise.resolve(null),
  ]);

  const assignments = profile.assignments as unknown as AssignmentItem[];
  const active = assignments.filter((a) => a.status === "PLANNED" || a.status === "CONFIRMED");
  const planned = assignments.filter((a) => a.status !== "CANCELLED").reduce((s, a) => s + Number(a.planned_cost), 0);
  const actual = assignments.reduce((s, a) => s + Number(a.actual_cost), 0);
  const pending = profile.timesheets.filter((t) => t.status === "SUBMITTED").length;
  const ec = (p.emergency_contact ?? null) as { name?: string; phone?: string; relation?: string } | null;
  const b = { slug, staffId: id } as const;

  const details = isEmployee ? [
    { label: "Job title", value: p.job_title as string | null }, { label: "Department", value: p.department ? humanize(String(p.department)) : null }, { label: "Contract", value: humanize(String(p.employment_type)) },
    { label: "Email", value: p.email as string | null }, { label: "Phone", value: p.phone as string | null }, { label: "Hired", value: date(p.hire_date as string | null) },
    { label: "Hourly cost", value: money(p.hourly_cost as number | null) }, { label: "Daily cost", value: money(p.daily_cost as number | null) }, { label: "Login", value: p.profile ? `${p.profile.full_name} (${p.profile.email})` : "Not linked" },
    { label: "Emergency contact", value: ec?.name || ec?.phone ? [ec?.name, ec?.relation ? `(${ec.relation})` : null, ec?.phone].filter(Boolean).join(" ") : null },
  ] : [
    { label: "Specialty", value: p.specialty as string | null }, { label: "Company", value: p.company_name as string | null }, { label: "Tax ID", value: p.tax_id as string | null },
    { label: "Email", value: p.email as string | null }, { label: "Phone", value: p.phone as string | null }, { label: "City", value: p.city as string | null },
    { label: "Daily rate", value: money(p.daily_rate as number | null) }, { label: "Hourly rate", value: money(p.hourly_rate as number | null) }, { label: "Rating", value: p.rating != null ? `${Number(p.rating).toFixed(1)} / 5` : null },
    { label: "Login", value: p.profile ? `${p.profile.full_name} (${p.profile.email})` : "Not linked" },
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Staff and crew", href: "/operations/staff" }, { label: isEmployee ? "Employees" : "Freelancers", href: `/operations/staff?tab=${isEmployee ? "employees" : "freelancers"}` }, { label: name }]}
        eyebrow={number}
        title={name}
        meta={<><Badge tone="neutral">{isEmployee ? "Employee" : "Freelancer"}</Badge>{p.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>}{profile.driver ? <Badge tone="voltage">Driver</Badge> : null}</>}
        actions={canWrite ? (isEmployee ? <EmployeeDialog employee={p} /> : <FreelancerDialog freelancer={p} />) : null}
      />
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Upcoming / active assignments" value={active.length} />
        <Stat label="Planned cost" value={money(planned.toFixed(3))} hint="Excluding cancelled" />
        <Stat label="Actual cost" value={money(actual.toFixed(3))} hint="From approved timesheets" />
        <Stat label="Timesheets to approve" value={pending} />
      </section>
      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Details" />
            <PanelBody>
              <DescriptionList columns={3} items={details} />
              {p.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{String(p.notes)}</p> : null}
            </PanelBody>
          </Panel>
          <AssignmentsPanel assignments={assignments} canWrite={canAssign} assignAction={assignDialog} />
          <TimesheetsPanel staffType={profile.type} staffId={id} timesheets={profile.timesheets as never} assignments={assignments} canWrite={canTsWrite} canApprove={canApprove} />
        </div>
        <div className="space-y-4">
          <SkillsPanel b={b} skills={profile.skills as never} catalogue={catalogue} canWrite={canWrite} />
          <AvailabilityPanel b={b} periods={profile.availability as never} canWrite={canWrite} />
          <RatesPanel b={b} rates={profile.rates as never} canWrite={canWrite} />
          {profile.driver ? (
            <Panel>
              <PanelHeader title="Driver licence" actions={<Link href="/operations/vehicles?tab=drivers" className="text-xs font-semibold text-voltage-600 hover:underline">Drivers</Link>} />
              <PanelBody>
                <DescriptionList columns={2} items={[
                  { label: "Licence", value: profile.driver.license_number }, { label: "Categories", value: profile.driver.license_categories.join(", ") || null },
                  { label: "Valid until", value: <ExpiryBadge value={profile.driver.license_until} /> }, { label: "Status", value: profile.driver.is_active ? "Active" : "Inactive" },
                ]} />
              </PanelBody>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
