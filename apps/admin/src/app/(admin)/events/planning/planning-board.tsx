"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Badge, Button, Checkbox, Input, Select, cn } from "@wiievent/ui";
import { TASK_STATUSES, humanize, type TaskStatus } from "@wiievent/shared/enums";
import { events } from "@wiievent/validation";
import { api } from "@/lib/api-client";
import { dateTime } from "@/lib/format";
import { groupBy } from "@/components/events/lib";
import { TaskDialog, type TaskRow } from "@/components/events/task-dialog";
import { useMutate, type PersonOption } from "@/components/events/ui";

export function PlanningBoard({ tasks, people, projects, mine, actorId, canWrite }: { tasks: TaskRow[]; people: PersonOption[]; projects: { id: string; project_number: string; title: string }[]; mine: boolean; actorId: string; canWrite: boolean }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  const { run } = useMutate();
  const [open, setOpen] = useState<TaskRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [newProject, setNewProject] = useState(params.get("projectId") ?? "");
  const [q, setQ] = useState(params.get("q") ?? "");
  const setParam = (k: string, v: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (v) next.set(k, v); else next.delete(k);
    router.push(`${pathname}?${next.toString()}`);
  };
  const cols = groupBy(tasks, TASK_STATUSES, (t) => t.status as TaskStatus);
  const name = (id: string | null) => (id ? people.find((p) => p.id === id)?.full_name ?? "—" : "Unassigned");
  const now = Date.now();
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form onSubmit={(e) => { e.preventDefault(); setParam("q", q || null); }} className="flex h-10 w-64 items-center gap-2 rounded-full border border-line bg-card px-3.5">
          <Search className="h-4 w-4 text-neutral-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks…" className="w-full bg-transparent text-sm outline-none" aria-label="Search tasks" />
        </form>
        <Select aria-label="Project" className="h-10 w-56 text-[13px]" value={params.get("projectId") ?? ""} onChange={(e) => { setParam("projectId", e.target.value || null); setNewProject(e.target.value); }}>
          <option value="">All projects</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.project_number} — {p.title}</option>)}
        </Select>
        {!mine ? (
          <Select aria-label="Assignee" className="h-10 w-48 text-[13px]" value={params.get("assigneeId") ?? ""} onChange={(e) => setParam("assigneeId", e.target.value || null)}>
            <option value="">All assignees</option>{people.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
          </Select>
        ) : null}
        <Select aria-label="Category" className="h-10 w-44 text-[13px]" value={params.get("category") ?? ""} onChange={(e) => setParam("category", e.target.value || null)}>
          <option value="">All categories</option>{events.TASK_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
        </Select>
        <label className="flex items-center gap-1.5 text-xs text-muted">Due before<Input type="date" className="h-10 w-40 text-[13px]" value={params.get("dueBefore") ?? ""} onChange={(e) => setParam("dueBefore", e.target.value || null)} /></label>
        <Checkbox checked={mine} onChange={(e) => { const next = new URLSearchParams(params.toString()); if (e.target.checked) { next.set("mine", "true"); next.delete("assigneeId"); } else next.delete("mine"); router.push(`${pathname}?${next.toString()}`); }} label="My tasks" />
        {canWrite ? (
          <div className="ml-auto flex items-center gap-2">
            <Select aria-label="Project for new task" className="h-10 w-48 text-[13px]" value={newProject} onChange={(e) => setNewProject(e.target.value)}>
              <option value="">Project for new task…</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.project_number}</option>)}
            </Select>
            <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />} disabled={!newProject} onClick={() => setCreating(true)}>New task</Button>
          </div>
        ) : null}
      </div>
      <div className="grid gap-3 overflow-x-auto pb-2" style={{ gridTemplateColumns: `repeat(${TASK_STATUSES.length}, minmax(240px, 1fr))` }}>
        {TASK_STATUSES.map((status) => (
          <section key={status} className={cn("flex min-h-[50vh] flex-col rounded-[18px] border border-line bg-neutral-050/60 p-2", (status === "DONE" || status === "CANCELLED") && "bg-sunken/60")}>
            <header className="flex items-center justify-between px-2 py-1.5"><span className="eyebrow">{humanize(status)}</span><span className="font-mono text-[10.5px] text-muted">{cols[status].length}</span></header>
            <div className="space-y-2">
              {cols[status].map((t) => {
                const overdue = t.due_at && status !== "DONE" && status !== "CANCELLED" && new Date(t.due_at).getTime() < now;
                const canEdit = canWrite || t.assignee_id === actorId;
                return (
                  <article key={t.id} className="rounded-[14px] border border-line bg-card p-3 shadow-[var(--shadow-xs)]">
                    <button type="button" className="block w-full text-left text-sm font-semibold leading-snug text-strong hover:underline" onClick={() => setOpen(t)}>{t.title}</button>
                    {t.project ? <Link href={`/events/projects/${t.project.id}?tab=planning`} className="mt-1 block truncate text-xs text-muted hover:text-strong">{t.project.project_number} · {t.project.title}</Link> : null}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone={t.priority === "URGENT" ? "danger" : t.priority === "HIGH" ? "warning" : "neutral"}>{humanize(t.priority)}</Badge>
                      <Badge tone="neutral">{humanize(t.category)}</Badge>
                      {t.is_event_day ? <Badge tone="pulse">Event day</Badge> : null}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-muted">{name(t.assignee_id)}</span>
                      <span className={cn("num", overdue ? "font-semibold text-danger-500" : "text-muted")}>{t.due_at ? dateTime(t.due_at) : "—"}</span>
                    </div>
                    {canEdit ? (
                      <Select aria-label="Move task" value={t.status} className="mt-2 h-9 text-xs" onChange={(e) => run(() => api.patch(`/api/v1/tasks/${t.id}`, { status: e.target.value }), `Moved to ${humanize(e.target.value)}`)}>
                        {TASK_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                      </Select>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {tasks.length === 0 ? <p className="mt-3 text-sm text-muted">No tasks match these filters. Tasks are generated when a proposal is approved, or created here.</p> : null}
      <TaskDialog open={open !== null || creating} onOpenChange={(o) => { if (!o) { setOpen(null); setCreating(false); } }} projectId={creating ? newProject : open?.project_id ?? ""} task={creating ? null : open}
        people={people} canWrite={canWrite} />
    </div>
  );
}
