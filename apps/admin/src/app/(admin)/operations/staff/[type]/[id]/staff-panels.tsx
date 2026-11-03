"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { Badge, Button, Checkbox, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, Textarea, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { date, dateTime, money } from "@/lib/format";
import { FormDialog, SectionEmpty, checked, opt, optNull, useOpsAction } from "@/components/operations/ui";
import { fromLocalInput, toLocalInput, type Range } from "@/server/modules/operations/helpers";

type Base = { slug: "employee" | "freelancer"; staffId: string };
const base = (b: Base) => `/api/v1/workforce/staff/${b.slug}/${b.staffId}`;
const AVAILABILITY_KINDS = ["UNAVAILABLE", "LEAVE", "SICK", "TRAINING", "AVAILABLE"] as const;
const RATE_KINDS = ["DAILY", "HOURLY", "EVENT"] as const;

/* ───────── Skills ───────── */

interface StaffSkill { skill_code: string; level: number; certified: boolean; notes: string | null; skill: { code: string; name: string; category: string | null } | null }

function Level({ n }: { n: number }) {
  return <span className="inline-flex gap-0.5" aria-label={`Level ${n} of 5`}>{[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= n ? "h-1.5 w-3 rounded-full bg-voltage-500" : "h-1.5 w-3 rounded-full bg-neutral-200"} />)}</span>;
}

export function SkillsPanel({ b, skills, catalogue, canWrite }: { b: Base; skills: StaffSkill[]; catalogue: { code: string; name: string }[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  return (
    <Panel>
      <PanelHeader title="Skills" actions={canWrite ? (
        <FormDialog
          trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add skill</Button>}
          title="Add or update a skill" size="sm" submitLabel="Save" success="Skill saved"
          onSubmit={(fd) => api.post(`${base(b)}/skills`, { skillCode: opt(fd, "skillCode"), level: Number(opt(fd, "level") ?? 3), certified: checked(fd, "certified"), notes: opt(fd, "notes") })}
        >
          <Field label="Skill" required htmlFor="ss-code"><Select id="ss-code" name="skillCode" required defaultValue=""><option value="">Choose…</option>{catalogue.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</Select></Field>
          <Field label="Level (1–5)" htmlFor="ss-level"><Select id="ss-level" name="level" defaultValue="3">{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
          <Checkbox name="certified" label="Certified" />
          <Field label="Notes" htmlFor="ss-notes"><Input id="ss-notes" name="notes" /></Field>
        </FormDialog>
      ) : null} />
      <PanelBody flush>
        {skills.length === 0 ? <SectionEmpty>No skills recorded.</SectionEmpty> : (
          <ul className="divide-y divide-line">
            {skills.map((s) => (
              <li key={s.skill_code} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-semibold text-strong">{s.skill?.name ?? s.skill_code}{s.certified ? <Badge tone="gold">Certified</Badge> : null}</span>
                  {s.notes ? <span className="block text-xs text-muted">{s.notes}</span> : null}
                </span>
                <span className="flex items-center gap-2">
                  <Level n={s.level} />
                  {canWrite ? <Button size="sm" variant="ghost" aria-label="Remove skill" loading={busy === s.skill_code} onClick={() => run(s.skill_code, () => api.delete(`${base(b)}/skills/${s.skill_code}`), "Skill removed")}><Trash2 className="h-3.5 w-3.5" /></Button> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Rates ───────── */

interface Rate { id: string; rate_kind: string; amount: number; currency: string; role_title: string | null; valid_from: string; valid_to: string | null; is_active: boolean }

export function RatesPanel({ b, rates, canWrite }: { b: Base; rates: Rate[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  return (
    <Panel>
      <PanelHeader title="Rates history" description="The most recent active rate valid on the assignment date is used for planned costs." actions={canWrite ? (
        <FormDialog
          trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add rate</Button>}
          title="New rate" size="sm" submitLabel="Add rate" success="Rate added"
          onSubmit={(fd) => api.post(`${base(b)}/rates`, { rateKind: opt(fd, "rateKind"), amount: opt(fd, "amount"), roleTitle: opt(fd, "roleTitle"), validFrom: opt(fd, "validFrom"), validTo: opt(fd, "validTo") })}
        >
          <Field label="Kind" htmlFor="rt-kind"><Select id="rt-kind" name="rateKind" defaultValue="DAILY">{RATE_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
          <Field label="Amount (TND)" required htmlFor="rt-amt"><Input id="rt-amt" name="amount" required inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" /></Field>
          <Field label="Role (optional)" htmlFor="rt-role"><Input id="rt-role" name="roleTitle" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valid from" htmlFor="rt-from"><Input id="rt-from" name="validFrom" type="date" /></Field>
            <Field label="Valid to" htmlFor="rt-to"><Input id="rt-to" name="validTo" type="date" /></Field>
          </div>
        </FormDialog>
      ) : null} />
      <PanelBody flush>
        {rates.length === 0 ? <SectionEmpty>No explicit rates — the person&apos;s default cost/rate applies.</SectionEmpty> : (
          <Table>
            <THead><tr><TH>Kind</TH><TH align="right">Amount</TH><TH>Role</TH><TH>Validity</TH><TH /></tr></THead>
            <TBody>
              {rates.map((r) => (
                <TR key={r.id}>
                  <TD>{humanize(r.rate_kind)}</TD>
                  <TD align="right" className="num">{money(r.amount, r.currency)}</TD>
                  <TD className="text-xs">{r.role_title ?? "—"}</TD>
                  <TD className="num text-xs text-muted">{date(r.valid_from)} → {r.valid_to ? date(r.valid_to) : "open"}</TD>
                  <TD align="right">
                    <span className="inline-flex items-center gap-1">
                      {r.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>}
                      {canWrite ? <>
                        <Button size="sm" variant="ghost" loading={busy === `t-${r.id}`} onClick={() => run(`t-${r.id}`, () => api.patch(`${base(b)}/rates/${r.id}`, { isActive: !r.is_active }), r.is_active ? "Rate deactivated" : "Rate activated")}>{r.is_active ? "Deactivate" : "Activate"}</Button>
                        <Button size="sm" variant="ghost" aria-label="Delete rate" loading={busy === `d-${r.id}`} onClick={() => confirm("Delete this rate?") && run(`d-${r.id}`, () => api.delete(`${base(b)}/rates/${r.id}`), "Rate deleted")}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </> : null}
                    </span>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Availability ───────── */

interface Availability { id: string; kind: string; notes: string | null; range: Range | null }

function AvailabilityFields({ a }: { a?: Availability }) {
  return (
    <>
      <Field label="Kind" htmlFor="av-kind"><Select id="av-kind" name="kind" defaultValue={a?.kind ?? "LEAVE"}>{AVAILABILITY_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="From" required htmlFor="av-from"><Input id="av-from" name="startsAt" type="datetime-local" required defaultValue={toLocalInput(a?.range?.start)} /></Field>
        <Field label="To" required htmlFor="av-to"><Input id="av-to" name="endsAt" type="datetime-local" required defaultValue={toLocalInput(a?.range?.end)} /></Field>
      </div>
      <Field label="Notes" htmlFor="av-notes"><Input id="av-notes" name="notes" defaultValue={a?.notes ?? ""} /></Field>
    </>
  );
}

export function AvailabilityPanel({ b, periods, canWrite }: { b: Base; periods: Availability[]; canWrite: boolean }) {
  const { busy, run } = useOpsAction();
  const body = (fd: FormData) => ({ kind: opt(fd, "kind"), startsAt: fromLocalInput(opt(fd, "startsAt")), endsAt: fromLocalInput(opt(fd, "endsAt")), notes: optNull(fd, "notes") });
  return (
    <Panel>
      <PanelHeader title="Availability" description="Leave, sickness, training and unavailability block new assignments." actions={canWrite ? (
        <FormDialog trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add period</Button>} title="New availability period" size="sm" submitLabel="Add" success="Period added"
          onSubmit={(fd) => api.post(`${base(b)}/availability`, body(fd))}>
          <AvailabilityFields />
        </FormDialog>
      ) : null} />
      <PanelBody flush>
        {periods.length === 0 ? <SectionEmpty>No periods recorded — available by default.</SectionEmpty> : (
          <ul className="divide-y divide-line">
            {periods.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                <span className="min-w-0">
                  <span className="flex items-center gap-2"><Badge tone={a.kind === "AVAILABLE" ? "success" : "danger"}>{humanize(a.kind)}</Badge><span className="num text-xs">{a.range ? `${dateTime(a.range.start)} → ${dateTime(a.range.end)}` : "—"}</span></span>
                  {a.notes ? <span className="block text-xs text-muted">{a.notes}</span> : null}
                </span>
                {canWrite ? (
                  <span className="flex gap-1">
                    <FormDialog trigger={<Button size="sm" variant="ghost" aria-label="Edit period"><Pencil className="h-3.5 w-3.5" /></Button>} title="Edit period" size="sm" success="Period updated"
                      onSubmit={(fd) => api.patch(`${base(b)}/availability/${a.id}`, body(fd))}>
                      <AvailabilityFields a={a} />
                    </FormDialog>
                    <Button size="sm" variant="ghost" aria-label="Delete period" loading={busy === a.id} onClick={() => confirm("Delete this period?") && run(a.id, () => api.delete(`${base(b)}/availability/${a.id}`), "Period deleted")}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Assignments ───────── */

export interface AssignmentItem {
  id: string; role_title: string; status: string; rate_kind: string | null; rate_amount: number | null; planned_cost: number; actual_cost: number; notes: string | null; range: Range | null;
  project: { id: string; project_number: string; title: string } | null; order: { id: string; order_number: string } | null;
}

export function TargetLink({ project, order }: { project: AssignmentItem["project"]; order: AssignmentItem["order"] }) {
  if (project) return <Link href={`/events/projects/${project.id}`} className="text-voltage-600 hover:underline">{project.project_number} · {project.title}</Link>;
  if (order) return <Link href={`/rental/orders/${order.id}`} className="text-voltage-600 hover:underline">{order.order_number}</Link>;
  return <span className="text-neutral-400">—</span>;
}

export function AssignmentsPanel({ assignments, canWrite, assignAction }: { assignments: AssignmentItem[]; canWrite: boolean; assignAction?: React.ReactNode }) {
  const { busy, run } = useOpsAction();
  const set = (a: AssignmentItem, status: string, msg: string) => run(`${a.id}-${status}`, () => api.patch(`/api/v1/workforce/assignments/${a.id}`, { status }), msg);
  return (
    <Panel>
      <PanelHeader title="Assignments" actions={assignAction} />
      <PanelBody flush>
        {assignments.length === 0 ? <SectionEmpty>No assignments yet.</SectionEmpty> : (
          <Table>
            <THead><tr><TH>Role / for</TH><TH>Period</TH><TH>Rate</TH><TH align="right">Planned</TH><TH align="right">Actual</TH><TH>Status</TH>{canWrite ? <TH /> : null}</tr></THead>
            <TBody>
              {assignments.map((a) => (
                <TR key={a.id}>
                  <TD><span className="block font-semibold text-strong">{a.role_title}</span><span className="block text-xs"><TargetLink project={a.project} order={a.order} /></span></TD>
                  <TD className="num text-xs">{a.range ? <>{dateTime(a.range.start)}<br />{dateTime(a.range.end)}</> : "—"}</TD>
                  <TD className="text-xs">{a.rate_amount != null ? `${money(a.rate_amount)} / ${humanize(a.rate_kind ?? "DAILY").toLowerCase()}` : "—"}</TD>
                  <TD align="right" className="num">{money(a.planned_cost)}</TD>
                  <TD align="right" className="num">{money(a.actual_cost)}</TD>
                  <TD><Badge tone={statusTone(a.status)}>{humanize(a.status)}</Badge></TD>
                  {canWrite ? (
                    <TD align="right">
                      <span className="inline-flex gap-1">
                        {a.status === "PLANNED" ? <Button size="sm" variant="secondary" loading={busy === `${a.id}-CONFIRMED`} onClick={() => set(a, "CONFIRMED", "Assignment confirmed")}>Confirm</Button> : null}
                        {a.status === "CONFIRMED" ? <Button size="sm" variant="secondary" loading={busy === `${a.id}-COMPLETED`} onClick={() => set(a, "COMPLETED", "Assignment completed")}>Complete</Button> : null}
                        {a.status === "PLANNED" || a.status === "CONFIRMED" ? <Button size="sm" variant="ghost" loading={busy === `${a.id}-CANCELLED`} onClick={() => confirm("Cancel this assignment?") && set(a, "CANCELLED", "Assignment cancelled")}>Cancel</Button> : null}
                      </span>
                    </TD>
                  ) : null}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}

/* ───────── Timesheets ───────── */

interface Timesheet {
  id: string; work_date: string; hours: number; rate_amount: number; cost: number; status: string; description: string | null; rejection_reason: string | null;
  assignment: { id: string; role_title: string } | null; project: { id: string; project_number: string; title: string } | null; order: { id: string; order_number: string } | null;
}

export function TimesheetsPanel({ staffType, staffId, timesheets, assignments, canWrite, canApprove }: {
  staffType: "EMPLOYEE" | "FREELANCER"; staffId: string; timesheets: Timesheet[]; assignments: AssignmentItem[]; canWrite: boolean; canApprove: boolean;
}) {
  const { busy, run } = useOpsAction();
  const [selected, setSelected] = useState<string[]>([]);
  const submitted = timesheets.filter((t) => t.status === "SUBMITTED");
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const approve = async (ids: string[]) => {
    const r = await run("approve", () => api.post<{ data: { approved: number } }>("/api/v1/workforce/timesheets/approve", { ids }), "Timesheets approved");
    if (r) { setSelected([]); }
  };
  const reject = (t: Timesheet) => {
    const reason = prompt("Reason for rejection");
    if (!reason?.trim()) return;
    void run(`rej-${t.id}`, () => api.patch(`/api/v1/workforce/timesheets/${t.id}`, { status: "REJECTED", rejectionReason: reason.trim() }), "Timesheet rejected");
  };
  const totalHours = timesheets.filter((t) => t.status === "APPROVED").reduce((s, t) => s + Number(t.hours), 0);
  return (
    <Panel>
      <PanelHeader
        title="Timesheets"
        description={`${totalHours.toFixed(2)} approved hours in the last 100 entries. Approval rolls cost into the assignment and the project.`}
        actions={<span className="flex gap-2">
          {canApprove && submitted.length ? <Button size="sm" variant="primary" loading={busy === "approve"} disabled={!selected.length} onClick={() => approve(selected)} leftIcon={<Check className="h-3.5 w-3.5" />}>Approve selected ({selected.length})</Button> : null}
          {canWrite ? (
            <FormDialog trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Log hours</Button>} title="Log hours" size="md" submitLabel="Save" success="Hours recorded"
              onSubmit={(fd) => api.post("/api/v1/workforce/timesheets", {
                staffType, staffId, assignmentId: opt(fd, "assignmentId"), workDate: opt(fd, "workDate"), hours: Number(opt(fd, "hours")), rateAmount: opt(fd, "rateAmount"), description: opt(fd, "description"), submit: checked(fd, "submit"),
              })}>
              <Field label="Assignment" htmlFor="ts-asg" hint="Links the cost to the project or rental order.">
                <Select id="ts-asg" name="assignmentId" defaultValue={assignments.find((a) => a.status !== "CANCELLED")?.id ?? ""}>
                  <option value="">No assignment</option>
                  {assignments.filter((a) => a.status !== "CANCELLED").map((a) => <option key={a.id} value={a.id}>{a.role_title} — {a.project?.project_number ?? a.order?.order_number ?? ""} ({a.range ? date(a.range.start) : ""})</option>)}
                </Select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Date" required htmlFor="ts-date"><Input id="ts-date" name="workDate" type="date" required /></Field>
                <Field label="Hours" required htmlFor="ts-hours"><Input id="ts-hours" name="hours" type="number" step="0.25" min="0.25" max="24" required /></Field>
                <Field label="Hourly rate" htmlFor="ts-rate" hint="Empty = assignment / default rate"><Input id="ts-rate" name="rateAmount" inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" /></Field>
              </div>
              <Field label="Description" htmlFor="ts-desc"><Textarea id="ts-desc" name="description" rows={2} /></Field>
              <Checkbox name="submit" defaultChecked label="Submit for approval now" />
            </FormDialog>
          ) : null}
        </span>}
      />
      <PanelBody flush>
        {timesheets.length === 0 ? <SectionEmpty>No timesheets yet.</SectionEmpty> : (
          <Table>
            <THead><tr>{canApprove ? <TH style={{ width: 36 }} /> : null}<TH>Date</TH><TH>For</TH><TH align="right">Hours</TH><TH align="right">Rate</TH><TH align="right">Cost</TH><TH>Status</TH><TH /></tr></THead>
            <TBody>
              {timesheets.map((t) => (
                <TR key={t.id}>
                  {canApprove ? <TD>{t.status === "SUBMITTED" ? <input type="checkbox" aria-label="Select timesheet" checked={selected.includes(t.id)} onChange={() => toggle(t.id)} /> : null}</TD> : null}
                  <TD className="num text-xs">{date(t.work_date)}</TD>
                  <TD className="text-xs"><span className="block">{t.assignment?.role_title ?? "—"}</span><TargetLink project={t.project} order={t.order} />{t.description ? <span className="block text-muted">{t.description}</span> : null}</TD>
                  <TD align="right" className="num">{Number(t.hours).toFixed(2)}</TD>
                  <TD align="right" className="num text-xs">{money(t.rate_amount)}</TD>
                  <TD align="right" className="num">{money(t.cost)}</TD>
                  <TD><Badge tone={statusTone(t.status)}>{humanize(t.status)}</Badge>{t.rejection_reason ? <span className="block text-[11px] text-danger-500">{t.rejection_reason}</span> : null}</TD>
                  <TD align="right">
                    <span className="inline-flex gap-1">
                      {canWrite && (t.status === "DRAFT" || t.status === "REJECTED") ? <Button size="sm" variant="secondary" loading={busy === `sub-${t.id}`} leftIcon={<Send className="h-3.5 w-3.5" />} onClick={() => run(`sub-${t.id}`, () => api.patch(`/api/v1/workforce/timesheets/${t.id}`, { status: "SUBMITTED" }), "Timesheet submitted")}>Submit</Button> : null}
                      {canApprove && t.status === "SUBMITTED" ? <>
                        <Button size="sm" variant="secondary" loading={busy === "approve"} leftIcon={<Check className="h-3.5 w-3.5" />} onClick={() => approve([t.id])}>Approve</Button>
                        <Button size="sm" variant="ghost" loading={busy === `rej-${t.id}`} leftIcon={<X className="h-3.5 w-3.5" />} onClick={() => reject(t)}>Reject</Button>
                      </> : null}
                    </span>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}
