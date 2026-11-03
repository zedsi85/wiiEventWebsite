"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Plus } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, Field, Input, Panel, PanelBody, PanelHeader, Select, Textarea, cn, statusTone } from "@wiievent/ui";
import { TASK_STATUSES, humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { dateTime } from "@/lib/format";
import { localInputToIso, progress } from "@/components/events/lib";
import { TaskDialog, type TaskRow } from "@/components/events/task-dialog";
import { ProgressBar, opt, useMutate, type PersonOption } from "@/components/events/ui";

interface Milestone { id: string; kind: string; title: string; description: string | null; due_at: string | null; status: string; sort_order: number; completed_at: string | null }
type Task = TaskRow & { event_task_comments?: { id: string }[] };

export function PlanningTab({ projectId, milestones, tasks, people, canWrite, actorId, focusTask }: { projectId: string; milestones: Milestone[]; tasks: Task[]; people: PersonOption[]; canWrite: boolean; actorId: string; focusTask?: string }) {
  const { run } = useMutate();
  const [editing, setEditing] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  const [msOpen, setMsOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  useEffect(() => { if (focusTask) setEditing(tasks.find((t) => t.id === focusTask) ?? null); }, [focusTask, tasks]);
  const name = (id: string | null) => (id ? people.find((p) => p.id === id)?.full_name ?? "—" : "Unassigned");
  const open = tasks.filter((t) => t.status !== "CANCELLED");
  const done = open.filter((t) => t.status === "DONE").length;
  const shown = tasks.filter((t) => !statusFilter || t.status === statusFilter);
  const now = Date.now();
  return (
    <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
      <Panel>
        <PanelHeader title="Milestones" actions={canWrite ? <Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setMsOpen(true)}>Add</Button> : null} />
        <PanelBody>
          {milestones.length === 0 ? <p className="text-sm text-muted">Milestones are generated on approval, or add your own.</p> : (
            <ol className="space-y-2">
              {milestones.map((m) => {
                const isDone = m.status === "DONE";
                const late = !isDone && m.due_at && new Date(m.due_at).getTime() < now;
                return (
                  <li key={m.id} className="flex items-start gap-2">
                    <button type="button" disabled={!canWrite} aria-label={isDone ? "Reopen milestone" : "Complete milestone"} className="mt-0.5 text-voltage-600 disabled:opacity-50"
                      onClick={() => run(() => api.patch(`/api/v1/production/milestones/${m.id}`, { status: isDone ? "PENDING" : "DONE" }), isDone ? "Milestone reopened" : "Milestone completed")}>
                      {isDone ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                    </button>
                    <div className="min-w-0">
                      <p className={cn("text-sm font-semibold", isDone ? "text-muted line-through" : "text-strong")}>{m.title}</p>
                      <p className={cn("text-xs num", late ? "text-danger-500" : "text-muted")}>{m.due_at ? `Due ${dateTime(m.due_at)}` : "No due date"}{isDone && m.completed_at ? ` · done ${dateTime(m.completed_at)}` : ""}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Tasks" description={`${done}/${open.length} done`}
          actions={<>
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 w-36 text-xs" aria-label="Filter by status"><option value="">All statuses</option>{TASK_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select>
            {canWrite ? <Button size="sm" variant="accent" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreating(true)}>New task</Button> : null}
          </>} />
        <PanelBody className="space-y-3">
          <ProgressBar value={progress(done, open.length)} label="Completion" />
          {shown.length === 0 ? <p className="text-sm text-muted">No tasks.</p> : (
            <ul className="divide-y divide-line rounded-[14px] border border-line">
              {shown.map((t) => {
                const overdue = t.due_at && t.status !== "DONE" && t.status !== "CANCELLED" && new Date(t.due_at).getTime() < now;
                const canEdit = canWrite || t.assignee_id === actorId;
                return (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                    <button type="button" className="min-w-0 text-left" onClick={() => setEditing(t)}>
                      <span className="block text-sm font-semibold text-strong hover:underline">{t.title}{t.is_event_day ? <Badge tone="pulse" className="ml-2">Event day</Badge> : null}</span>
                      <span className="block text-xs text-muted">{humanize(t.category)} · {name(t.assignee_id)} · <span className={cn("num", overdue && "text-danger-500")}>{t.due_at ? dateTime(t.due_at) : "no due date"}</span>{t.event_task_comments?.length ? ` · ${t.event_task_comments.length} comment(s)` : ""}</span>
                    </button>
                    <span className="flex items-center gap-2">
                      <Badge tone={t.priority === "URGENT" ? "danger" : t.priority === "HIGH" ? "warning" : "neutral"}>{humanize(t.priority)}</Badge>
                      {canEdit ? (
                        <Select value={t.status} onChange={(e) => run(() => api.patch(`/api/v1/tasks/${t.id}`, { status: e.target.value }), "Status updated")} className="h-9 w-36 text-xs" aria-label="Task status">
                          {TASK_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                        </Select>
                      ) : <Badge tone={statusTone(t.status)}>{humanize(t.status)}</Badge>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </PanelBody>
      </Panel>
      <TaskDialog open={creating || editing !== null} onOpenChange={(o) => { if (!o) { setCreating(false); setEditing(null); } }} projectId={projectId} task={creating ? null : editing}
        milestones={milestones} people={people} canWrite={canWrite} />
      <MilestoneDialog projectId={projectId} open={msOpen} onOpenChange={setMsOpen} />
    </div>
  );
}

function MilestoneDialog({ projectId, open, onOpenChange }: { projectId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { busy, run } = useMutate();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New milestone">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const r = await run(() => api.post("/api/v1/production/milestones", { projectId, title: opt(fd.get("title")), dueAt: localInputToIso(opt(fd.get("dueAt"))), description: opt(fd.get("description")) }), "Milestone added");
          if (r) onOpenChange(false);
        }}>
          <Field label="Title" required htmlFor="ms-title"><Input id="ms-title" name="title" required /></Field>
          <Field label="Due" htmlFor="ms-due"><Input id="ms-due" name="dueAt" type="datetime-local" /></Field>
          <Field label="Description" htmlFor="ms-desc"><Textarea id="ms-desc" name="description" rows={2} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Add</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
