"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button, Checkbox, Field, Input, Panel, PanelBody, PanelHeader, Select, Textarea } from "@wiievent/ui";
import { CUSTOMER_TYPES, EVENT_TYPES, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { CustomerPicker, opt } from "@/components/events/ui";

const SOURCES = ["ADMIN", "PHONE", "EMAIL", "WALK_IN", "PARTNER"] as const;
const REQUIREMENTS: [string, string][] = [
  ["technicalRequirements", "Technical"], ["soundRequirements", "Sound"], ["lightingRequirements", "Lighting"], ["ledRequirements", "LED / video"],
  ["stageRequirements", "Stage & structures"], ["furnitureRequirements", "Furniture"], ["cateringRequirements", "Catering"], ["entertainmentRequirements", "Entertainment"],
];

export function BriefForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [refs, setRefs] = useState<{ name: string; url: string }[]>([]);
  const idem = useRef(crypto.randomUUID());

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const body: Record<string, unknown> = {
        source: fd.get("source"), customerId: customerId ?? undefined, contactName: opt(fd.get("contactName")), contactEmail: opt(fd.get("contactEmail")), contactPhone: opt(fd.get("contactPhone")),
        companyName: opt(fd.get("companyName")), customerType: opt(fd.get("customerType")), title: opt(fd.get("title")), eventType: fd.get("eventType"),
        eventDate: opt(fd.get("eventDate")), eventEndDate: opt(fd.get("eventEndDate")), startTime: opt(fd.get("startTime")), durationHours: opt(fd.get("durationHours")),
        locationName: opt(fd.get("locationName")), city: opt(fd.get("city")), venueNeeded: fd.get("venueNeeded") === "on", expectedAttendees: opt(fd.get("expectedAttendees")),
        objectives: opt(fd.get("objectives")), creativeDirection: opt(fd.get("creativeDirection")), estimatedBudget: opt(fd.get("estimatedBudget")), notes: opt(fd.get("notes")),
        referenceFiles: refs.filter((r) => r.url.trim()).map((r) => ({ name: r.name.trim() || undefined, url: r.url.trim() })), idempotencyKey: idem.current,
      };
      for (const [key] of REQUIREMENTS) body[key] = opt(fd.get(key));
      const res = await api.post<{ data: { id: string } }>("/api/v1/events/briefs", body, { idempotencyKey: idem.current });
      toast.success("Brief recorded");
      router.push(`/events/briefs/${res.data.id}`);
      router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 xl:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Panel>
          <PanelHeader title="Event" />
          <PanelBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" required htmlFor="b-title" className="sm:col-span-2"><Input id="b-title" name="title" required maxLength={200} placeholder="Soirée annuelle — 300 invités" /></Field>
            <Field label="Event type" htmlFor="b-type"><Select id="b-type" name="eventType" defaultValue="CORPORATE">{EVENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
            <Field label="Expected attendees" htmlFor="b-att"><Input id="b-att" name="expectedAttendees" type="number" min={0} /></Field>
            <Field label="Event date" htmlFor="b-date"><Input id="b-date" name="eventDate" type="date" /></Field>
            <Field label="End date" htmlFor="b-end"><Input id="b-end" name="eventEndDate" type="date" /></Field>
            <Field label="Start time" htmlFor="b-time"><Input id="b-time" name="startTime" type="time" /></Field>
            <Field label="Duration (hours)" htmlFor="b-dur"><Input id="b-dur" name="durationHours" type="number" min={0} step="0.5" /></Field>
            <Field label="Venue" htmlFor="b-venue"><Input id="b-venue" name="locationName" /></Field>
            <Field label="City" htmlFor="b-city"><Input id="b-city" name="city" defaultValue="Tunis" /></Field>
            <Checkbox name="venueNeeded" label="The client needs us to find a venue" className="sm:col-span-2" />
            <Field label="Estimated budget (TND)" htmlFor="b-budget"><Input id="b-budget" name="estimatedBudget" type="number" min={0} step="0.001" /></Field>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Objectives & creative direction" />
          <PanelBody className="grid gap-4">
            <Field label="Objectives" htmlFor="b-obj"><Textarea id="b-obj" name="objectives" rows={3} /></Field>
            <Field label="Creative direction" htmlFor="b-creative"><Textarea id="b-creative" name="creativeDirection" rows={3} /></Field>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Requirements" description="Leave blank when not applicable." />
          <PanelBody className="grid gap-4 sm:grid-cols-2">
            {REQUIREMENTS.map(([key, lbl]) => <Field key={key} label={lbl} htmlFor={`b-${key}`}><Textarea id={`b-${key}`} name={key} rows={2} /></Field>)}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="References" description="Links to mood boards, venue plans or inspiration." actions={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setRefs([...refs, { name: "", url: "" }])}>Add link</Button>} />
          <PanelBody className="space-y-2">
            {refs.length === 0 ? <p className="text-sm text-muted">No reference links.</p> : refs.map((r, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[200px_1fr_auto]">
                <Input placeholder="Label" value={r.name} onChange={(e) => setRefs(refs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <Input placeholder="https://…" type="url" value={r.url} onChange={(e) => setRefs(refs.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
                <Button variant="ghost" size="icon" aria-label="Remove link" onClick={() => setRefs(refs.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </PanelBody>
        </Panel>
      </div>
      <div className="space-y-4">
        <Panel>
          <PanelHeader title="Client" />
          <PanelBody className="grid gap-4">
            <Field label="Source" htmlFor="b-src"><Select id="b-src" name="source" defaultValue="ADMIN">{SOURCES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
            <Field label="Existing customer" hint="Optional — otherwise matched by e-mail or created on conversion."><CustomerPicker value={customerId} onChange={(id) => setCustomerId(id)} /></Field>
            <Field label="Contact name" required htmlFor="b-cn"><Input id="b-cn" name="contactName" required /></Field>
            <Field label="E-mail" htmlFor="b-em"><Input id="b-em" name="contactEmail" type="email" /></Field>
            <Field label="Phone" htmlFor="b-ph" hint="An e-mail or a phone number is required."><Input id="b-ph" name="contactPhone" /></Field>
            <Field label="Company" htmlFor="b-co"><Input id="b-co" name="companyName" /></Field>
            <Field label="Customer type" htmlFor="b-ct"><Select id="b-ct" name="customerType" defaultValue=""><option value="">—</option>{CUSTOMER_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
            <Field label="Notes" htmlFor="b-notes"><Textarea id="b-notes" name="notes" rows={3} /></Field>
          </PanelBody>
        </Panel>
        {error ? <p className="text-sm text-danger-500">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
          <Button type="submit" variant="accent" loading={busy}>Record brief</Button>
        </div>
      </div>
    </form>
  );
}
