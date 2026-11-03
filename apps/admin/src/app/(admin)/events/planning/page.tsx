import { PageHeader } from "@wiievent/ui";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { boardTasks, listPeople, projectOptions } from "@/server/modules/events/service";
import { str, type SearchParams } from "@/lib/search-params";
import { PlanningBoard } from "./planning-board";

export const metadata = { title: "Production planning" };
export const dynamic = "force-dynamic";

export default async function PlanningPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("events.tasks.read");
  const mine = str(sp, "mine") === "true";
  const filters = { projectId: str(sp, "projectId"), assigneeId: mine ? actor.userId : str(sp, "assigneeId"), category: str(sp, "category"), dueBefore: str(sp, "dueBefore"), q: str(sp, "q") };
  const valid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
  const [tasks, people, projects] = await Promise.all([
    boardTasks(db, { ...filters, projectId: valid(filters.projectId), assigneeId: valid(filters.assigneeId), dueBefore: filters.dueBefore && /^\d{4}-\d{2}-\d{2}$/.test(filters.dueBefore) ? filters.dueBefore : undefined }),
    listPeople(db), projectOptions(db),
  ]);
  return (
    <>
      <PageHeader eyebrow="Event production" title="Production planning" description="Every production task across projects, by status. Change a status from the card or open it for details and comments." />
      <PlanningBoard tasks={tasks as never} people={people} projects={projects} mine={mine} actorId={actor.userId} canWrite={hasPermission(actor, "events.tasks.write")} />
    </>
  );
}
