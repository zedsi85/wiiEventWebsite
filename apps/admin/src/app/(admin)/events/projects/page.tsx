import { Badge, PageHeader } from "@wiievent/ui";
import { events } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { canSeeProjectFinancials, listPeople, listProjects, withoutFinancials } from "@/server/modules/events/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { ProjectsTable } from "./projects-table";
import { CreateProjectButton } from "./project-dialogs";

export const metadata = { title: "Event projects" };
export const dynamic = "force-dynamic";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("events.projects.read");
  const q = events.listProjectsQuery.parse({
    ...parsePage(sp, { sort: "starts_at", order: "desc" }), status: str(sp, "status"), projectManagerId: str(sp, "projectManagerId"), customerId: str(sp, "customerId"),
    eventType: str(sp, "eventType"), from: str(sp, "from"), to: str(sp, "to"),
  });
  const [result, people] = await Promise.all([listProjects(db, q), listPeople(db)]);
  const names = Object.fromEntries(people.map((p) => [p.id, p.full_name]));
  const canMoney = canSeeProjectFinancials(actor);
  const rows = result.data.map((p) => (canMoney ? p : withoutFinancials(p))).map((p) => ({ ...p, pm_name: p.project_manager_id ? names[p.project_manager_id] ?? null : null }));
  const customerName = q.customerId ? (rows[0]?.customer as { display_name: string } | null)?.display_name : undefined;
  return (
    <>
      <PageHeader
        eyebrow="Event production" title="Event projects"
        description={customerName ? `Projects for ${customerName}.` : "From briefing to financial closure. Open a project for its proposals, budget, requirements, planning, documents and finance."}
        meta={<Badge tone="neutral">{result.total} projects</Badge>}
        actions={hasPermission(actor, "events.projects.write") ? <CreateProjectButton people={people} /> : null}
      />
      <ProjectsTable showContract={canMoney} rows={rows as never} people={people.map((p) => ({ value: p.id, label: p.full_name || p.email }))} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
