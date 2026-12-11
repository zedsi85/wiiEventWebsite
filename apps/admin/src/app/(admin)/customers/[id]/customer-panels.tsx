"use client";

import { RelativeTime } from "@/components/relative-time";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Star, Pin } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Panel, PanelBody, PanelHeader, Textarea } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";

interface Contact { id: string; first_name: string; last_name: string; job_title: string | null; email: string | null; phone: string | null; mobile: string | null; is_primary: boolean; receives_invoices: boolean }
interface Address { id: string; label: string | null; line1: string; line2: string | null; city: string; region: string | null; postal_code: string | null; country: string; is_default: boolean; is_billing: boolean }
interface Note { id: string; body: string; is_pinned: boolean; created_at: string; author: { full_name: string } | null }

const opt = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function ContactsPanel({ customerId, contacts, canWrite }: { customerId: string; contacts: Contact[]; canWrite: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.post(`/api/v1/customers/${customerId}/contacts`, { firstName: opt(fd.get("firstName")), lastName: opt(fd.get("lastName")) ?? "", jobTitle: opt(fd.get("jobTitle")), email: opt(fd.get("email")), phone: opt(fd.get("phone")), mobile: opt(fd.get("mobile")), isPrimary: fd.get("isPrimary") === "on", receivesInvoices: fd.get("receivesInvoices") === "on" });
      toast.success("Contact added"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const remove = async (c: Contact) => {
    if (!confirm(`Remove ${c.first_name} ${c.last_name}?`)) return;
    try { await api.delete(`/api/v1/customers/${customerId}/contacts/${c.id}`); router.refresh(); } catch (err) { toast.error(errorMessage(err)); }
  };
  const makePrimary = async (c: Contact) => {
    try { await api.patch(`/api/v1/customers/${customerId}/contacts/${c.id}`, { isPrimary: true }); router.refresh(); } catch (err) { toast.error(errorMessage(err)); }
  };
  return (
    <Panel>
      <PanelHeader title="Contacts" actions={canWrite ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add contact</Button></DialogTrigger>
          <DialogContent title="New contact">
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="First name" required htmlFor="ct-fn"><Input id="ct-fn" name="firstName" required /></Field>
                <Field label="Last name" htmlFor="ct-ln"><Input id="ct-ln" name="lastName" /></Field>
                <Field label="Job title" htmlFor="ct-jt" className="sm:col-span-2"><Input id="ct-jt" name="jobTitle" /></Field>
                <Field label="Email" htmlFor="ct-em"><Input id="ct-em" name="email" type="email" /></Field>
                <Field label="Phone" htmlFor="ct-ph"><Input id="ct-ph" name="phone" /></Field>
                <Field label="Mobile" htmlFor="ct-mb"><Input id="ct-mb" name="mobile" /></Field>
              </div>
              <div className="flex gap-6"><Checkbox name="isPrimary" label="Primary contact" /><Checkbox name="receivesInvoices" label="Receives invoices" /></div>
              {error ? <p className="text-sm text-danger-500">{error}</p> : null}
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Add</Button></div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null} />
      <PanelBody flush>
        {contacts.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No contacts yet.</p> : (
          <ul className="divide-y divide-line">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-strong flex items-center gap-2">{c.first_name} {c.last_name}{c.is_primary ? <Badge tone="gold">Primary</Badge> : null}{c.receives_invoices ? <Badge tone="neutral">Invoices</Badge> : null}</p>
                  <p className="text-xs text-muted">{[c.job_title, c.email, c.phone ?? c.mobile].filter(Boolean).join(" · ")}</p>
                </div>
                {canWrite ? <div className="flex shrink-0 gap-1">{!c.is_primary ? <Button size="sm" variant="ghost" onClick={() => makePrimary(c)} leftIcon={<Star className="h-3.5 w-3.5" />}>Primary</Button> : null}<Button size="sm" variant="ghost" onClick={() => remove(c)} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></Button></div> : null}
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

export function AddressesPanel({ customerId, addresses, canWrite }: { customerId: string; addresses: Address[]; canWrite: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.post(`/api/v1/customers/${customerId}/addresses`, { label: opt(fd.get("label")), line1: opt(fd.get("line1")), line2: opt(fd.get("line2")), city: opt(fd.get("city")), postalCode: opt(fd.get("postalCode")), country: (opt(fd.get("country")) ?? "TN").toUpperCase(), isDefault: fd.get("isDefault") === "on", isBilling: fd.get("isBilling") === "on" });
      toast.success("Address added"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const remove = async (a: Address) => {
    if (!confirm("Remove this address?")) return;
    try { await api.delete(`/api/v1/customers/${customerId}/addresses/${a.id}`); router.refresh(); } catch (err) { toast.error(errorMessage(err)); }
  };
  return (
    <Panel>
      <PanelHeader title="Addresses" actions={canWrite ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add address</Button></DialogTrigger>
          <DialogContent title="New address">
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Label" htmlFor="ad-label" className="sm:col-span-2"><Input id="ad-label" name="label" placeholder="Head office, Venue, Warehouse…" /></Field>
                <Field label="Address line 1" required htmlFor="ad-l1" className="sm:col-span-2"><Input id="ad-l1" name="line1" required /></Field>
                <Field label="Address line 2" htmlFor="ad-l2" className="sm:col-span-2"><Input id="ad-l2" name="line2" /></Field>
                <Field label="City" required htmlFor="ad-city"><Input id="ad-city" name="city" required defaultValue="Tunis" /></Field>
                <Field label="Postal code" htmlFor="ad-pc"><Input id="ad-pc" name="postalCode" /></Field>
                <Field label="Country (ISO-2)" htmlFor="ad-co"><Input id="ad-co" name="country" defaultValue="TN" maxLength={2} /></Field>
              </div>
              <div className="flex gap-6"><Checkbox name="isDefault" label="Default address" /><Checkbox name="isBilling" label="Billing address" /></div>
              {error ? <p className="text-sm text-danger-500">{error}</p> : null}
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Add</Button></div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null} />
      <PanelBody flush>
        {addresses.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No addresses yet.</p> : (
          <ul className="divide-y divide-line">
            {addresses.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-strong flex items-center gap-2">{a.label ?? "Address"}{a.is_default ? <Badge tone="gold">Default</Badge> : null}{a.is_billing ? <Badge tone="neutral">Billing</Badge> : null}</p>
                  <p className="text-xs text-muted">{[a.line1, a.line2, `${a.postal_code ?? ""} ${a.city}`.trim(), a.country].filter(Boolean).join(", ")}</p>
                </div>
                {canWrite ? <Button size="sm" variant="ghost" onClick={() => remove(a)} aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></Button> : null}
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

export function NotesPanel({ customerId, notes, canWrite }: { customerId: string; notes: Note[]; canWrite: boolean }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (!body.trim()) return;
    setBusy(true);
    try { await api.post(`/api/v1/customers/${customerId}/notes`, { body: body.trim(), isPinned: pinned }); setBody(""); setPinned(false); router.refresh(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const remove = async (n: Note) => {
    try { await api.delete(`/api/v1/customers/${customerId}/notes/${n.id}`); router.refresh(); } catch (err) { toast.error(errorMessage(err)); }
  };
  const sorted = [...notes].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.created_at.localeCompare(a.created_at));
  return (
    <Panel>
      <PanelHeader title="Notes" />
      <PanelBody>
        {canWrite ? (
          <div className="mb-4 space-y-2">
            <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a note…" />
            <div className="flex items-center justify-between"><Checkbox checked={pinned} onChange={(e) => setPinned(e.target.checked)} label="Pin" /><Button size="sm" variant="primary" loading={busy} disabled={!body.trim()} onClick={add}>Add note</Button></div>
          </div>
        ) : null}
        {sorted.length === 0 ? <p className="text-sm text-muted">No notes yet.</p> : (
          <ul className="space-y-3">
            {sorted.map((n) => (
              <li key={n.id} className="rounded-[14px] bg-sunken p-3">
                <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                <p className="mt-1.5 flex items-center justify-between text-[11px] text-muted"><span>{n.is_pinned ? <Pin className="inline h-3 w-3 mr-1" /> : null}{n.author?.full_name ?? "—"} · <RelativeTime value={n.created_at} /></span>{canWrite ? <button type="button" className="hover:text-danger-500" onClick={() => remove(n)}>Delete</button> : null}</p>
              </li>
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}
