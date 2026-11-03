"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { CUSTOMER_TYPES, LEAD_SOURCES, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";

const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

function CustomerFields({ defaults }: { defaults?: Partial<Record<string, string | number | null>> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Type" required htmlFor="c-type">
        <Select id="c-type" name="type" defaultValue={String(defaults?.type ?? "COMPANY")}>{CUSTOMER_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select>
      </Field>
      <Field label="Display name" required htmlFor="c-name"><Input id="c-name" name="displayName" defaultValue={String(defaults?.display_name ?? "")} required maxLength={160} /></Field>
      <Field label="Legal name" htmlFor="c-legal"><Input id="c-legal" name="legalName" defaultValue={String(defaults?.legal_name ?? "")} /></Field>
      <Field label="Tax ID (matricule fiscal)" htmlFor="c-tax"><Input id="c-tax" name="taxId" defaultValue={String(defaults?.tax_id ?? "")} /></Field>
      <Field label="Email" htmlFor="c-email"><Input id="c-email" name="email" type="email" defaultValue={String(defaults?.email ?? "")} /></Field>
      <Field label="Phone" htmlFor="c-phone"><Input id="c-phone" name="phone" defaultValue={String(defaults?.phone ?? "")} /></Field>
      <Field label="Industry" htmlFor="c-industry"><Input id="c-industry" name="industry" defaultValue={String(defaults?.industry ?? "")} /></Field>
      <Field label="Website" htmlFor="c-web"><Input id="c-web" name="website" type="url" placeholder="https://" defaultValue={String(defaults?.website ?? "")} /></Field>
      <Field label="Payment terms (days)" htmlFor="c-terms"><Input id="c-terms" name="paymentTermsDays" type="number" min={0} max={180} defaultValue={String(defaults?.payment_terms_days ?? 30)} /></Field>
      <Field label="Source" htmlFor="c-source">
        <Select id="c-source" name="source" defaultValue={String(defaults?.source ?? "")}><option value="">—</option>{LEAD_SOURCES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select>
      </Field>
      <Field label="Tags (comma separated)" htmlFor="c-tags" className="sm:col-span-2"><Input id="c-tags" name="tags" defaultValue={String(defaults?.tags ?? "")} placeholder="corporate, vip" /></Field>
      <Field label="Notes" htmlFor="c-notes" className="sm:col-span-2"><Textarea id="c-notes" name="notes" rows={2} defaultValue={String(defaults?.notes ?? "")} /></Field>
    </div>
  );
}

function payloadFrom(fd: FormData) {
  return {
    type: fd.get("type"), displayName: opt(fd.get("displayName")), legalName: opt(fd.get("legalName")), taxId: opt(fd.get("taxId")), email: opt(fd.get("email")), phone: opt(fd.get("phone")),
    industry: opt(fd.get("industry")), website: opt(fd.get("website")), paymentTermsDays: Number(fd.get("paymentTermsDays") || 30), source: opt(fd.get("source")),
    tags: String(fd.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean), notes: opt(fd.get("notes")),
  };
}

export function CreateCustomerButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [withContact, setWithContact] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const body = {
        ...payloadFrom(fd),
        address: opt(fd.get("line1")) ? { line1: opt(fd.get("line1")), city: opt(fd.get("city")) ?? "Tunis", postalCode: opt(fd.get("postalCode")), country: "TN", isDefault: true } : undefined,
        primaryContact: withContact && opt(fd.get("firstName")) ? { firstName: opt(fd.get("firstName")), lastName: opt(fd.get("lastName")) ?? "", email: opt(fd.get("contactEmail")), phone: opt(fd.get("contactPhone")), jobTitle: opt(fd.get("jobTitle")) } : undefined,
      };
      const res = await api.post<{ data: { id: string } }>("/api/v1/customers", body);
      toast.success("Customer created");
      setOpen(false); router.push(`/customers/${res.data.id}`);
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New customer</Button></DialogTrigger>
      <DialogContent title="New customer" size="xl">
        <form onSubmit={submit} className="space-y-5">
          <CustomerFields />
          <div className="rounded-[14px] border border-line p-4 space-y-3">
            <p className="eyebrow">Billing address</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Address" htmlFor="a-line1" className="sm:col-span-3"><Input id="a-line1" name="line1" /></Field>
              <Field label="City" htmlFor="a-city"><Input id="a-city" name="city" defaultValue="Tunis" /></Field>
              <Field label="Postal code" htmlFor="a-pc"><Input id="a-pc" name="postalCode" /></Field>
            </div>
          </div>
          <div className="rounded-[14px] border border-line p-4 space-y-3">
            <Checkbox checked={withContact} onChange={(e) => setWithContact(e.target.checked)} label={<span className="eyebrow">Primary contact</span>} />
            {withContact ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="First name" htmlFor="p-fn"><Input id="p-fn" name="firstName" /></Field>
                <Field label="Last name" htmlFor="p-ln"><Input id="p-ln" name="lastName" /></Field>
                <Field label="Email" htmlFor="p-em"><Input id="p-em" name="contactEmail" type="email" /></Field>
                <Field label="Phone" htmlFor="p-ph"><Input id="p-ph" name="contactPhone" /></Field>
                <Field label="Job title" htmlFor="p-jt" className="sm:col-span-2"><Input id="p-jt" name="jobTitle" /></Field>
              </div>
            ) : null}
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Create customer</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditCustomerButton({ customer }: { customer: Record<string, string | number | null | string[] | boolean> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(Boolean(customer.is_active));
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      const p = payloadFrom(fd);
      await api.patch(`/api/v1/customers/${customer.id}`, { ...p, legalName: p.legalName ?? null, taxId: p.taxId ?? null, email: p.email ?? null, phone: p.phone ?? null, industry: p.industry ?? null, website: p.website ?? null, notes: p.notes ?? null, source: p.source ?? null, isActive: active });
      toast.success("Customer updated"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const defaults = { ...customer, tags: Array.isArray(customer.tags) ? customer.tags.join(", ") : "" } as Record<string, string | number | null>;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit</Button></DialogTrigger>
      <DialogContent title="Edit customer" size="xl">
        <form onSubmit={submit} className="space-y-5">
          <CustomerFields defaults={defaults} />
          <Checkbox checked={active} onChange={(e) => setActive(e.target.checked)} label="Customer is active" />
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
