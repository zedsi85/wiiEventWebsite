"use client";

import { RelativeTime } from "@/components/relative-time";
import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Circle, Clock, MapPin, Phone, Play, Plus, RefreshCw, ShieldAlert, SkipForward, Truck } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, Field, Input, Select, Textarea, cn, statusTone } from "@wiievent/ui";
import { INCIDENT_SEVERITIES, humanize } from "@wiievent/shared/enums";
import { events } from "@wiievent/validation";
import { api } from "@/lib/api-client";
import { dateTime } from "@/lib/format";
import { localInputToIso, parseRange, progress } from "@/components/events/lib";
import { ProgressBar, opt, useMutate, type PersonOption } from "@/components/events/ui";

interface Timeline { id: string; kind: string; title: string; starts_at: string; ends_at: string | null; status: string; responsible_id: string | null; notes: string | null }
interface ChecklistItem { id: string; label: string; is_done: boolean; done_by: string | null; done_at: string | null; notes: string | null }
interface Checklist { id: string; kind: string; title: string; event_checklist_items: ChecklistItem[] }
interface Incident { id: string; severity: string; status: string; title: string; description: string | null; occurred_at: string; reported_by: string | null; resolution: string | null; resolved_at: string | null }
interface Board {
  project: { id: string; project_number: string; title: string; status: string; starts_at: string | null; ends_at: string | null; setup_starts_at: string | null; dismantle_ends_at: string | null; venue_name: string | null; city: string | null;
    customer: { display_name: string; phone: string | null } | null; event_project_contacts: { id: string; name: string; role: string; phone: string | null; email: string | null; is_emergency: boolean; notes: string | null }[] };
  timeline: Timeline[]; checklists: Checklist[]; incidents: Incident[];
  requirements: {
    equipment: { id: string; quantity: number; status: string; equipment: { name: string; sku: string } | null }[];
    staff: { id: string; role_title: string; headcount: number; status: string }[];
    assignments: { id: string; staff_type: string; staff_id: string; staff_requirement_id: string | null; role_title: string; period: string; status: string }[];
  };
  deliveries: { id: string; delivery_number: string; kind: string; status: string; scheduled_window: string; contact_name: string | null; contact_phone: string | null; notes: string | null; vehicle: { name: string; plate_number: string } | null }[];
  staff: { id: string; staff_type: string; display_name: string; phone: string | null; title: string | null }[];
  eventDayTasks: { id: string; title: string; status: string; assignee_id: string | null; due_at: string | null; priority: string }[];
}

const SECTIONS = [["timeline", "Timeline"], ["checklists", "Checklists"], ["crew", "Crew"], ["equipment", "Equipment"], ["deliveries", "Deliveries"], ["incidents", "Incidents"], ["contacts", "Contacts"]] as const;

export function ExecutionScreen({ board, pm, people, actorId, canExecute, canWriteTasks }: { board: Board; pm: { name: string; phone: string | null; email: string } | null; people: PersonOption[]; actorId: string; canExecute: boolean; canWriteTasks: boolean }) {
  const { busy, run, router } = useMutate();
  const [pending, setPending] = useState<string | null>(null);
  const [incidentOpen, setIncidentOpen] = useState(false);
  const [resolving, setResolving] = useState<Incident | null>(null);
  const p = board.project;
  const name = (id: string | null) => (id ? people.find((x) => x.id === id)?.full_name ?? "—" : "—");
  const act = async (key: string, fn: () => Promise<unknown>, msg?: string) => { setPending(key); await run(fn, msg); setPending(null); };

  const items = board.checklists.flatMap((c) => c.event_checklist_items);
  const doneItems = items.filter((i) => i.is_done).length;
  const tlDone = board.timeline.filter((t) => t.status === "DONE" || t.status === "SKIPPED").length;
  const crewNeeded = board.requirements.staff.reduce((s, r) => s + r.headcount, 0);
  const crewConfirmed = board.requirements.assignments.filter((a) => a.status === "CONFIRMED" || a.status === "COMPLETED").length;
  const eqReady = board.requirements.equipment.filter((e) => e.status !== "REQUIRED" && e.status !== "CANCELLED").length;
  const openIncidents = board.incidents.filter((i) => i.status !== "RESOLVED");
  const emergency = p.event_project_contacts.filter((c) => c.is_emergency);
  const nowItem = board.timeline.find((t) => t.status === "IN_PROGRESS") ?? board.timeline.find((t) => t.status === "PLANNED");
  const staffName = (a: Board["requirements"]["assignments"][number]) => board.staff.find((s) => s.id === a.staff_id);

  return (
    <div className="mx-auto max-w-3xl pb-24">
      {/* Header */}
      <header className="sticky top-0 z-20 -mx-4 mb-4 border-b border-line bg-page/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:rounded-[20px] md:border md:bg-card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/events/projects/${p.id}`} className="font-mono text-[11px] text-muted hover:text-strong">{p.project_number} · project →</Link>
            <h1 className="truncate font-display text-xl font-extrabold uppercase leading-tight tracking-[-0.02em] text-strong">{p.title}</h1>
            <p className="flex items-center gap-1 text-xs text-muted"><MapPin className="h-3 w-3" />{[p.venue_name, p.city].filter(Boolean).join(", ") || "Venue TBC"} · {dateTime(p.starts_at)}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <Badge tone={statusTone(p.status)} dot={p.status === "EVENT_LIVE"}>{humanize(p.status)}</Badge>
            <button type="button" onClick={() => router.refresh()} className="grid h-11 w-11 place-items-center rounded-full border border-line bg-card" aria-label="Refresh"><RefreshCw className={cn("h-4 w-4", busy && "animate-spin")} /></button>
          </div>
        </div>
        {pm?.phone ? (
          <a href={`tel:${pm.phone}`} className="mt-3 flex h-12 items-center justify-center gap-2 rounded-full bg-ink-900 text-sm font-semibold text-neutral-100"><Phone className="h-4 w-4" />Call PM — {pm.name}</a>
        ) : pm ? <p className="mt-2 text-xs text-muted">PM: {pm.name} ({pm.email}) — no phone on file</p> : null}
        <nav className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto pb-1" aria-label="Sections">
          {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="shrink-0 rounded-full bg-sunken px-3.5 py-2 text-xs font-semibold text-strong">{label}{id === "incidents" && openIncidents.length ? ` (${openIncidents.length})` : ""}</a>)}
        </nav>
      </header>

      {/* Progress */}
      <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Timeline" value={`${tlDone}/${board.timeline.length}`} pct={progress(tlDone, board.timeline.length)} />
        <Kpi label="Checklists" value={`${doneItems}/${items.length}`} pct={progress(doneItems, items.length)} />
        <Kpi label="Crew confirmed" value={`${crewConfirmed}/${crewNeeded || board.requirements.assignments.length}`} pct={progress(crewConfirmed, crewNeeded || board.requirements.assignments.length)} />
        <Kpi label="Equipment ready" value={`${eqReady}/${board.requirements.equipment.length}`} pct={progress(eqReady, board.requirements.equipment.length)} />
      </section>
      {openIncidents.length ? (
        <a href="#incidents" className="mb-5 flex items-center gap-2 rounded-[16px] border border-danger-500/30 bg-danger-050 px-4 py-3 text-sm font-semibold text-danger-500"><AlertTriangle className="h-4 w-4" />{openIncidents.length} open incident(s) — {openIncidents[0]!.title}</a>
      ) : null}
      {nowItem ? <p className="mb-5 rounded-[16px] bg-voltage-050 px-4 py-3 text-sm text-strong"><Clock className="mr-1 inline h-4 w-4 text-voltage-600" />{nowItem.status === "IN_PROGRESS" ? "Now" : "Next"}: <b>{nowItem.title}</b> · {dateTime(nowItem.starts_at)}</p> : null}

      {/* Timeline */}
      <Section id="timeline" title="Timeline" action={canExecute ? <TimelineAdd projectId={p.id} /> : null}>
        {board.timeline.length === 0 ? <Empty>No timeline entries yet.</Empty> : (
          <ol className="space-y-2">
            {board.timeline.map((t) => (
              <li key={t.id} className={cn("rounded-[16px] border border-line bg-card p-3", t.status === "IN_PROGRESS" && "border-voltage-500 shadow-[0_0_0_3px_var(--voltage-050)]", (t.status === "DONE" || t.status === "SKIPPED") && "opacity-70")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-strong">{t.title}</p>
                    <p className="text-xs text-muted num">{dateTime(t.starts_at)}{t.ends_at ? ` → ${dateTime(t.ends_at)}` : ""} · {humanize(t.kind)}{t.responsible_id ? ` · ${name(t.responsible_id)}` : ""}</p>
                    {t.notes ? <p className="mt-1 text-xs text-body">{t.notes}</p> : null}
                  </div>
                  <Badge tone={statusTone(t.status)}>{humanize(t.status)}</Badge>
                </div>
                {canExecute ? (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <BigButton active={t.status === "IN_PROGRESS"} loading={pending === `tl-${t.id}-IN_PROGRESS`} icon={<Play className="h-4 w-4" />} onClick={() => act(`tl-${t.id}-IN_PROGRESS`, () => api.patch(`/api/v1/production/timeline/${t.id}`, { status: "IN_PROGRESS" }))}>Start</BigButton>
                    <BigButton active={t.status === "DONE"} loading={pending === `tl-${t.id}-DONE`} icon={<Check className="h-4 w-4" />} onClick={() => act(`tl-${t.id}-DONE`, () => api.patch(`/api/v1/production/timeline/${t.id}`, { status: "DONE" }))}>Done</BigButton>
                    <BigButton active={t.status === "SKIPPED"} loading={pending === `tl-${t.id}-SKIPPED`} icon={<SkipForward className="h-4 w-4" />} onClick={() => act(`tl-${t.id}-SKIPPED`, () => api.patch(`/api/v1/production/timeline/${t.id}`, { status: t.status === "SKIPPED" ? "PLANNED" : "SKIPPED" }))}>{t.status === "SKIPPED" ? "Unskip" : "Skip"}</BigButton>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        )}
        {board.eventDayTasks.length ? (
          <div className="mt-4">
            <p className="eyebrow mb-2">Event-day tasks</p>
            <ul className="space-y-2">
              {board.eventDayTasks.map((t) => {
                const can = canWriteTasks || t.assignee_id === actorId;
                const done = t.status === "DONE";
                return (
                  <li key={t.id}>
                    <button type="button" disabled={!can || pending === `task-${t.id}`} onClick={() => act(`task-${t.id}`, () => api.patch(`/api/v1/tasks/${t.id}`, { status: done ? "IN_PROGRESS" : "DONE" }))}
                      className="flex min-h-14 w-full items-center gap-3 rounded-[16px] border border-line bg-card px-4 py-3 text-left disabled:cursor-not-allowed">
                      {done ? <CheckCircle2 className="h-6 w-6 shrink-0 text-[#1E8A5B]" /> : <Circle className="h-6 w-6 shrink-0 text-neutral-400" />}
                      <span className="min-w-0"><span className={cn("block text-sm font-semibold", done ? "text-muted line-through" : "text-strong")}>{t.title}</span><span className="block text-xs text-muted">{name(t.assignee_id)} · {dateTime(t.due_at)}</span></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Section>

      {/* Checklists */}
      <Section id="checklists" title="Checklists">
        {board.checklists.length === 0 ? <Empty>No checklists.</Empty> : board.checklists.map((c) => {
          const d = c.event_checklist_items.filter((i) => i.is_done).length;
          return (
            <div key={c.id} className="mb-4">
              <div className="mb-2"><ProgressBar value={progress(d, c.event_checklist_items.length)} label={<span className="font-semibold text-strong">{c.title} · {d}/{c.event_checklist_items.length}</span>} /></div>
              <ul className="space-y-2">
                {c.event_checklist_items.map((i) => (
                  <li key={i.id}>
                    <button type="button" disabled={!canExecute || pending === `ck-${i.id}`} aria-pressed={i.is_done}
                      onClick={() => act(`ck-${i.id}`, () => api.patch(`/api/v1/production/checklists/${c.id}/items/${i.id}`, { isDone: !i.is_done }))}
                      className={cn("flex min-h-14 w-full items-center gap-3 rounded-[16px] border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed", i.is_done ? "border-success-500/30 bg-success-050" : "border-line bg-card")}>
                      {i.is_done ? <CheckCircle2 className="h-6 w-6 shrink-0 text-[#1E8A5B]" /> : <Circle className="h-6 w-6 shrink-0 text-neutral-400" />}
                      <span className="min-w-0">
                        <span className={cn("block text-sm font-semibold", i.is_done ? "text-muted line-through" : "text-strong")}>{i.label}</span>
                        {i.is_done ? <span className="block text-[11px] text-muted">{name(i.done_by)} · <RelativeTime value={i.done_at} /></span> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {canExecute ? <ChecklistAdd checklistId={c.id} /> : null}
            </div>
          );
        })}
      </Section>

      {/* Crew */}
      <Section id="crew" title="Crew">
        {board.requirements.assignments.length === 0 ? <Empty>No crew assigned yet.</Empty> : (
          <ul className="space-y-2">
            {board.requirements.assignments.map((a) => {
              const s = staffName(a); const r = parseRange(a.period);
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 rounded-[16px] border border-line bg-card px-4 py-3">
                  <div className="min-w-0"><p className="text-sm font-semibold text-strong">{s?.display_name ?? humanize(a.staff_type)}</p><p className="text-xs text-muted">{a.role_title} · <span className="num">{dateTime(r.start)} → {dateTime(r.end)}</span></p></div>
                  <div className="flex items-center gap-2"><Badge tone={statusTone(a.status)}>{humanize(a.status)}</Badge>{s?.phone ? <CallButton phone={s.phone} label={s.display_name} /> : null}</div>
                </li>
              );
            })}
          </ul>
        )}
        {board.requirements.staff.some((r) => r.status === "REQUIRED" || r.status === "RESERVED") ? (
          <p className="mt-2 text-xs text-danger-500">Open crew requirements: {board.requirements.staff.filter((r) => r.status === "REQUIRED" || r.status === "RESERVED").map((r) => r.role_title).join(", ")}</p>
        ) : null}
      </Section>

      {/* Equipment */}
      <Section id="equipment" title="Equipment">
        {board.requirements.equipment.length === 0 ? <Empty>No equipment requirements.</Empty> : (
          <ul className="space-y-2">
            {board.requirements.equipment.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 rounded-[16px] border border-line bg-card px-4 py-3">
                <div className="min-w-0"><p className="text-sm font-semibold text-strong"><span className="num">{e.quantity} ×</span> {e.equipment?.name ?? "—"}</p><p className="font-mono text-[11px] text-muted">{e.equipment?.sku}</p></div>
                <Badge tone={statusTone(e.status)}>{humanize(e.status)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Deliveries */}
      <Section id="deliveries" title="Deliveries">
        {board.deliveries.length === 0 ? <Empty>No deliveries planned for this project.</Empty> : (
          <ul className="space-y-2">
            {board.deliveries.map((d) => { const w = parseRange(d.scheduled_window); return (
              <li key={d.id} className="rounded-[16px] border border-line bg-card px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="flex items-center gap-1.5 text-sm font-semibold text-strong"><Truck className="h-4 w-4" />{d.delivery_number} · {humanize(d.kind)}</p><p className="text-xs text-muted num">{dateTime(w.start)} → {dateTime(w.end)}{d.vehicle ? ` · ${d.vehicle.name} (${d.vehicle.plate_number})` : ""}</p>{d.contact_name ? <p className="text-xs text-muted">{d.contact_name}</p> : null}</div>
                  <div className="flex items-center gap-2"><Badge tone={statusTone(d.status)}>{humanize(d.status)}</Badge>{d.contact_phone ? <CallButton phone={d.contact_phone} label={d.contact_name ?? "driver"} /> : null}</div>
                </div>
              </li>
            ); })}
          </ul>
        )}
      </Section>

      {/* Incidents */}
      <Section id="incidents" title="Incidents" action={canExecute ? <Button variant="danger" size="lg" leftIcon={<AlertTriangle className="h-4 w-4" />} onClick={() => setIncidentOpen(true)}>Report</Button> : null}>
        {board.incidents.length === 0 ? <Empty>No incidents reported.</Empty> : (
          <ul className="space-y-2">
            {board.incidents.map((i) => (
              <li key={i.id} className={cn("rounded-[16px] border bg-card px-4 py-3", i.status !== "RESOLVED" ? "border-danger-500/40" : "border-line opacity-75")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="text-sm font-bold text-strong">{i.title}</p><p className="text-xs text-muted">{humanize(i.severity)} · <RelativeTime value={i.occurred_at} /> · {name(i.reported_by)}</p>{i.description ? <p className="mt-1 text-xs">{i.description}</p> : null}{i.resolution ? <p className="mt-1 text-xs text-[#1E8A5B]">Resolved: {i.resolution}</p> : null}</div>
                  <Badge tone={i.severity === "CRITICAL" || i.severity === "HIGH" ? "danger" : statusTone(i.status)}>{humanize(i.status)}</Badge>
                </div>
                {canExecute && i.status !== "RESOLVED" ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {i.status === "OPEN" ? <BigButton loading={pending === `inc-${i.id}`} icon={<Play className="h-4 w-4" />} onClick={() => act(`inc-${i.id}`, () => api.patch(`/api/v1/production/incidents/${i.id}`, { status: "IN_PROGRESS" }))}>Handling</BigButton> : <span />}
                    <BigButton icon={<Check className="h-4 w-4" />} onClick={() => setResolving(i)}>Resolve</BigButton>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* Contacts */}
      <Section id="contacts" title="Emergency & key contacts">
        <ul className="space-y-2">
          {pm ? <ContactRow name={`${pm.name} (project manager)`} role="PM" phone={pm.phone} emergency={false} /> : null}
          {emergency.map((c) => <ContactRow key={c.id} name={c.name} role={humanize(c.role)} phone={c.phone} emergency notes={c.notes} />)}
          {p.event_project_contacts.filter((c) => !c.is_emergency).map((c) => <ContactRow key={c.id} name={c.name} role={humanize(c.role)} phone={c.phone} emergency={false} notes={c.notes} />)}
          {p.customer?.phone ? <ContactRow name={p.customer.display_name} role="Customer" phone={p.customer.phone} emergency={false} /> : null}
        </ul>
        {!emergency.length ? <p className="mt-2 text-xs text-danger-500">No emergency contact recorded — add one on the project overview.</p> : null}
      </Section>

      <IncidentDialog projectId={p.id} open={incidentOpen} onOpenChange={setIncidentOpen} />
      {resolving ? <ResolveDialog incident={resolving} onClose={() => setResolving(null)} /> : null}
    </div>
  );
}

function Kpi({ label, value, pct }: { label: string; value: string; pct: number }) {
  return (
    <div className="rounded-[16px] border border-line bg-card px-3 py-3">
      <p className="eyebrow">{label}</p>
      <p className="num mt-1 text-xl font-extrabold text-strong">{value}</p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-150"><div className="h-full rounded-full bg-voltage-500" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function Section({ id, title, action, children }: { id: string; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-7 scroll-mt-48">
      <div className="mb-2 flex items-center justify-between gap-2"><h2 className="font-display text-base font-extrabold uppercase tracking-[-0.01em] text-strong">{title}</h2>{action}</div>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-[16px] border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>;

function BigButton({ children, icon, onClick, active, loading }: { children: React.ReactNode; icon: React.ReactNode; onClick: () => void; active?: boolean; loading?: boolean }) {
  return <Button size="lg" variant={active ? "primary" : "secondary"} className="h-12 w-full px-2" leftIcon={icon} loading={loading} onClick={onClick}>{children}</Button>;
}

function CallButton({ phone, label }: { phone: string; label: string }) {
  return <a href={`tel:${phone}`} aria-label={`Call ${label}`} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink-900 text-neutral-100"><Phone className="h-5 w-5" /></a>;
}

function ContactRow({ name, role, phone, emergency, notes }: { name: string; role: string; phone: string | null; emergency: boolean; notes?: string | null }) {
  return (
    <li className={cn("flex items-center justify-between gap-3 rounded-[16px] border bg-card px-4 py-3", emergency ? "border-danger-500/40" : "border-line")}>
      <div className="min-w-0"><p className="flex items-center gap-1.5 text-sm font-semibold text-strong">{emergency ? <ShieldAlert className="h-4 w-4 text-danger-500" /> : null}{name}</p><p className="text-xs text-muted">{role}{phone ? ` · ${phone}` : ""}{notes ? ` · ${notes}` : ""}</p></div>
      {phone ? <CallButton phone={phone} label={name} /> : null}
    </li>
  );
}

function IncidentDialog({ projectId, open, onOpenChange }: { projectId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { busy, run } = useMutate();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Report an incident">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const r = await run(() => api.post("/api/v1/production/incidents", { projectId, severity: fd.get("severity"), title: opt(fd.get("title")), description: opt(fd.get("description")) }), "Incident reported");
          if (r) onOpenChange(false);
        }}>
          <Field label="What happened?" required htmlFor="inc-title"><Input id="inc-title" name="title" required className="h-12" /></Field>
          <Field label="Severity" htmlFor="inc-sev"><Select id="inc-sev" name="severity" defaultValue="MEDIUM" className="h-12">{INCIDENT_SEVERITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
          <Field label="Details" htmlFor="inc-desc"><Textarea id="inc-desc" name="description" rows={3} /></Field>
          <Button type="submit" variant="danger" size="lg" className="h-12 w-full" loading={busy}>Report incident</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResolveDialog({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const { busy, run } = useMutate();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Resolve incident" description={incident.title}>
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const resolution = opt(new FormData(e.currentTarget).get("resolution"));
          const r = await run(() => api.patch(`/api/v1/production/incidents/${incident.id}`, { status: "RESOLVED", resolution: resolution ?? null }), "Incident resolved");
          if (r) onClose();
        }}>
          <Field label="Resolution" htmlFor="res-text"><Textarea id="res-text" name="resolution" rows={3} placeholder="What was done" /></Field>
          <Button type="submit" variant="primary" size="lg" className="h-12 w-full" loading={busy}>Mark resolved</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TimelineAdd({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const { busy, run } = useMutate();
  return (
    <>
      <Button variant="secondary" size="lg" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>Add</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Add timeline entry">
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const startsAt = localInputToIso(opt(fd.get("startsAt")));
            if (!startsAt) return;
            const r = await run(() => api.post("/api/v1/production/timeline", { projectId, kind: fd.get("kind"), title: opt(fd.get("title")), startsAt, endsAt: localInputToIso(opt(fd.get("endsAt"))), notes: opt(fd.get("notes")) }), "Entry added");
            if (r) setOpen(false);
          }}>
            <Field label="Title" required htmlFor="tl-title"><Input id="tl-title" name="title" required className="h-12" /></Field>
            <Field label="Kind" htmlFor="tl-kind"><Select id="tl-kind" name="kind" defaultValue="OTHER" className="h-12">{events.TIMELINE_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Starts" required htmlFor="tl-start"><Input id="tl-start" name="startsAt" type="datetime-local" required className="h-12" /></Field>
              <Field label="Ends" htmlFor="tl-end"><Input id="tl-end" name="endsAt" type="datetime-local" className="h-12" /></Field>
            </div>
            <Field label="Notes" htmlFor="tl-notes"><Textarea id="tl-notes" name="notes" rows={2} /></Field>
            <Button type="submit" variant="accent" size="lg" className="h-12 w-full" loading={busy}>Add entry</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ChecklistAdd({ checklistId }: { checklistId: string }) {
  const [label, setLabel] = useState("");
  const { busy, run } = useMutate();
  return (
    <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!label.trim()) return; const r = await run(() => api.post(`/api/v1/production/checklists/${checklistId}/items`, { label: label.trim() })); if (r) setLabel(""); }}>
      <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Add an item…" className="h-12" aria-label="New checklist item" />
      <Button type="submit" variant="secondary" size="lg" loading={busy} aria-label="Add item"><Plus className="h-4 w-4" /></Button>
    </form>
  );
}
