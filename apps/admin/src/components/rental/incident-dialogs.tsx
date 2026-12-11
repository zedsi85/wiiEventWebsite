"use client";

import { useState } from "react";
import { nanoid } from "nanoid";
import { CheckCircle2, Plus } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { INCIDENT_SEVERITIES, RENTAL_INCIDENT_TYPES, humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { NumberInput, useAction } from "./shared";

export function NewIncidentButton({ orderId, lines }: { orderId: string; lines: { id: string; description: string }[] }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [charge, setCharge] = useState(false);
  const [key, setKey] = useState(() => nanoid());
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => String(fd.get(k) ?? "").trim();
    setBusy(true);
    await run("incident", () => api.post(`/api/v1/rental-orders/${orderId}/incidents`, {
      type: s("type"), severity: s("severity"), title: s("title"), description: s("description") || undefined, orderItemId: s("orderItemId") || undefined,
      quantity: s("quantity") ? Number(s("quantity")) : undefined, chargeAmount: charge ? s("chargeAmount") || "0" : "0", chargeToCustomer: charge,
    }, { idempotencyKey: key }), () => { setOpen(false); setKey(nanoid()); return "Incident recorded"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Incident</Button></DialogTrigger>
      <DialogContent title="Record incident" description="Chargeable incidents are added to the final invoice.">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type" htmlFor="ni-type"><Select id="ni-type" name="type" defaultValue="DAMAGE">{RENTAL_INCIDENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
            <Field label="Severity" htmlFor="ni-sev"><Select id="ni-sev" name="severity" defaultValue="MEDIUM">{INCIDENT_SEVERITIES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
          </div>
          <Field label="Title" required htmlFor="ni-title"><Input id="ni-title" name="title" required maxLength={200} /></Field>
          <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
            <Field label="Order line" htmlFor="ni-line"><Select id="ni-line" name="orderItemId" defaultValue=""><option value="">—</option>{lines.map((l) => <option key={l.id} value={l.id}>{l.description}</option>)}</Select></Field>
            <Field label="Quantity" htmlFor="ni-qty"><NumberInput id="ni-qty" name="quantity" min={1} step={1} /></Field>
          </div>
          <Field label="Description" htmlFor="ni-desc"><Textarea id="ni-desc" name="description" rows={3} /></Field>
          <Checkbox checked={charge} onChange={(e) => setCharge(e.target.checked)} label="Charge the customer" />
          {charge ? <Field label="Charge amount (TND)" required htmlFor="ni-amt"><NumberInput id="ni-amt" name="chargeAmount" min={0} required /></Field> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Record</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ResolveIncidentButton({ orderId, incident }: { orderId: string; incident: { id: string; title: string; invoiced: boolean; charge_amount: number | null; charge_to_customer: boolean; resolution: string | null } }) {
  // A null charge is one this user may not see (late fee): it is neither shown nor changed here.
  const chargeHidden = incident.charge_amount === null;
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resolution, setResolution] = useState(incident.resolution ?? "");
  const [charge, setCharge] = useState(incident.charge_to_customer);
  const [amount, setAmount] = useState(String(incident.charge_amount ?? 0));
  const submit = async () => {
    setBusy(true);
    const body: Record<string, unknown> = { resolved: true, resolution: resolution.trim() || null };
    if (!incident.invoiced && !chargeHidden) { body.chargeToCustomer = charge; body.chargeAmount = charge ? amount || "0" : "0"; }
    await run("resolve", () => api.patch(`/api/v1/rental-orders/${orderId}/incidents/${incident.id}`, body), () => { setOpen(false); return "Incident resolved"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="ghost" leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>Resolve</Button></DialogTrigger>
      <DialogContent title="Resolve incident" description={incident.title} size="sm">
        <div className="space-y-4">
          <Field label="Resolution" htmlFor="ri-res"><Textarea id="ri-res" rows={3} value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Repaired, replaced, waived…" /></Field>
          {chargeHidden ? null : incident.invoiced ? <p className="text-xs text-muted">Already invoiced — the charge can only be corrected with a credit note.</p> : (
            <>
              <Checkbox checked={charge} onChange={(e) => setCharge(e.target.checked)} label="Charge the customer" />
              {charge ? <Field label="Charge amount (TND)" htmlFor="ri-amt"><NumberInput id="ri-amt" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field> : null}
            </>
          )}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit}>Mark resolved</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
