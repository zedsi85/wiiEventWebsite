"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { EVENT_TYPES, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { isoToLocalInput, localInputToIso } from "@/components/events/lib";
import { CustomerPicker, PersonSelect, opt, type PersonOption } from "@/components/events/ui";

export interface ProjectDefaults {
  id?: string; title?: string; event_type?: string; description?: string | null; starts_at?: string | null; ends_at?: string | null; setup_starts_at?: string | null; dismantle_ends_at?: string | null;
  venue_name?: string | null; city?: string | null; expected_attendees?: number | null; project_manager_id?: string | null; sales_owner_id?: string | null; internal_notes?: string | null; risk_notes?: string | null;
  customer_id?: string; customer_label?: string;
}

function ProjectFields({ d, people }: { d: ProjectDefaults; people: PersonOption[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Title" required htmlFor="p-title" className="sm:col-span-2"><Input id="p-title" name="title" required defaultValue={d.title ?? ""} maxLength={200} /></Field>
      <Field label="Event type" htmlFor="p-type"><Select id="p-type" name="eventType" defaultValue={d.event_type ?? "CORPORATE"}>{EVENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
      <Field label="Expected attendees" htmlFor="p-att"><Input id="p-att" name="expectedAttendees" type="number" min={0} defaultValue={d.expected_attendees ?? ""} /></Field>
      <Field label="Setup starts" htmlFor="p-setup" hint="Africa/Tunis time"><Input id="p-setup" name="setupStartsAt" type="datetime-local" defaultValue={isoToLocalInput(d.setup_starts_at)} /></Field>
      <Field label="Event starts" htmlFor="p-start"><Input id="p-start" name="startsAt" type="datetime-local" defaultValue={isoToLocalInput(d.starts_at)} /></Field>
      <Field label="Event ends" htmlFor="p-end"><Input id="p-end" name="endsAt" type="datetime-local" defaultValue={isoToLocalInput(d.ends_at)} /></Field>
      <Field label="Dismantling ends" htmlFor="p-dism"><Input id="p-dism" name="dismantleEndsAt" type="datetime-local" defaultValue={isoToLocalInput(d.dismantle_ends_at)} /></Field>
      <Field label="Venue" htmlFor="p-venue"><Input id="p-venue" name="venueName" defaultValue={d.venue_name ?? ""} /></Field>
      <Field label="City" htmlFor="p-city"><Input id="p-city" name="city" defaultValue={d.city ?? "Tunis"} /></Field>
      <Field label="Project manager" htmlFor="p-pm"><PersonSelect id="p-pm" name="projectManagerId" people={people} defaultValue={d.project_manager_id} /></Field>
      <Field label="Sales owner" htmlFor="p-sales"><PersonSelect id="p-sales" name="salesOwnerId" people={people} defaultValue={d.sales_owner_id} /></Field>
      <Field label="Description" htmlFor="p-desc" className="sm:col-span-2"><Textarea id="p-desc" name="description" rows={2} defaultValue={d.description ?? ""} /></Field>
      <Field label="Internal notes" htmlFor="p-notes"><Textarea id="p-notes" name="internalNotes" rows={2} defaultValue={d.internal_notes ?? ""} /></Field>
      <Field label="Risk notes" htmlFor="p-risk"><Textarea id="p-risk" name="riskNotes" rows={2} defaultValue={d.risk_notes ?? ""} /></Field>
    </div>
  );
}

function payload(fd: FormData, nullify: boolean) {
  const nv = (v: string | undefined) => (nullify ? v ?? null : v);
  return {
    title: opt(fd.get("title")), eventType: fd.get("eventType"), expectedAttendees: opt(fd.get("expectedAttendees")) ?? (nullify ? null : undefined),
    setupStartsAt: nv(localInputToIso(opt(fd.get("setupStartsAt")))), startsAt: nv(localInputToIso(opt(fd.get("startsAt")))), endsAt: nv(localInputToIso(opt(fd.get("endsAt")))),
    dismantleEndsAt: nv(localInputToIso(opt(fd.get("dismantleEndsAt")))), venueName: nv(opt(fd.get("venueName"))), city: nv(opt(fd.get("city"))),
    projectManagerId: nv(opt(fd.get("projectManagerId"))), salesOwnerId: nv(opt(fd.get("salesOwnerId"))), description: nv(opt(fd.get("description"))),
    internalNotes: nv(opt(fd.get("internalNotes"))), riskNotes: nv(opt(fd.get("riskNotes"))),
  };
}

export function CreateProjectButton({ people }: { people: PersonOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!customerId) { setError("Pick a customer"); return; }
    setBusy(true); setError(null);
    try {
      const res = await api.post<{ data: { id: string } }>("/api/v1/events/projects", { customerId, ...payload(new FormData(e.currentTarget), false) });
      toast.success("Project created"); setOpen(false); router.push(`/events/projects/${res.data.id}`); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New project</Button></DialogTrigger>
      <DialogContent title="New event project" description="For projects that do not start from a brief." size="xl">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Customer" required><CustomerPicker value={customerId} onChange={(id) => setCustomerId(id)} /></Field>
          <ProjectFields d={{}} people={people} />
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Create project</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditProjectButton({ project, people }: { project: ProjectDefaults & { id: string }; people: PersonOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(project.customer_id ?? null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.patch(`/api/v1/events/projects/${project.id}`, { ...(customerId && customerId !== project.customer_id ? { customerId } : {}), ...payload(new FormData(e.currentTarget), true) });
      toast.success("Project updated"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit</Button></DialogTrigger>
      <DialogContent title="Edit project" size="xl">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Customer"><CustomerPicker value={customerId} initialLabel={project.customer_label} onChange={(id) => setCustomerId(id)} /></Field>
          <ProjectFields d={project} people={people} />
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
