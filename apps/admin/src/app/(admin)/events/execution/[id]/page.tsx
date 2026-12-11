import { requirePermission, hasPermission } from "@/server/auth/session";
import { canSeeProjectFinancials, executionBoard, listPeople, withoutFinancials } from "@/server/modules/events/service";
import { ExecutionScreen } from "./execution-screen";

export const dynamic = "force-dynamic";

export default async function ExecutionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("events.projects.read");
  const [board, people] = await Promise.all([executionBoard(db, id), listPeople(db)]);
  const pm = board.project.project_manager_id ? people.find((p) => p.id === board.project.project_manager_id) ?? null : null;
  return (
    <ExecutionScreen
      board={(canSeeProjectFinancials(actor) ? board : { ...board, project: withoutFinancials(board.project) }) as never}
      pm={pm ? { name: pm.full_name, phone: pm.phone, email: pm.email } : null}
      people={people}
      actorId={actor.userId}
      canExecute={hasPermission(actor, "events.execution.write")}
      canWriteTasks={hasPermission(actor, "events.tasks.write")}
    />
  );
}
