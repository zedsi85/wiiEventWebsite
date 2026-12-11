"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Copy, Download, FileSignature, Package, Pencil, Plus, RefreshCw, Send, ShoppingCart, Trash2, Wrench, XCircle } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, Textarea } from "@wiievent/ui";
import { computeLine } from "@wiievent/shared/money";
import { humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { money } from "@/lib/format";
import { EquipmentPicker, NumberInput, ReasonDialog, openSignedUrl, useAction, type EquipmentHit } from "@/components/rental/shared";
import { isoToLocalInput, localInputToIso } from "@/components/rental/utils";

const ACCEPTANCE_METHODS = ["EMAIL", "SIGNED_DOCUMENT", "VERBAL", "PORTAL", "PURCHASE_ORDER", "OTHER"] as const;

/* ───────────────────────── Actions ───────────────────────── */

export function QuotationActions({ q, perms }: { q: { id: string; status: string; number: string; convertedOrderId: string | null; defaultEmail: string; contactName: string; validityEnded?: boolean }; perms: { canWrite: boolean; canSend: boolean; canOrder: boolean } }) {
  const { busy, run, router } = useAction();
  const base = `/api/v1/rental-quotations/${q.id}`;
  const pdf = async () => {
    try { await openSignedUrl(`${base}/pdf`); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <>
      <Button variant="secondary" leftIcon={<Download className="h-4 w-4" />} onClick={pdf}>PDF</Button>
      {perms.canWrite && q.status === "DRAFT" ? <Button variant="secondary" leftIcon={<RefreshCw className="h-4 w-4" />} loading={busy === "reprice"} onClick={() => run("reprice", () => api.post(`${base}/reprice`), "Lines and deposit re-priced from the catalog")}>Reprice</Button> : null}
      {perms.canSend && q.status === "DRAFT" ? <SendDialog id={q.id} defaultEmail={q.defaultEmail} /> : null}
      {/* Past its validity date a quotation can no longer be accepted: revise it instead. */}
      {perms.canSend && q.status === "SENT" && !q.validityEnded ? <AcceptDialog id={q.id} contactName={q.contactName} /> : null}
      {perms.canSend && q.status === "SENT" ? <ReasonDialog label="Reject" title="Record rejection" required={false} variant="danger" icon={<XCircle className="h-4 w-4" />} confirmLabel="Mark rejected" onSubmit={(reason) => run("reject", () => api.post(`${base}/reject`, { reason: reason || undefined }), "Quotation marked as rejected")} /> : null}
      {perms.canWrite && ["SENT", "EXPIRED", "REJECTED"].includes(q.status) ? (
        <Button variant="secondary" leftIcon={<Copy className="h-4 w-4" />} loading={busy === "revise"} onClick={() => run("revise", () => api.post<{ data: { id: string; version: number } }>(`${base}/revise`), (r) => { router.push(`/rental/quotations/${r.data.id}`); return `Version ${r.data.version} created`; })}>Revise</Button>
      ) : null}
      {perms.canOrder && q.status === "ACCEPTED" && !q.convertedOrderId ? (
        <Button variant="accent" leftIcon={<ShoppingCart className="h-4 w-4" />} loading={busy === "order"} onClick={() => run("order", () => api.post<{ data: { id: string; orderNumber: string } }>(`${base}/order`), (r) => { router.push(`/rental/orders/${r.data.id}`); return `Order ${r.data.orderNumber} created`; })}>Create order</Button>
      ) : null}
    </>
  );
}

function SendDialog({ id, defaultEmail }: { id: string; defaultEmail: string }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(defaultEmail);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    await run("send", () => api.post<{ data: { sentTo: string; warnings: string[] } }>(`/api/v1/rental-quotations/${id}/send`, { email: email.trim() || undefined, message: message.trim() || undefined }), (r) => {
      for (const w of r.data.warnings) toast.warning(w);
      setOpen(false);
      return `Quotation sent to ${r.data.sentTo}`;
    });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Send className="h-4 w-4" />}>Send</Button></DialogTrigger>
      <DialogContent title="Send quotation" description="Lines are frozen once sent. The PDF is generated and e-mailed with a download link." size="sm">
        <div className="space-y-4">
          <Field label="Recipient e-mail" required htmlFor="qs-email"><Input id="qs-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Personal message" htmlFor="qs-msg"><Textarea id="qs-msg" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="accent" loading={busy} disabled={!email.trim()} onClick={send}>Send quotation</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AcceptDialog({ id, contactName }: { id: string; contactName: string }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(contactName);
  const [method, setMethod] = useState<string>("EMAIL");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    await run("accept", () => api.post(`/api/v1/rental-quotations/${id}/accept`, { acceptedByName: name.trim(), method, notes: notes.trim() || undefined }), () => { setOpen(false); return "Acceptance recorded"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="primary" leftIcon={<CheckCircle2 className="h-4 w-4" />}>Record acceptance</Button></DialogTrigger>
      <DialogContent title="Record acceptance" description="Explicit human confirmation of the customer's agreement. The CRM lead is marked won." size="sm">
        <div className="space-y-4">
          <Field label="Accepted by" required htmlFor="qa-name"><Input id="qa-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Method" htmlFor="qa-method"><Select id="qa-method" value={method} onChange={(e) => setMethod(e.target.value)}>{ACCEPTANCE_METHODS.map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
          <Field label="Notes" htmlFor="qa-notes"><Textarea id="qa-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="PO number, signed copy reference…" /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!name.trim()} onClick={submit}>Record</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Header ───────────────────────── */

interface HeaderData {
  id: string; startsAt: string; endsAt: string; depositAmount: string; validUntil: string | null; paymentTerms: string | null; termsAndConditions: string | null; notes: string | null;
  deliveryRequired: boolean; deliveryAddress: Record<string, string> | null; contactId: string | null;
}

export function EditHeaderButton({ q, contacts }: { q: HeaderData; contacts: { id: string; label: string }[] }) {
  const { router } = useAction();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [delivery, setDelivery] = useState(q.deliveryRequired);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => String(fd.get(k) ?? "").trim();
    const startsAt = localInputToIso(s("startsAt"));
    const endsAt = localInputToIso(s("endsAt"));
    const body: Record<string, unknown> = {
      validUntil: s("validUntil") || null, paymentTerms: s("paymentTerms") || null, termsAndConditions: s("terms") || null, notes: s("notes") || null,
      deliveryRequired: delivery, deliveryAddress: delivery ? { line1: s("line1") || undefined, city: s("city") || undefined, postalCode: s("postalCode") || undefined, country: "TN" } : null,
      contactId: s("contactId") || null,
    };
    if (startsAt !== new Date(q.startsAt).toISOString()) body.startsAt = startsAt;
    if (endsAt !== new Date(q.endsAt).toISOString()) body.endsAt = endsAt;
    if (s("deposit") !== q.depositAmount) body.depositAmount = s("deposit") || "0";
    setBusy(true); setError(null);
    try {
      await api.patch(`/api/v1/rental-quotations/${q.id}`, body);
      setOpen(false);
      toast.success(body.startsAt || body.endsAt ? "Header saved — lines re-priced for the new period" : "Header saved");
      router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const a = q.deliveryAddress ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<Pencil className="h-3.5 w-3.5" />}>Edit</Button></DialogTrigger>
      <DialogContent title="Edit quotation" description="Changing the period re-prices every catalog line and recalculates the deposit (unless you set it here)." size="lg">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Starts" required htmlFor="qh-start"><Input id="qh-start" name="startsAt" type="datetime-local" required defaultValue={isoToLocalInput(q.startsAt)} /></Field>
            <Field label="Ends" required htmlFor="qh-end"><Input id="qh-end" name="endsAt" type="datetime-local" required defaultValue={isoToLocalInput(q.endsAt)} /></Field>
            <Field label="Deposit (TND)" htmlFor="qh-dep"><NumberInput id="qh-dep" name="deposit" min={0} defaultValue={q.depositAmount} /></Field>
            <Field label="Valid until" htmlFor="qh-valid"><Input id="qh-valid" name="validUntil" type="date" defaultValue={q.validUntil ?? ""} /></Field>
            <Field label="Contact" htmlFor="qh-contact" className="sm:col-span-2"><Select id="qh-contact" name="contactId" defaultValue={q.contactId ?? ""}><option value="">Primary contact</option>{contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
            <Field label="Payment terms" htmlFor="qh-pt" className="sm:col-span-2"><Input id="qh-pt" name="paymentTerms" defaultValue={q.paymentTerms ?? ""} /></Field>
          </div>
          <div className="rounded-[14px] border border-line p-4 space-y-3">
            <Checkbox checked={delivery} onChange={(e) => setDelivery(e.target.checked)} label={<span className="eyebrow">Delivery required</span>} />
            {delivery ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Address" htmlFor="qh-l1" className="sm:col-span-3"><Input id="qh-l1" name="line1" defaultValue={a.line1 ?? ""} /></Field>
                <Field label="City" htmlFor="qh-city"><Input id="qh-city" name="city" defaultValue={a.city ?? "Tunis"} /></Field>
                <Field label="Postal code" htmlFor="qh-pc"><Input id="qh-pc" name="postalCode" defaultValue={a.postalCode ?? ""} /></Field>
              </div>
            ) : null}
          </div>
          <Field label="Notes (printed)" htmlFor="qh-notes"><Textarea id="qh-notes" name="notes" rows={2} defaultValue={q.notes ?? ""} /></Field>
          <Field label="Terms and conditions (printed)" htmlFor="qh-terms"><Textarea id="qh-terms" name="terms" rows={4} defaultValue={q.termsAndConditions ?? ""} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function InternalNotes({ quotationId, value, canWrite }: { quotationId: string; value: string | null; canWrite: boolean }) {
  const { busy, run } = useAction();
  const [notes, setNotes] = useState(value ?? "");
  return (
    <Panel>
      <PanelHeader title="Internal notes" />
      <PanelBody className="space-y-2">
        <Textarea rows={5} value={notes} disabled={!canWrite} onChange={(e) => setNotes(e.target.value)} placeholder="Not printed on the quotation" />
        {canWrite ? <div className="flex justify-end"><Button size="sm" variant="primary" loading={busy === "notes"} disabled={notes === (value ?? "")} onClick={() => run("notes", () => api.patch(`/api/v1/rental-quotations/${quotationId}`, { internalNotes: notes.trim() || null }), "Notes saved")}>Save</Button></div> : null}
      </PanelBody>
    </Panel>
  );
}

/* ───────────────────────── Lines ───────────────────────── */

export interface QuotationLine {
  id: string; equipment_id: string | null; description: string; quantity: number; days: number; daily_rate: number | null; unit_price: number; discount_percent: number; discount_amount: number;
  tax_rate_id: string | null; tax_rate_percent: number; gross: number; discount: number; net: number; tax: number; total: number; is_optional: boolean; notes: string | null;
  equipment: { id: string; sku: string; name: string; tracking_type: string } | null;
}
type TaxOption = { id: string; label: string; isDefault: boolean };

export function LinesEditor({ quotationId, currency, editable, lines, taxRates, totals }: {
  quotationId: string; currency: string; editable: boolean; lines: QuotationLine[]; taxRates: TaxOption[];
  totals: { subtotal: number; discount: number; net: number; tax: number; total: number };
}) {
  const { busy, run } = useAction();
  const remove = (l: QuotationLine) => {
    if (!confirm(`Delete “${l.description}”?`)) return;
    void run(`del-${l.id}`, () => api.delete(`/api/v1/rental-quotations/${quotationId}/items/${l.id}`), "Line deleted");
  };
  return (
    <Panel>
      <PanelHeader
        title="Lines"
        description={editable ? "Catalog lines are priced by the pricing engine; totals are computed by the database." : "Lines are frozen — revise the quotation to change them."}
        actions={editable ? <><AddEquipmentLine quotationId={quotationId} taxRates={taxRates} /><AddServiceLine quotationId={quotationId} taxRates={taxRates} /></> : null}
      />
      <PanelBody flush>
        {lines.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No lines yet.</p> : (
          <Table>
            <THead><tr><TH>Description</TH><TH align="right">Qty</TH><TH align="right">Days</TH><TH align="right">Unit</TH><TH align="right">Disc.</TH><TH align="right">VAT</TH><TH align="right">Net</TH>{editable ? <TH /> : null}</tr></THead>
            <TBody>
              {lines.map((l) => (
                <TR key={l.id} className={l.is_optional ? "opacity-70" : undefined}>
                  <TD>
                    <span className="flex items-center gap-2 font-semibold text-strong">{l.equipment_id ? <Package className="h-3.5 w-3.5 text-muted" /> : <Wrench className="h-3.5 w-3.5 text-muted" />}{l.description}{l.is_optional ? <Badge tone="gold">Optional</Badge> : null}</span>
                    {l.equipment ? <span className="font-mono text-[11px] text-muted">{l.equipment.sku}{l.daily_rate ? ` · ${money(l.daily_rate, currency)}/day` : ""}</span> : null}
                    {l.notes ? <span className="block text-xs text-muted">{l.notes}</span> : null}
                  </TD>
                  <TD align="right" className="num">{Number(l.quantity)}</TD>
                  <TD align="right" className="num">{l.days}</TD>
                  <TD align="right" className="num">{money(l.unit_price, currency)}</TD>
                  <TD align="right" className="num text-xs">{Number(l.discount) > 0 ? `-${money(l.discount, currency)}` : "—"}</TD>
                  <TD align="right" className="num text-xs">{Number(l.tax_rate_percent)} %</TD>
                  <TD align="right" className="num font-semibold">{money(l.net, currency)}</TD>
                  {editable ? (
                    <TD align="right">
                      <span className="flex justify-end gap-1">
                        <EditLine quotationId={quotationId} line={l} taxRates={taxRates} currency={currency} />
                        <Button size="sm" variant="ghost" aria-label="Delete line" loading={busy === `del-${l.id}`} onClick={() => remove(l)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </span>
                    </TD>
                  ) : null}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        <div className="flex justify-end border-t border-line px-5 py-4">
          <dl className="w-72 space-y-1.5 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="num">{money(totals.subtotal, currency)}</dd></div>
            {Number(totals.discount) > 0 ? <div className="flex justify-between"><dt className="text-muted">Discount</dt><dd className="num">-{money(totals.discount, currency)}</dd></div> : null}
            <div className="flex justify-between"><dt className="text-muted">Net (HT)</dt><dd className="num">{money(totals.net, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">VAT</dt><dd className="num">{money(totals.tax, currency)}</dd></div>
            <div className="flex justify-between border-t border-ink-900 pt-2 text-base font-bold text-strong"><dt>Total TTC</dt><dd className="num">{money(totals.total, currency)}</dd></div>
          </dl>
        </div>
      </PanelBody>
    </Panel>
  );
}

function TaxSelect({ id, taxRates, value, onChange }: { id: string; taxRates: TaxOption[]; value: string; onChange: (v: string) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">No VAT</option>
      {taxRates.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
    </Select>
  );
}

function AddEquipmentLine({ quotationId, taxRates }: { quotationId: string; taxRates: TaxOption[] }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [eq, setEq] = useState<EquipmentHit | null>(null);
  const [qty, setQty] = useState("1");
  const [optional, setOptional] = useState(false);
  const [tax, setTax] = useState(taxRates.find((t) => t.isDefault)?.id ?? "");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!eq) return;
    setBusy(true);
    await run("add-eq", () => api.post(`/api/v1/rental-quotations/${quotationId}/items`, { equipmentId: eq.id, quantity: Number(qty), isOptional: optional, taxRateId: tax || null }), () => { setOpen(false); setEq(null); setQty("1"); return `${eq.name} added`; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Equipment</Button></DialogTrigger>
      <DialogContent title="Add equipment line" description="Priced from the catalog for the quotation period and the customer type (price rules applied). The catalog deposit is added to the quotation deposit.">
        <div className="space-y-4">
          {eq ? (
            <div className="flex items-center justify-between rounded-[14px] bg-sunken p-3 text-sm"><span><span className="font-semibold text-strong">{eq.name}</span> <span className="font-mono text-[11px] text-muted">{eq.sku}</span></span><Button size="sm" variant="ghost" onClick={() => setEq(null)}>Change</Button></div>
          ) : <EquipmentPicker onSelect={setEq} autoFocus />}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Quantity" required htmlFor="ae-qty"><NumberInput id="ae-qty" min={1} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
            <Field label="VAT" htmlFor="ae-tax"><TaxSelect id="ae-tax" taxRates={taxRates} value={tax} onChange={setTax} /></Field>
          </div>
          <Checkbox checked={optional} onChange={(e) => setOptional(e.target.checked)} label="Optional line (shown separately, excluded from totals)" />
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!eq || !(Number(qty) > 0)} onClick={submit}>Add line</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AddServiceLine({ quotationId, taxRates }: { quotationId: string; taxRates: TaxOption[] }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tax, setTax] = useState(taxRates.find((t) => t.isDefault)?.id ?? "");
  const [optional, setOptional] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    await run("add-svc", () => api.post(`/api/v1/rental-quotations/${quotationId}/items`, {
      description: String(fd.get("description") ?? "").trim(), quantity: Number(fd.get("quantity")), days: Number(fd.get("days") || 1), unitPrice: String(fd.get("unitPrice") ?? "0"),
      discountPercent: Number(fd.get("discountPercent") || 0), taxRateId: tax || null, isOptional: optional, notes: String(fd.get("notes") ?? "").trim() || undefined,
    }), () => { setOpen(false); return "Line added"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<FileSignature className="h-3.5 w-3.5" />}>Service / free line</Button></DialogTrigger>
      <DialogContent title="Add service or free line" description="Transport, installation, technician, consumables… priced manually.">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Description" required htmlFor="as-desc"><Input id="as-desc" name="description" required maxLength={300} /></Field>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Qty" required htmlFor="as-qty"><NumberInput id="as-qty" name="quantity" min={0.01} defaultValue="1" required /></Field>
            <Field label="Days" htmlFor="as-days"><NumberInput id="as-days" name="days" min={1} step={1} defaultValue="1" /></Field>
            <Field label="Unit price" required htmlFor="as-price"><NumberInput id="as-price" name="unitPrice" min={0} required /></Field>
            <Field label="Disc. %" htmlFor="as-disc"><NumberInput id="as-disc" name="discountPercent" min={0} max={100} defaultValue="0" /></Field>
          </div>
          <Field label="VAT" htmlFor="as-tax"><TaxSelect id="as-tax" taxRates={taxRates} value={tax} onChange={setTax} /></Field>
          <Field label="Notes" htmlFor="as-notes"><Input id="as-notes" name="notes" /></Field>
          <Checkbox checked={optional} onChange={(e) => setOptional(e.target.checked)} label="Optional line" />
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Add line</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditLine({ quotationId, line, taxRates, currency }: { quotationId: string; line: QuotationLine; taxRates: TaxOption[]; currency: string }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState(() => ({
    description: line.description, quantity: String(Number(line.quantity)), days: String(line.days), unitPrice: String(line.unit_price), discountPercent: String(Number(line.discount_percent)),
    discountAmount: String(line.discount_amount), taxRateId: line.tax_rate_id ?? "", isOptional: line.is_optional, notes: line.notes ?? "",
  }));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((cur) => ({ ...cur, [k]: e.target.value }));
  const taxPct = useMemo(() => {
    if (!f.taxRateId) return 0;
    if (f.taxRateId === line.tax_rate_id) return Number(line.tax_rate_percent);
    const m = taxRates.find((t) => t.id === f.taxRateId)?.label.match(/\(([\d.]+) %\)/);
    return m ? Number(m[1]) : 0;
  }, [f.taxRateId, line.tax_rate_id, line.tax_rate_percent, taxRates]);
  const preview = useMemo(() => {
    try { return computeLine({ quantity: f.quantity || 0, unitPrice: f.unitPrice || 0, discountPercent: f.discountPercent || 0, discountAmount: f.discountAmount || 0, taxRatePercent: taxPct }, currency); } catch { return null; }
  }, [f, taxPct, currency]);
  const qtyChanged = line.equipment_id && Number(f.quantity) !== Number(line.quantity);
  const priceChanged = Number(f.unitPrice) !== Number(line.unit_price);
  const submit = async () => {
    setBusy(true);
    const body: Record<string, unknown> = {
      description: f.description.trim(), quantity: Number(f.quantity), days: Number(f.days), discountPercent: Number(f.discountPercent || 0), discountAmount: f.discountAmount || "0",
      taxRateId: f.taxRateId || null, isOptional: f.isOptional, notes: f.notes.trim() || null,
    };
    if (priceChanged || !line.equipment_id) body.unitPrice = f.unitPrice || "0";
    if (line.equipment_id) delete body.days;
    await run(`edit-${line.id}`, () => api.patch(`/api/v1/rental-quotations/${quotationId}/items/${line.id}`, body), () => { setOpen(false); return "Line updated"; });
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="ghost" aria-label="Edit line"><Pencil className="h-3.5 w-3.5" /></Button></DialogTrigger>
      <DialogContent title="Edit line" description={line.equipment ? `${line.equipment.name} · ${line.equipment.sku}` : "Service / free line"}>
        <div className="space-y-4">
          <Field label="Description" htmlFor="el-desc"><Input id="el-desc" value={f.description} onChange={set("description")} /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Quantity" htmlFor="el-qty"><NumberInput id="el-qty" min={0.01} value={f.quantity} onChange={set("quantity")} /></Field>
            <Field label="Days" htmlFor="el-days" hint={line.equipment_id ? "From the period" : undefined}><NumberInput id="el-days" min={1} step={1} value={f.days} onChange={set("days")} disabled={Boolean(line.equipment_id)} /></Field>
            <Field label="Unit price (period)" htmlFor="el-price" hint={qtyChanged && !priceChanged ? "Re-priced from the catalog on save" : undefined}><NumberInput id="el-price" min={0} value={f.unitPrice} onChange={set("unitPrice")} /></Field>
            <Field label="Discount %" htmlFor="el-dp"><NumberInput id="el-dp" min={0} max={100} value={f.discountPercent} onChange={set("discountPercent")} /></Field>
            <Field label="Discount amount" htmlFor="el-da"><NumberInput id="el-da" min={0} value={f.discountAmount} onChange={set("discountAmount")} /></Field>
            <Field label="VAT" htmlFor="el-tax"><TaxSelect id="el-tax" taxRates={taxRates} value={f.taxRateId} onChange={(v) => setF((c) => ({ ...c, taxRateId: v }))} /></Field>
          </div>
          <Field label="Notes" htmlFor="el-notes"><Input id="el-notes" value={f.notes} onChange={set("notes")} /></Field>
          <Checkbox checked={f.isOptional} onChange={(e) => setF((c) => ({ ...c, isOptional: e.target.checked }))} label="Optional line" />
          {preview ? <p className="rounded-[14px] bg-sunken px-3 py-2 text-xs text-muted num">Preview: net {money(preview.net, currency)} · VAT {money(preview.tax, currency)} · total {money(preview.total, currency)} <span className="text-neutral-400">(stored values are computed by the database)</span></p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit}>Save line</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
