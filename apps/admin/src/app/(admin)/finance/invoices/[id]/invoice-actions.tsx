"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, FileMinus, Link2, Mail, Pencil, Send, Trash2, Wallet } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from "@wiievent/ui";
import { BUSINESS_DIVISIONS, INVOICE_KINDS, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { date, money } from "@/lib/format";
import { ReasonDialog, SignedUrlButton, useAction } from "@/components/finance/controls";
import { RecordPaymentDialog, type AccountOption } from "@/components/finance/record-payment-dialog";
import type { LineItem } from "./invoice-lines";

export interface InvoiceHeader {
  id: string; status: string; kind: string; division: string; invoice_number: string | null; draft_reference: string; currency: string; customer_id: string;
  issue_date: string | null; due_date: string | null; payment_terms: string | null; notes: string | null; internal_notes: string | null; contact_id: string | null;
  total: number; balance_due: number | null; paid_total: number; credited_total: number; rental_order_id: string | null; event_project_id: string | null;
}
interface Perms { write: boolean; issue: boolean; cancel: boolean; payments: boolean }
/** A payment that still holds customer credit: `available` = amount − allocated − refunded. */
interface UnallocatedPayment { id: string; payment_number: string; amount: number; allocated_total: number; available: number; received_at: string; method: string; reference: string | null }

export function InvoiceActions({ inv, perms, accounts, customer, contacts, unallocated, lines }: {
  inv: InvoiceHeader; perms: Perms; accounts: AccountOption[]; customer: { id: string; label: string }; contacts: { id: string; label: string; email: string | null }[];
  unallocated: UnallocatedPayment[]; lines: LineItem[];
}) {
  const router = useRouter();
  const { busy, run } = useAction();
  const isDraft = inv.status === "DRAFT";
  const isOpen = inv.status === "ISSUED" || inv.status === "PARTIALLY_PAID";
  const issued = ["ISSUED", "PARTIALLY_PAID", "PAID"].includes(inv.status);

  const issue = () => {
    if (!confirm("Issue this invoice? It receives its definitive number and can no longer be modified (corrections go through credit notes).")) return;
    void run("issue", () => api.post(`/api/v1/invoices/${inv.id}/issue`), "Invoice issued");
  };
  const removeDraft = async () => {
    if (!confirm("Delete this draft invoice?")) return;
    const ok = await run("delete", () => api.delete(`/api/v1/invoices/${inv.id}`), "Draft deleted");
    if (ok) router.push("/finance/invoices");
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SignedUrlButton endpoint={`/api/v1/invoices/${inv.id}/pdf`} label={isDraft ? "Preview PDF" : "Download PDF"} />
      {perms.write ? <EditHeaderDialog inv={inv} contacts={contacts} /> : null}
      {isDraft && perms.write ? <Button variant="ghost" loading={busy === "delete"} onClick={removeDraft} leftIcon={<Trash2 className="h-4 w-4" />}>Delete draft</Button> : null}
      {isDraft && perms.issue ? <Button variant="accent" loading={busy === "issue"} onClick={issue} disabled={lines.length === 0} leftIcon={<Send className="h-4 w-4" />}>Issue invoice</Button> : null}
      {issued && (perms.write || perms.issue) ? <SendDialog inv={inv} contacts={contacts} /> : null}
      {isOpen && perms.payments ? (
        <RecordPaymentDialog accounts={accounts} customers={[customer]} lockParty allowDirection={false}
          defaults={{ direction: "INBOUND", customerId: inv.customer_id, invoiceId: inv.id, rentalOrderId: inv.rental_order_id ?? undefined, eventProjectId: inv.event_project_id ?? undefined }}
          trigger={<Button variant="accent" leftIcon={<Wallet className="h-4 w-4" />}>Record payment</Button>} />
      ) : null}
      {isOpen && perms.payments && unallocated.length ? <AllocateDialog inv={inv} payments={unallocated} /> : null}
      {issued && perms.issue ? <CreditNoteDialog inv={inv} lines={lines} /> : null}
      {inv.status !== "CANCELLED" && inv.status !== "PAID" && perms.cancel ? (
        <ReasonDialog title="Cancel invoice" description={Number(inv.paid_total) > 0 ? "This invoice has payments allocated: cancel or reallocate them first." : isDraft ? "The draft will be kept as cancelled." : "Issued invoices keep their number; the cancellation is recorded with your reason."}
          confirmLabel="Cancel invoice" onConfirm={async (reason) => { await api.post(`/api/v1/invoices/${inv.id}/cancel`, { reason }); toast.success("Invoice cancelled"); router.refresh(); }}
          trigger={<Button variant="ghost" leftIcon={<Ban className="h-4 w-4" />}>Cancel</Button>} />
      ) : null}
    </div>
  );
}

function EditHeaderDialog({ inv, contacts }: { inv: InvoiceHeader; contacts: { id: string; label: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draft = inv.status === "DRAFT";
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() ? v.trim() : null; };
    setBusy(true); setError(null);
    try {
      const body = draft
        ? { kind: s("kind") ?? undefined, division: s("division") ?? undefined, contactId: s("contactId"), dueDate: s("dueDate"), paymentTerms: s("paymentTerms"), notes: s("notes"), internalNotes: s("internalNotes") }
        : { internalNotes: s("internalNotes") };
      await api.patch(`/api/v1/invoices/${inv.id}`, body);
      toast.success("Invoice updated"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>{draft ? "Edit" : "Internal notes"}</Button></DialogTrigger>
      <DialogContent title={draft ? "Edit draft invoice" : "Internal notes"} description={draft ? undefined : "The invoice is issued: only internal notes can change."} size="lg">
        <form onSubmit={submit} className="space-y-4">
          {draft ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kind" htmlFor="ih-kind"><Select id="ih-kind" name="kind" defaultValue={inv.kind}>{INVOICE_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
              <Field label="Division" htmlFor="ih-div"><Select id="ih-div" name="division" defaultValue={inv.division}>{BUSINESS_DIVISIONS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
              <Field label="Contact" htmlFor="ih-contact" className="sm:col-span-2"><Select id="ih-contact" name="contactId" defaultValue={inv.contact_id ?? ""}><option value="">—</option>{contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
              <Field label="Due date" htmlFor="ih-due" hint="Empty = payment terms setting. The invoice is dated the day it is issued." className="sm:col-span-2"><Input id="ih-due" type="date" name="dueDate" defaultValue={inv.due_date ?? ""} /></Field>
              <Field label="Payment terms" htmlFor="ih-terms" className="sm:col-span-2"><Input id="ih-terms" name="paymentTerms" defaultValue={inv.payment_terms ?? ""} maxLength={500} /></Field>
              <Field label="Notes (printed on the invoice)" htmlFor="ih-notes" className="sm:col-span-2"><Textarea id="ih-notes" name="notes" rows={2} defaultValue={inv.notes ?? ""} /></Field>
            </div>
          ) : null}
          <Field label="Internal notes (never printed)" htmlFor="ih-int"><Textarea id="ih-int" name="internalNotes" rows={3} defaultValue={inv.internal_notes ?? ""} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SendDialog({ inv, contacts }: { inv: InvoiceHeader; contacts: { id: string; label: string; email: string | null }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preset = contacts.find((c) => c.id === inv.contact_id)?.email ?? contacts.find((c) => c.email)?.email ?? "";
  const [to, setTo] = useState(preset);
  const [message, setMessage] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const list = to.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
      const res = await api.post<{ data: { to: string[] } }>(`/api/v1/invoices/${inv.id}/send`, { to: list.length ? list : undefined, message: message || undefined });
      toast.success(`Invoice sent to ${res.data.to.join(", ")}`); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<Mail className="h-4 w-4" />}>Send by e-mail</Button></DialogTrigger>
      <DialogContent title={`Send ${inv.invoice_number}`} description="The e-mail contains a download link to the PDF valid for 7 days." size="md">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Recipients" htmlFor="si-to" hint="Comma separated. Empty = the invoice contact or contacts flagged “receives invoices”."><Input id="si-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="compta@client.tn" /></Field>
          <Field label="Personal message (optional)" htmlFor="si-msg"><Textarea id="si-msg" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Send</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const toMil = (v: string | number | null | undefined) => Math.round(Number(String(v ?? "0").replace(",", ".")) * 1000) || 0;

function AllocateDialog({ inv, payments }: { inv: InvoiceHeader; payments: UnallocatedPayment[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState(payments[0]?.id ?? "");
  const p = payments.find((x) => x.id === paymentId);
  const free = p ? toMil(p.available) : 0;
  const [amount, setAmount] = useState(() => ((Math.min(free, toMil(inv.balance_due))) / 1000).toFixed(3));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.post(`/api/v1/payments/${paymentId}/allocate`, { invoiceId: inv.id, amount: amount.replace(",", ".") });
      toast.success("Payment allocated"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<Link2 className="h-4 w-4" />}>Allocate payment</Button></DialogTrigger>
      <DialogContent title="Allocate an existing payment" description={`Balance due ${money(inv.balance_due, inv.currency)}. The customer holds ${money(payments.reduce((s, x) => s + x.available, 0), inv.currency)} of credit (unallocated payments).`} size="md">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Unallocated payment" htmlFor="al-p">
            <Select id="al-p" value={paymentId} onChange={(e) => { setPaymentId(e.target.value); const q = payments.find((x) => x.id === e.target.value); if (q) setAmount((Math.min(toMil(q.available), toMil(inv.balance_due)) / 1000).toFixed(3)); }}>
              {payments.map((x) => <option key={x.id} value={x.id}>{x.payment_number} · {date(x.received_at)} · {humanize(x.method)} · free {money(x.available)}</option>)}
            </Select>
          </Field>
          <Field label="Amount to allocate" htmlFor="al-amt"><Input id="al-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="num" /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Allocate</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreditNoteDialog({ inv, lines }: { inv: InvoiceHeader; lines: LineItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"FULL" | "LINES" | "CUSTOM">("FULL");
  const [reason, setReason] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [custom, setCustom] = useState([{ description: "", quantity: "1", unitPrice: "", taxRatePercent: "19" }]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const body = mode === "FULL" ? { reason, mode } : mode === "LINES" ? { reason, mode, itemIds: selected }
        : { reason, mode, items: custom.filter((c) => c.description.trim()).map((c) => ({ description: c.description, quantity: Number(c.quantity || 1), unitPrice: c.unitPrice.replace(",", "."), taxRatePercent: Number(c.taxRatePercent || 0) })) };
      const res = await api.post<{ data: { id: string } }>(`/api/v1/invoices/${inv.id}/credit-notes`, body, { idempotencyKey: crypto.randomUUID() });
      toast.success("Draft credit note created"); setOpen(false); router.push(`/finance/credit-notes/${res.data.id}`); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<FileMinus className="h-4 w-4" />}>Credit note</Button></DialogTrigger>
      <DialogContent title="Create credit note (avoir)" description="Created as a draft; review the lines then issue it. Issued credit notes reduce the invoice balance." size="lg">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Reason" required htmlFor="cn-reason"><Input id="cn-reason" value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={1000} placeholder="Prestation non réalisée, erreur de quantité…" /></Field>
          <Tabs value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
            <TabsList><TabsTrigger value="FULL">Full invoice</TabsTrigger><TabsTrigger value="LINES">Selected lines</TabsTrigger><TabsTrigger value="CUSTOM">Custom lines</TabsTrigger></TabsList>
            <TabsContent value="FULL" className="mt-3"><p className="text-sm text-muted">Copies every line of {inv.invoice_number} ({money(inv.total, inv.currency)} TTC).</p></TabsContent>
            <TabsContent value="LINES" className="mt-3 space-y-1.5">
              {lines.map((l) => (
                <Checkbox key={l.id} checked={selected.includes(l.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, l.id] : s.filter((x) => x !== l.id))}
                  label={<span className="text-sm">{l.description} <span className="num text-xs text-muted">{l.quantity} × {money(l.unit_price)} → {money(l.total)}</span></span>} />
              ))}
            </TabsContent>
            <TabsContent value="CUSTOM" className="mt-3 space-y-2">
              {custom.map((c, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[1fr_80px_120px_90px]">
                  <Input aria-label="Description" placeholder="Description" value={c.description} onChange={(e) => setCustom((s) => s.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} />
                  <Input aria-label="Quantity" type="number" min={0.01} step="0.01" value={c.quantity} onChange={(e) => setCustom((s) => s.map((x, j) => j === i ? { ...x, quantity: e.target.value } : x))} className="num" />
                  <Input aria-label="Unit price HT" placeholder="P.U. HT" inputMode="decimal" value={c.unitPrice} onChange={(e) => setCustom((s) => s.map((x, j) => j === i ? { ...x, unitPrice: e.target.value } : x))} className="num" />
                  <Input aria-label="VAT %" type="number" min={0} max={100} value={c.taxRatePercent} onChange={(e) => setCustom((s) => s.map((x, j) => j === i ? { ...x, taxRatePercent: e.target.value } : x))} className="num" />
                </div>
              ))}
              <Button size="sm" variant="ghost" onClick={() => setCustom((s) => [...s, { description: "", quantity: "1", unitPrice: "", taxRatePercent: "19" }])}>Add line</Button>
            </TabsContent>
          </Tabs>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Create draft credit note</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
