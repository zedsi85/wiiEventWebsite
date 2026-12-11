"use client";

import { RelativeTime } from "@/components/relative-time";
import { useEffect, useState } from "react";
import { MessageSquare, Trash2 } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, Field, Input, Select, Textarea } from "@wiievent/ui";
import { TASK_PRIORITIES, TASK_STATUSES, humanize } from "@wiievent/shared/enums";
import { events } from "@wiievent/validation";
import { api } from "@/lib/api-client";
import { isoToLocalInput, localInputToIso } from "./lib";
import { PersonSelect, opt, useMutate, type PersonOption } from "./ui";

export interface TaskRow {
  id: string; project_id: string; milestone_id: string | null; title: string; description: string | null; status: string; priority: string; category: string; assignee_id: string | null;
  due_at: string | null; completed_at: string | null; estimated_hours: number | null; is_event_day: boolean;
  project?: { id: string; project_number: string; title: string } | null;
}
interface Comment { id: string; body: string; created_by: string | null; created_at: string }

/** Create (task = null, projectId given) or edit a task; edit mode includes comments. */
export function TaskDialog({ open, onOpenChange, projectId, task, milestones = [], people, canWrite }: {
  open: boolean; onOpenChange: (o: boolean) => void; projectId: string; task: TaskRow | null; milestones?: { id: string; title: string }[]; people?: PersonOption[]; canWrite: boolean;
}) {
  const { busy, run } = useMutate();
  const [comments, setComments] = useState<Comment[]>([]);
  const [comment, setComment] = useState("");
  const peopleById = Object.fromEntries((people ?? []).map((p) => [p.id, p.full_name]));
  useEffect(() => {
    if (!open || !task) return;
    api.get<{ data: Comment[] }>(`/api/v1/tasks/${task.id}/comments`).then((r) => setComments(r.data)).catch(() => setComments([]));
  }, [open, task]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = {
      title: opt(fd.get("title")), description: opt(fd.get("description")) ?? (task ? null : undefined), status: fd.get("status"), priority: fd.get("priority"), category: fd.get("category"),
      assigneeId: opt(fd.get("assigneeId")) ?? (task ? null : undefined), dueAt: localInputToIso(opt(fd.get("dueAt"))) ?? (task ? null : undefined),
      milestoneId: opt(fd.get("milestoneId")) ?? (task ? null : undefined), estimatedHours: opt(fd.get("estimatedHours")) ?? (task ? null : undefined), isEventDay: fd.get("isEventDay") === "on",
    };
    // Assignees without events.tasks.write may only move the status of their own task.
    const patch = canWrite ? body : { status: body.status };
    const r = await run(() => (task ? api.patch(`/api/v1/tasks/${task.id}`, patch) : api.post("/api/v1/tasks", { ...body, projectId })), task ? "Task updated" : "Task created");
    if (r) onOpenChange(false);
  };
  const addComment = async () => {
    if (!task || !comment.trim()) return;
    const r = await run(() => api.post<{ data: Comment }>(`/api/v1/tasks/${task.id}/comments`, { body: comment.trim() }));
    if (r) { setComments([...comments, r.data]); setComment(""); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={task ? "Task" : "New task"} description={task?.project ? `${task.project.project_number} — ${task.project.title}` : undefined} size="lg">
        <form onSubmit={submit} className="space-y-4" key={task?.id ?? "new"}>
          <fieldset disabled={!canWrite && !task} className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" required htmlFor="t-title" className="sm:col-span-2"><Input id="t-title" name="title" required defaultValue={task?.title ?? ""} disabled={!canWrite} /></Field>
            <Field label="Status" htmlFor="t-status"><Select id="t-status" name="status" defaultValue={task?.status ?? "TODO"}>{TASK_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
            <Field label="Priority" htmlFor="t-prio"><Select id="t-prio" name="priority" defaultValue={task?.priority ?? "MEDIUM"} disabled={!canWrite}>{TASK_PRIORITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
            <Field label="Category" htmlFor="t-cat"><Select id="t-cat" name="category" defaultValue={task?.category ?? "PRODUCTION"} disabled={!canWrite}>{events.TASK_CATEGORIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
            <Field label="Assignee" htmlFor="t-assignee">{canWrite ? <PersonSelect id="t-assignee" name="assigneeId" people={people} defaultValue={task?.assignee_id} /> : <Input disabled value={task?.assignee_id ? peopleById[task.assignee_id] ?? "—" : "—"} />}</Field>
            <Field label="Due" htmlFor="t-due"><Input id="t-due" name="dueAt" type="datetime-local" defaultValue={isoToLocalInput(task?.due_at)} disabled={!canWrite} /></Field>
            <Field label="Estimated hours" htmlFor="t-hours"><Input id="t-hours" name="estimatedHours" type="number" min={0} step="0.5" defaultValue={task?.estimated_hours ?? ""} disabled={!canWrite} /></Field>
            {milestones.length ? (
              <Field label="Milestone" htmlFor="t-ms" className="sm:col-span-2"><Select id="t-ms" name="milestoneId" defaultValue={task?.milestone_id ?? ""} disabled={!canWrite}><option value="">—</option>{milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}</Select></Field>
            ) : null}
            <Field label="Description" htmlFor="t-desc" className="sm:col-span-2"><Textarea id="t-desc" name="description" rows={3} defaultValue={task?.description ?? ""} disabled={!canWrite} /></Field>
            <Checkbox name="isEventDay" defaultChecked={task?.is_event_day ?? false} label="Event-day task (shown on the execution screen)" disabled={!canWrite} />
          </fieldset>
          <div className="flex justify-between gap-2">
            {task && canWrite ? <Button variant="ghost" leftIcon={<Trash2 className="h-4 w-4" />} onClick={async () => { if (!confirm("Delete this task?")) return; const r = await run(() => api.delete(`/api/v1/tasks/${task.id}`), "Task deleted"); if (r) onOpenChange(false); }}>Delete</Button> : <span />}
            <div className="flex gap-2"><Button variant="secondary" onClick={() => onOpenChange(false)}>Close</Button><Button type="submit" variant="accent" loading={busy}>{task ? "Save" : "Create task"}</Button></div>
          </div>
        </form>
        {task ? (
          <div className="mt-5 border-t border-line pt-4">
            <p className="eyebrow mb-2 flex items-center gap-1.5"><MessageSquare className="h-3.5 w-3.5" />Comments</p>
            {comments.length ? <ul className="mb-3 space-y-2">{comments.map((c) => <li key={c.id} className="rounded-[12px] bg-sunken px-3 py-2 text-sm"><p className="whitespace-pre-wrap text-strong">{c.body}</p><p className="mt-0.5 text-[11px] text-muted">{c.created_by ? peopleById[c.created_by] ?? "Someone" : "System"} · <RelativeTime value={c.created_at} /></p></li>)}</ul> : <p className="mb-3 text-sm text-muted">No comments.</p>}
            <div className="flex gap-2"><Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment…" aria-label="Comment" /><Button variant="secondary" loading={busy} onClick={addComment}>Post</Button></div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
