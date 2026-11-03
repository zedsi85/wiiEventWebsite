import Link from "next/link";
import { AlertTriangle, MapPin } from "lucide-react";
import { Badge, EmptyState, PageHeader, cn, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission } from "@/server/auth/session";
import { executionProgress, listExecutionProjects, peopleMap } from "@/server/modules/events/service";
import { dateTime } from "@/lib/format";
import { progress } from "@/components/events/lib";

export const metadata = { title: "Event execution" };
export const dynamic = "force-dynamic";

export default async function ExecutionPage() {
  const { db } = await requirePermission("events.projects.read");
  const projects = await listExecutionProjects(db);
  const [prog, people] = await Promise.all([executionProgress(db, projects.map((p) => p.id)), peopleMap(db)]);
  return (
    <>
      <PageHeader eyebrow="Event production" title="Event execution" description="Projects in pre-production, production, live or dismantling. Open one for the event-day screen (built for phones)." />
      {projects.length === 0 ? <EmptyState title="Nothing in execution" description="Projects appear here from pre-production until dismantling is finished." /> : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const pr = prog[p.id] ?? { done: 0, total: 0, openIncidents: 0 };
            const pct = progress(pr.done, pr.total);
            return (
              <li key={p.id}>
                <Link href={`/events/execution/${p.id}`} className={cn("block rounded-[20px] border border-line bg-card p-4 shadow-[var(--shadow-xs)] hover:bg-neutral-050", p.status === "EVENT_LIVE" && "border-pulse-500/40")}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><p className="truncate text-base font-bold text-strong">{p.title}</p><p className="font-mono text-[11px] text-muted">{p.project_number} · {(p.customer as { display_name: string } | null)?.display_name}</p></div>
                    <Badge tone={statusTone(p.status)} dot={p.status === "EVENT_LIVE"}>{humanize(p.status)}</Badge>
                  </div>
                  <p className="mt-2 text-sm num text-strong">{dateTime(p.starts_at)}</p>
                  <p className="flex items-center gap-1 text-xs text-muted"><MapPin className="h-3 w-3" />{[p.venue_name, p.city].filter(Boolean).join(", ") || "Venue TBC"} · PM {p.project_manager_id ? people[p.project_manager_id]?.full_name ?? "—" : "—"}</p>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs text-muted"><span>Checklists {pr.done}/{pr.total}</span><span className="num">{pct}%</span></div>
                    <div className="h-2 overflow-hidden rounded-full bg-neutral-150"><div className="h-full rounded-full bg-voltage-500" style={{ width: `${pct}%` }} /></div>
                  </div>
                  {pr.openIncidents ? <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-danger-500"><AlertTriangle className="h-3.5 w-3.5" />{pr.openIncidents} open incident(s)</p> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
