import { Badge, PageHeader } from "@wiievent/ui";
import { workforce } from "@wiievent/validation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import * as wf from "@/server/modules/operations/service-workforce";
import { addDays, startOfWeek, todayTunis } from "@/server/modules/operations/helpers";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { AssignStaffDialog } from "@/components/operations/dialogs";
import { EmployeeDialog, FreelancerDialog } from "./staff-dialogs";
import { EmployeesTable, FreelancersTable, SkillsPanel, StaffTabsNav, type EmployeeRow, type FreelancerRow } from "./staff-tables";
import { ScheduleGrid } from "./schedule-grid";

export const metadata = { title: "Staff and crew" };
export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function StaffPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("workforce.staff.read", "workforce.assignments.read");
  const canStaff = hasPermission(actor, "workforce.staff.read");
  const canWriteStaff = hasPermission(actor, "workforce.staff.write");
  const canAssign = hasPermission(actor, "workforce.assignments.write");
  const canSchedule = hasPermission(actor, "workforce.assignments.read");

  const tabs = [
    ...(canStaff ? [{ key: "employees", label: "Employees" }, { key: "freelancers", label: "Freelancers" }, { key: "skills", label: "Skills" }] : []),
    ...(canSchedule ? [{ key: "schedule", label: "Schedule" }] : []),
  ];
  const requested = str(sp, "tab");
  const tab = tabs.some((t) => t.key === requested) ? requested! : tabs[0]!.key;

  let body: React.ReactNode = null;
  let meta: React.ReactNode = null;
  let action: React.ReactNode = null;
  const assignDialog = async () => {
    if (!canAssign) return null;
    const [directory, targets] = await Promise.all([wf.staffDirectory(db, workforce.directoryQuery.parse({ limit: 500 })), wf.referenceTargets(db)]);
    return <AssignStaffDialog directory={directory} targets={targets} />;
  };

  if (tab === "employees") {
    const q = workforce.listEmployeesQuery.parse({ ...parsePage(sp, { sort: "last_name", order: "asc" }), department: str(sp, "department"), employmentType: str(sp, "employmentType"), active: str(sp, "active") });
    const [result, deptRows] = await Promise.all([wf.listEmployees(db, q), db.from("employees").select("department").not("department", "is", null).limit(1000)]);
    const departments = [...new Set((deptRows.data ?? []).map((d) => d.department).filter((d): d is string => Boolean(d)))].sort();
    meta = <Badge tone="neutral">{result.total} employees</Badge>;
    action = canWriteStaff ? <EmployeeDialog /> : null;
    body = <EmployeesTable rows={result.data as unknown as EmployeeRow[]} departments={departments} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />;
  } else if (tab === "freelancers") {
    const q = workforce.listFreelancersQuery.parse({ ...parsePage(sp, { sort: "last_name", order: "asc" }), active: str(sp, "active") });
    const result = await wf.listFreelancers(db, q);
    meta = <Badge tone="neutral">{result.total} freelancers</Badge>;
    action = canWriteStaff ? <FreelancerDialog /> : null;
    body = <FreelancersTable rows={result.data as unknown as FreelancerRow[]} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />;
  } else if (tab === "skills") {
    const skills = await wf.listSkills(db);
    meta = <Badge tone="neutral">{skills.length} skills</Badge>;
    body = <SkillsPanel skills={skills} canWrite={canWriteStaff} />;
  } else {
    const wk = str(sp, "week");
    const week = startOfWeek(wk && ISO_DATE.test(wk) ? wk : todayTunis());
    const data = await wf.schedule(db, workforce.scheduleQuery.parse({ from: week, to: addDays(week, 6) }));
    action = await assignDialog();
    body = <ScheduleGrid week={week} people={data.people} assignments={data.assignments as never} unavailability={data.unavailability as never} />;
  }

  return (
    <>
      <PageHeader eyebrow="Operations" title="Staff and crew" description="Employees, freelancers, skills and the weekly crew schedule. Overlapping assignments and leave are blocked by the database." actions={action} meta={meta} />
      <StaffTabsNav tab={tab} tabs={tabs} />
      {body}
    </>
  );
}
