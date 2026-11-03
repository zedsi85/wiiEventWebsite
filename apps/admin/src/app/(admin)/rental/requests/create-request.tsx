"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, X } from "lucide-react";
import { nanoid } from "nanoid";
import { Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { CUSTOMER_TYPES, RENTAL_REQUEST_KINDS, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { CustomerPicker, EquipmentPicker, type CustomerHit, type EquipmentHit } from "@/components/rental/shared";
import { localInputToIso } from "@/components/rental/utils";

const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function CreateRequestButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<{ equipment: EquipmentHit; quantity: number }[]>([]);
  const [customer, setCustomer] = useState<CustomerHit | null>(null);
  const [pickCustomer, setPickCustomer] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [idemKey, setIdemKey] = useState(() => nanoid());

  const add = (e: EquipmentHit) => setItems((cur) => (cur.some((i) => i.equipment.id === e.id) ? cur : [...cur, { equipment: e, quantity: 1 }]));

  const submit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    if (!items.length) { setError("Add at least one equipment line"); return; }
    const startsAt = opt(fd.get("startsAt")); const endsAt = opt(fd.get("endsAt"));
    if (!startsAt || !endsAt) { setError("Start and end are required"); return; }
    setBusy(true); setError(null);
    try {
      const body = {
        kind: fd.get("kind"), source: fd.get("source"), customerId: customer?.id,
        contactName: opt(fd.get("contactName")), contactEmail: opt(fd.get("contactEmail")), contactPhone: opt(fd.get("contactPhone")), companyName: opt(fd.get("companyName")),
        customerType: opt(fd.get("customerType")), startsAt: localInputToIso(startsAt), endsAt: localInputToIso(endsAt),
        deliveryRequired: delivery,
        deliveryAddress: delivery ? { line1: opt(fd.get("line1")), city: opt(fd.get("city")), postalCode: opt(fd.get("postalCode")), country: "TN" } : undefined,
        venueName: opt(fd.get("venueName")), eventType: opt(fd.get("eventType")), notes: opt(fd.get("notes")),
        items: items.map((i) => ({ equipmentId: i.equipment.id, quantity: i.quantity })),
      };
      const res = await api.post<{ data: { id: string; request_number: string } }>("/api/v1/rentals/requests", body, { idempotencyKey: idemKey });
      toast.success(`Request ${res.data.request_number} recorded`);
      setOpen(false); setItems([]); setCustomer(null); setIdemKey(nanoid());
      router.push(`/rental/requests/${res.data.id}`);
      router.refresh();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New request</Button></DialogTrigger>
      <DialogContent title="New rental request" description="Recorded through the same workflow as website requests: catalog prices are snapshotted and a CRM lead is created." size="xl">
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Kind" htmlFor="nr-kind"><Select id="nr-kind" name="kind" defaultValue="QUOTATION">{RENTAL_REQUEST_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
            <Field label="Source" htmlFor="nr-source"><Select id="nr-source" name="source" defaultValue="ADMIN">{["ADMIN", "PHONE", "EMAIL", "WALK_IN", "PARTNER"].map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
            <Field label="Customer type" htmlFor="nr-ctype"><Select id="nr-ctype" name="customerType" defaultValue=""><option value="">—</option>{CUSTOMER_TYPES.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
          </div>

          <div className="rounded-[14px] border border-line p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Customer</p>
              {customer ? <button type="button" className="text-xs text-muted hover:text-strong inline-flex items-center gap-1" onClick={() => setCustomer(null)}><X className="h-3 w-3" />Clear</button>
                : <Button size="sm" variant="ghost" onClick={() => setPickCustomer((v) => !v)}>{pickCustomer ? "Hide search" : "Link existing customer"}</Button>}
            </div>
            {customer ? <p className="text-sm"><span className="font-semibold text-strong">{customer.displayName}</span> <span className="font-mono text-[11px] text-muted">{customer.customerNumber}</span></p>
              : pickCustomer ? <CustomerPicker onSelect={(c) => { setCustomer(c); setPickCustomer(false); }} /> : <p className="text-xs text-muted">Optional — otherwise matched by e-mail or created from the request later.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Contact name" required htmlFor="nr-name"><Input id="nr-name" name="contactName" required maxLength={160} /></Field>
              <Field label="Company" htmlFor="nr-company"><Input id="nr-company" name="companyName" /></Field>
              <Field label="E-mail" htmlFor="nr-email"><Input id="nr-email" name="contactEmail" type="email" /></Field>
              <Field label="Phone" htmlFor="nr-phone" hint="E-mail or phone is required"><Input id="nr-phone" name="contactPhone" /></Field>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts" required htmlFor="nr-start"><Input id="nr-start" name="startsAt" type="datetime-local" required /></Field>
            <Field label="Ends" required htmlFor="nr-end"><Input id="nr-end" name="endsAt" type="datetime-local" required /></Field>
            <Field label="Venue" htmlFor="nr-venue"><Input id="nr-venue" name="venueName" /></Field>
            <Field label="Event type" htmlFor="nr-etype"><Input id="nr-etype" name="eventType" placeholder="Wedding, seminar, gala…" /></Field>
          </div>

          <div className="rounded-[14px] border border-line p-4 space-y-3">
            <Checkbox checked={delivery} onChange={(e) => setDelivery(e.target.checked)} label={<span className="eyebrow">Delivery required</span>} />
            {delivery ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Address" htmlFor="nr-l1" className="sm:col-span-3"><Input id="nr-l1" name="line1" /></Field>
                <Field label="City" htmlFor="nr-city"><Input id="nr-city" name="city" defaultValue="Tunis" /></Field>
                <Field label="Postal code" htmlFor="nr-pc"><Input id="nr-pc" name="postalCode" /></Field>
              </div>
            ) : null}
          </div>

          <div className="rounded-[14px] border border-line p-4 space-y-3">
            <p className="eyebrow">Equipment</p>
            <EquipmentPicker onSelect={add} />
            {items.length ? (
              <ul className="divide-y divide-line">
                {items.map((i, idx) => (
                  <li key={i.equipment.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 text-sm"><span className="font-semibold text-strong">{i.equipment.name}</span> <span className="font-mono text-[11px] text-muted">{i.equipment.sku}</span></span>
                    <span className="flex items-center gap-2">
                      <Input type="number" min={1} aria-label="Quantity" value={i.quantity} onChange={(e) => setItems((cur) => cur.map((c, j) => (j === idx ? { ...c, quantity: Math.max(1, Number(e.target.value) || 1) } : c)))} className="h-9 w-24 text-right" />
                      <Button size="sm" variant="ghost" aria-label="Remove" onClick={() => setItems((cur) => cur.filter((_, j) => j !== idx))}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-xs text-muted">No equipment selected yet.</p>}
          </div>

          <Field label="Notes from the customer" htmlFor="nr-notes"><Textarea id="nr-notes" name="notes" rows={2} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Record request</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
