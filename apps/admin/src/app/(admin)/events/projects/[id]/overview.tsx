"use client";

import { RelativeTime } from "@/components/relative-time";
import Link from "next/link";
import { useState } from "react";
import { ChevronDown, Pencil, Phone, Plus, ShieldAlert, Trash2 } from "lucide-react";
import {
  Badge, Button, Checkbox, DescriptionList, Dialog, DialogContent, Field, Input, Menu, MenuContent, MenuItem, MenuTrigger, Panel, PanelBody, PanelHeader, Select, Textarea,
} from "@wiievent/ui";
import { humanize, type EventProjectStatus } from "@wiievent/shared/enums";
import { events } from "@wiievent/validation";
import { api } from "@/lib/api-client";
import { dateTime } from "@/lib/format";
import { needsReason } from "@/components/events/lib";
import { opt, useMutate } from "@/components/events/ui";

export function StatusActions({ projectId, next }: { projectId: string; next: EventProjectStatus[] }) {
  const { busy, run } = useMutate();
  const [reasonFor, setReasonFor] = useState<EventProjectStatus | null>(null);
  const [reason, setReason] = useState("");
  const move = (status: EventProjectStatus, r?: string) => run(() => api.post(`/api/v1/events/projects/${projectId}/transition`, { status, reason: r }), `Moved to ${humanize(status)}`);
  const forward = next.filter((s) => !needsReason(s));
  const terminal = next.filter(needsReason);
  return (
    <>
      <Menu>
        <MenuTrigger asChild><Button variant="primary" loading={busy} rightIcon={<ChevronDown className="h-4 w-4" />}>Move status</Button></MenuTrigger>
        <MenuContent>
          {forward.map((s) => <MenuItem key={s} onSelect={() => { if (confirm(`Move the project to ${humanize(s)}?`)) void move(s); }}>{humanize(s)}</MenuItem>)}
          {terminal.map((s) => <MenuItem key={s} destructive onSelect={() => { setReason(""); setReasonFor(s); }}>{s === "LOST" ? "Mark lost…" : "Cancel project…"}</MenuItem>)}
        </MenuContent>
      </Menu>
      <Dialog open={reasonFor !== null} onOpenChange={(o) => !o && setReasonFor(null)}>
        <DialogContent title={reasonFor === "LOST" ? "Mark project lost" : "Cancel project"} description="Reservations are released, open tasks and requirements are cancelled and the lead is marked lost.">
          <div className="space-y-4">
            <Field label="Reason" required htmlFor="tr-reason"><Textarea id="tr-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReasonFor(null)}>Back</Button>
              <Button variant="danger" loading={busy} disabled={!reason.trim()} onClick={async () => { const r = await move(reasonFor!, reason.trim()); if (r) setReasonFor(null); }}>Confirm</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface Contact { id: string; name: string; role: string; phone: string | null; email: string | null; is_emergency: boolean; notes: string | null }
interface Activity { id: number; type: string; message: string; created_at: string; author: string }
interface Details {
  customer: { id: string; name: string; number: string; email: string | null; phone: string | null } | null; pm: string; sales: string; eventType: string; attendees: number | null;
  setup: string | null; starts: string | null; ends: string | null; dismantle: string | null; venue: string | null; city: string | null; description: string | null; briefId: string | null; leadId: string | null; cancellation: string | null;
}

export function OverviewTab({ projectId, contacts, activity, internalNotes, riskNotes, canWrite, details }: { projectId: string; contacts: Contact[]; activity: Activity[]; internalNotes: string | null; riskNotes: string | null; canWrite: boolean; details: Details }) {
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_400px]">
      <div className="space-y-4">
        <Panel>
          <PanelHeader title="Details" />
          <PanelBody>
            <DescriptionList columns={3} items={[
              { label: "Customer", value: details.customer ? <Link className="text-voltage-600 hover:underline" href={`/customers/${details.customer.id}`}>{details.customer.name}</Link> : null },
              { label: "Project manager", value: details.pm }, { label: "Sales owner", value: details.sales },
              { label: "Setup", value: dateTime(details.setup) }, { label: "Event", value: details.starts ? `${dateTime(details.starts)} → ${dateTime(details.ends)}` : null }, { label: "Dismantling ends", value: dateTime(details.dismantle) },
              { label: "Venue", value: [details.venue, details.city].filter(Boolean).join(", ") || null }, { label: "Type", value: details.eventType }, { label: "Attendees", value: details.attendees },
              { label: "Brief", value: details.briefId ? <Link className="text-voltage-600 hover:underline" href={`/events/briefs/${details.briefId}`}>Open brief</Link> : null },
              { label: "Lead", value: details.leadId ? <Link className="text-voltage-600 hover:underline" href={`/customers/pipeline/${details.leadId}`}>Open lead</Link> : null },
              { label: "Customer contact", value: details.customer ? [details.customer.email, details.customer.phone].filter(Boolean).join(" · ") || null : null },
            ]} />
            {details.description ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{details.description}</p> : null}
            {details.cancellation ? <p className="mt-3 rounded-[14px] bg-danger-050 p-3 text-sm">Reason: {details.cancellation}</p> : null}
          </PanelBody>
        </Panel>
        <ContactsPanel projectId={projectId} contacts={contacts} canWrite={canWrite} />
        <NotesPanel projectId={projectId} internalNotes={internalNotes} riskNotes={riskNotes} canWrite={canWrite} />
      </div>
      <ActivityPanel projectId={projectId} activity={activity} />
    </div>
  );
}

function ContactDialog({ projectId, contact, open, onOpenChange }: { projectId: string; contact: Contact | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { busy, run } = useMutate();
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = { name: opt(fd.get("name")), role: fd.get("role"), phone: opt(fd.get("phone")) ?? (contact ? null : undefined), email: opt(fd.get("email")) ?? (contact ? null : undefined), isEmergency: fd.get("isEmergency") === "on", notes: opt(fd.get("notes")) ?? (contact ? null : undefined) };
    const r = await run(() => (contact ? api.patch(`/api/v1/events/projects/${projectId}/contacts/${contact.id}`, body) : api.post(`/api/v1/events/projects/${projectId}/contacts`, body)), contact ? "Contact updated" : "Contact added");
    if (r) onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={contact ? "Edit contact" : "New project contact"}>
        <form onSubmit={submit} className="space-y-4" key={contact?.id ?? "new"}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" required htmlFor="pc-name"><Input id="pc-name" name="name" required defaultValue={contact?.name ?? ""} /></Field>
            <Field label="Role" htmlFor="pc-role"><Select id="pc-role" name="role" defaultValue={contact?.role ?? "CLIENT"}>{events.CONTACT_ROLES.map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</Select></Field>
            <Field label="Phone" htmlFor="pc-phone"><Input id="pc-phone" name="phone" defaultValue={contact?.phone ?? ""} /></Field>
            <Field label="E-mail" htmlFor="pc-email"><Input id="pc-email" name="email" type="email" defaultValue={contact?.email ?? ""} /></Field>
            <Field label="Notes" htmlFor="pc-notes" className="sm:col-span-2"><Textarea id="pc-notes" name="notes" rows={2} defaultValue={contact?.notes ?? ""} /></Field>
          </div>
          <Checkbox name="isEmergency" defaultChecked={contact?.is_emergency ?? false} label="Emergency contact (shown on the event-day screen)" />
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ContactsPanel({ projectId, contacts, canWrite }: { projectId: string; contacts: Contact[]; canWrite: boolean }) {
  const [editing, setEditing] = useState<Contact | null>(null);
  const [open, setOpen] = useState(false);
  const { run } = useMutate();
  return (
    <Panel>
      <PanelHeader title="Contacts" description="Client, venue, suppliers, artists and emergency numbers." actions={canWrite ? <Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => { setEditing(null); setOpen(true); }}>Add contact</Button> : null} />
      <PanelBody flush>
        {contacts.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No project contacts yet.</p> : (
          <ul className="divide-y divide-line">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-strong">{c.name}<Badge tone="neutral">{humanize(c.role)}</Badge>{c.is_emergency ? <Badge tone="danger"><ShieldAlert className="h-3 w-3" />Emergency</Badge> : null}</p>
                  <p className="text-xs text-muted">{[c.phone, c.email, c.notes].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {c.phone ? <a href={`tel:${c.phone}`} className="grid h-9 w-9 place-items-center rounded-full hover:bg-neutral-150" aria-label={`Call ${c.name}`}><Phone className="h-4 w-4" /></a> : null}
                  {canWrite ? <>
                    <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => { setEditing(c); setOpen(true); }}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => { if (confirm(`Remove ${c.name}?`)) void run(() => api.delete(`/api/v1/events/projects/${projectId}/contacts/${c.id}`), "Contact removed"); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
      <ContactDialog projectId={projectId} contact={editing} open={open} onOpenChange={setOpen} />
    </Panel>
  );
}

function NotesPanel({ projectId, internalNotes, riskNotes, canWrite }: { projectId: string; internalNotes: string | null; riskNotes: string | null; canWrite: boolean }) {
  const [internal, setInternal] = useState(internalNotes ?? "");
  const [risk, setRisk] = useState(riskNotes ?? "");
  const { busy, run } = useMutate();
  const dirty = internal !== (internalNotes ?? "") || risk !== (riskNotes ?? "");
  return (
    <Panel>
      <PanelHeader title="Internal & risk notes" actions={canWrite ? <Button size="sm" variant="secondary" disabled={!dirty} loading={busy} onClick={() => run(() => api.patch(`/api/v1/events/projects/${projectId}`, { internalNotes: internal.trim() || null, riskNotes: risk.trim() || null }), "Notes saved")}>Save</Button> : null} />
      <PanelBody className="grid gap-4 sm:grid-cols-2">
        <Field label="Internal notes" htmlFor="pn-int"><Textarea id="pn-int" rows={4} value={internal} onChange={(e) => setInternal(e.target.value)} disabled={!canWrite} /></Field>
        <Field label="Risks" htmlFor="pn-risk" hint="Weather, access, power, permits, security…"><Textarea id="pn-risk" rows={4} value={risk} onChange={(e) => setRisk(e.target.value)} disabled={!canWrite} /></Field>
      </PanelBody>
    </Panel>
  );
}

function ActivityPanel({ projectId, activity }: { projectId: string; activity: Activity[] }) {
  const [note, setNote] = useState("");
  const { busy, run } = useMutate();
  return (
    <Panel>
      <PanelHeader title="Activity" />
      <PanelBody className="space-y-3">
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!note.trim()) return; const r = await run(() => api.post(`/api/v1/events/projects/${projectId}/activity`, { message: note.trim() }), "Note added"); if (r) setNote(""); }}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…" aria-label="Add a note" />
          <Button type="submit" variant="secondary" loading={busy}>Add</Button>
        </form>
        {activity.length === 0 ? <p className="text-sm text-muted">No activity yet.</p> : (
          <ol className="space-y-3">
            {activity.map((a) => (
              <li key={a.id} className="border-l-2 border-line pl-3">
                <p className="text-sm text-strong">{a.message}</p>
                <p className="text-[11px] text-muted"><span className="font-mono uppercase tracking-[0.1em]">{humanize(a.type)}</span> · {a.author} · <RelativeTime value={a.created_at} /></p>
              </li>
            ))}
          </ol>
        )}
      </PanelBody>
    </Panel>
  );
}
