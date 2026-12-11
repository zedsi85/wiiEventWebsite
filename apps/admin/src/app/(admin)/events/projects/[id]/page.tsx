import Link from "next/link";
import { Badge, PageHeader, Stat, statusTone } from "@wiievent/ui";
import { humanize, type EventProjectStatus } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import * as svc from "@/server/modules/events/service";
import { dateTime, money, percent } from "@/lib/format";
import { allowedProjectTransitions } from "@/components/events/lib";
import { EditProjectButton } from "../project-dialogs";
import { ProjectTabs } from "./project-tabs";
import { OverviewTab, StatusActions } from "./overview";
import { ProposalsTab } from "./proposals-tab";
import { BudgetTab } from "./budget-tab";
import { RequirementsTab } from "./requirements-tab";
import { PlanningTab } from "./planning-tab";
import { DocumentsTab } from "./documents-tab";
import { FinanceTab } from "./finance-tab";

export const dynamic = "force-dynamic";

const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; task?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { db, actor } = await requirePermission("events.projects.read");
  const can = (c: string) => hasPermission(actor, c);
  // Contract value, costs and margin are for budget / proposal / finance readers only (not crew, logistics, warehouse).
  const canMoney = svc.canSeeProjectFinancials(actor);
  const project = await svc.getProject(db, id);
  const [people, activity, proposals, budgets, reqs, planning, documents, profitability, invoices, staff] = await Promise.all([
    svc.listPeople(db),
    svc.projectActivity(db, id),
    can("events.proposals.read") ? safe(svc.listProposals(db, { projectId: id, page: 1, pageSize: 50, order: "desc" }).then((r) => r.data), []) : Promise.resolve([]),
    can("events.budgets.read") ? safe(svc.projectBudgets(db, id), []) : Promise.resolve([]),
    safe(svc.projectRequirements(db, id), { equipment: [], staff: [], suppliers: [], assignments: [] }),
    can("events.tasks.read") ? safe(svc.projectPlanning(db, id), { milestones: [], tasks: [] }) : Promise.resolve({ milestones: [], tasks: [] }),
    safe(svc.listProjectDocuments(db, id), []),
    canMoney ? safe(svc.projectProfitability(db, id), null) : Promise.resolve(null),
    can("finance.invoices.read") ? safe(svc.projectInvoices(db, id), []) : Promise.resolve([]),
    can("workforce.staff.read") ? safe(svc.staffDirectory(db), []) : Promise.resolve([]),
  ]);
  const name = (uid: string | null) => (uid ? people.find((p) => p.id === uid)?.full_name ?? "—" : "—");
  const customer = project.customer as { id: string; display_name: string; customer_number: string; email: string | null; phone: string | null } | null;
  const status = project.status as EventProjectStatus;
  const next = can("events.projects.write") ? allowedProjectTransitions(status, { canClose: can("events.projects.close") }) : [];
  const margin = Number(project.contract_value) ? ((Number(project.contract_value) - Number(project.estimated_cost)) / Number(project.contract_value)) * 100 : null;

  const tabs = [
    { value: "overview", label: "Overview", content: (
      <OverviewTab projectId={id} contacts={project.event_project_contacts} activity={activity.map((a) => ({ ...a, author: name(a.created_by) }))}
        internalNotes={project.internal_notes} riskNotes={project.risk_notes} canWrite={can("events.projects.write")}
        details={{
          customer: customer ? { id: customer.id, name: customer.display_name, number: customer.customer_number, email: customer.email, phone: customer.phone } : null,
          pm: name(project.project_manager_id), sales: name(project.sales_owner_id), eventType: humanize(project.event_type), attendees: project.expected_attendees,
          setup: project.setup_starts_at, starts: project.starts_at, ends: project.ends_at, dismantle: project.dismantle_ends_at, venue: project.venue_name, city: project.city,
          description: project.description, briefId: project.brief_id, leadId: project.lead_id, cancellation: project.cancellation_reason ?? project.lost_reason,
        }} />
    ) },
    ...(can("events.proposals.read") ? [{ value: "proposals", label: `Proposals (${proposals.length})`, content: <ProposalsTab projectId={id} projectTitle={project.title} proposals={proposals as never} canWrite={can("events.proposals.write")} /> }] : []),
    ...(can("events.budgets.read") ? [{ value: "budget", label: "Budget", content: <BudgetTab projectId={id} budgets={budgets as never} canWrite={can("events.budgets.write")} currency={project.currency} /> }] : []),
    { value: "requirements", label: "Requirements", content: (
      <RequirementsTab projectId={id} requirements={reqs as never} staff={staff as never} currency={project.currency}
        defaultWindow={{ start: project.setup_starts_at ?? project.starts_at, end: project.dismantle_ends_at ?? project.ends_at }}
        canReserve={can("events.projects.write") || can("inventory.reservations.write")} canAssign={can("workforce.assignments.write")} canOrder={can("procurement.orders.write")} />
    ) },
    ...(can("events.tasks.read") ? [{ value: "planning", label: "Planning", content: <PlanningTab projectId={id} milestones={planning.milestones as never} tasks={planning.tasks as never} people={people} canWrite={can("events.tasks.write")} actorId={actor.userId} focusTask={sp.task} /> }] : []),
    { value: "documents", label: `Documents (${documents.length})`, content: <DocumentsTab projectId={id} documents={documents.map((d) => ({ ...d, uploader: name(d.uploaded_by) }))} canWrite={can("events.projects.write")} /> },
    ...(canMoney || can("finance.invoices.read") ? [{ value: "finance", label: "Finance", content: <FinanceTab projectId={id} profitability={profitability} invoices={invoices as never} hasApproved={Boolean(project.approved_version_id)} canInvoice={can("finance.invoices.write")} canSeeInvoices={can("finance.invoices.read")} /> }] : []),
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Event projects", href: "/events/projects" }, { label: project.project_number }]}
        eyebrow={`${project.project_number} · ${humanize(project.event_type)}`}
        title={project.title}
        description={[customer?.display_name, dateTime(project.starts_at), [project.venue_name, project.city].filter(Boolean).join(", ")].filter((x) => x && x !== "—").join(" · ")}
        meta={<><Badge tone={statusTone(project.status)}>{humanize(project.status)}</Badge>{project.status === "EVENT_LIVE" || project.status === "PRODUCTION" || project.status === "PRE_PRODUCTION" || project.status === "DISMANTLING" ? <Link href={`/events/execution/${id}`} className="text-xs font-semibold text-voltage-600 hover:underline">Event-day screen →</Link> : null}</>}
        actions={<>
          {next.length ? <StatusActions projectId={id} next={next} /> : null}
          {can("events.projects.write") ? <EditProjectButton people={people} project={{ ...project, id, customer_id: project.customer_id, customer_label: customer?.display_name }} /> : null}
        </>}
      />
      {canMoney ? <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Contract value" value={Number(project.contract_value) ? money(project.contract_value, project.currency) : "—"} hint={project.approved_at ? `Approved ${dateTime(project.approved_at)}` : "No approved proposal yet"} />
        <Stat label="Estimated cost" value={money(project.estimated_cost, project.currency)} hint={margin != null ? `Expected margin ${percent(margin)}` : undefined} />
        <Stat label="Actual cost" value={money(project.actual_cost, project.currency)} hint={Number(project.estimated_cost) ? `${percent((Number(project.actual_cost) / Number(project.estimated_cost)) * 100, 0)} of estimate` : undefined} />
        <Stat label="Collected" value={profitability ? money(profitability.collected, project.currency) : "—"} hint={profitability ? `${money(profitability.outstanding, project.currency)} outstanding` : undefined} />
      </section> : null}
      <ProjectTabs tabs={tabs} initial={sp.tab ?? (sp.task ? "planning" : "overview")} />
    </>
  );
}
