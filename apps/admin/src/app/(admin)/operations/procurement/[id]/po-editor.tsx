"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Ban, CircleCheck, PackageCheck, Pencil, Plus, Receipt, Send, Trash2 } from "lucide-react";
import { Badge, Button, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, Textarea } from "@wiievent/ui";
import { PROPOSAL_ITEM_CATEGORIES, humanize } from "@wiievent/shared/enums";
import { computeLine } from "@wiievent/shared/money";
import { api } from "@/lib/api-client";
import { money } from "@/lib/format";
import { FormDialog, PdfButton, opt, optNull, useOpsAction } from "@/components/operations/ui";
import { addressFrom, fromLocalInput, outstanding, poActions, toLocalInput, type PostalAddress } from "@/server/modules/operations/helpers";

export interface PoItem {
  id: string; rate_card_id: string | null; description: string; category: string; quantity: number; unit: string; unit_cost: number; discount_percent: number; discount_amount: number;
  tax_rate_id: string | null; tax_rate_percent: number; gross: number; discount: number; net: number; tax: number; total: number; received_quantity: number; sort_order: number;
}
export interface RateCardOption { id: string; name: string; unit: string; unit_cost: number; currency: string; service: { name: string; category: string } | null }
export interface TaxRateOption { id: string; name: string; rate_percent: number; is_default: boolean }
interface Perms { write: boolean; approve: boolean; bills: boolean }

/* ───────── Actions bar ───────── */

export function PoActions({ po, lineCount, perms }: { po: { id: string; po_number: string; status: string }; lineCount: number; perms: Perms }) {
  const { busy, run } = useOpsAction();
  const a = poActions(po.status, lineCount);
  const go = (status: string, msg: string, ask?: string) => {
    if (ask && !confirm(ask)) return;
    void run(status, () => api.post(`/api/v1/procurement/orders/${po.id}/transition`, { status }), msg);
  };
  return (
    <>
      <PdfButton url={`/api/v1/procurement/orders/${po.id}/pdf`} />
      {perms.bills && ["CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED"].includes(po.status) ? (
        <Link href={`/finance/bills/new?purchaseOrderId=${po.id}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-card px-5 text-sm font-semibold text-strong hover:bg-neutral-050"><Receipt className="h-4 w-4" />Record supplier bill</Link>
      ) : null}
      {perms.approve && a.cancel ? <Button variant="ghost" loading={busy === "CANCELLED"} leftIcon={<Ban className="h-4 w-4" />} onClick={() => go("CANCELLED", "Purchase order cancelled", `Cancel ${po.po_number}?`)}>Cancel</Button> : null}
      {perms.approve && po.status === "DRAFT" ? (
        <Button variant="accent" disabled={!a.send} title={a.send ? undefined : "Add at least one line first"} loading={busy === "SENT"} leftIcon={<Send className="h-4 w-4" />} onClick={() => go("SENT", "Purchase order sent", `Send ${po.po_number} to the supplier? Lines will be frozen.`)}>Approve & send</Button>
      ) : null}
      {perms.approve && a.confirm ? <Button variant="accent" loading={busy === "CONFIRMED"} leftIcon={<CircleCheck className="h-4 w-4" />} onClick={() => go("CONFIRMED", "Supplier confirmation recorded")}>Supplier confirmed</Button> : null}
    </>
  );
}

/* ───────── Header ───────── */

export function PoHeaderDialog({ po, targets }: {
  po: { id: string; status: string; event_project_id: string | null; rental_order_id: string | null; expected_delivery_at: string | null; delivery_address: unknown; payment_terms: string | null; notes: string | null; internal_notes: string | null };
  targets: { projects: { id: string; label: string }[]; orders: { id: string; label: string }[] };
}) {
  const draft = po.status === "DRAFT";
  const a = (po.delivery_address ?? {}) as PostalAddress;
  return (
    <FormDialog
      trigger={<Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit details</Button>}
      title="Purchase order details" size="lg" success="Purchase order updated"
      onSubmit={(fd) => api.patch(`/api/v1/procurement/orders/${po.id}`, {
        ...(draft ? { eventProjectId: optNull(fd, "eventProjectId"), rentalOrderId: optNull(fd, "rentalOrderId") } : {}),
        expectedDeliveryAt: fromLocalInput(opt(fd, "expectedDeliveryAt")) ?? null,
        deliveryAddress: addressFrom({ line1: opt(fd, "line1"), line2: opt(fd, "line2"), city: opt(fd, "city"), postalCode: opt(fd, "postalCode") }) ?? null,
        paymentTerms: optNull(fd, "paymentTerms"), notes: optNull(fd, "notes"), internalNotes: optNull(fd, "internalNotes"),
      })}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {draft ? <>
          <Field label="Event project" htmlFor="ph-prj"><Select id="ph-prj" name="eventProjectId" defaultValue={po.event_project_id ?? ""}><option value="">—</option>{targets.projects.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
          <Field label="Rental order" htmlFor="ph-ord"><Select id="ph-ord" name="rentalOrderId" defaultValue={po.rental_order_id ?? ""}><option value="">—</option>{targets.orders.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
        </> : null}
        <Field label="Expected delivery" htmlFor="ph-exp"><Input id="ph-exp" name="expectedDeliveryAt" type="datetime-local" defaultValue={toLocalInput(po.expected_delivery_at)} /></Field>
        <Field label="Payment terms" htmlFor="ph-terms"><Input id="ph-terms" name="paymentTerms" defaultValue={po.payment_terms ?? ""} /></Field>
        <Field label="Delivery address" htmlFor="ph-l1" className="sm:col-span-2"><Input id="ph-l1" name="line1" defaultValue={a.line1 ?? ""} /></Field>
        <Field label="Complement" htmlFor="ph-l2"><Input id="ph-l2" name="line2" defaultValue={a.line2 ?? ""} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="City" htmlFor="ph-city"><Input id="ph-city" name="city" defaultValue={a.city ?? ""} /></Field>
          <Field label="Postal code" htmlFor="ph-pc"><Input id="ph-pc" name="postalCode" defaultValue={a.postalCode ?? ""} /></Field>
        </div>
        <Field label="Notes (printed on the PO)" htmlFor="ph-notes" className="sm:col-span-2"><Textarea id="ph-notes" name="notes" rows={2} defaultValue={po.notes ?? ""} /></Field>
        <Field label="Internal notes" htmlFor="ph-int" className="sm:col-span-2"><Textarea id="ph-int" name="internalNotes" rows={2} defaultValue={po.internal_notes ?? ""} /></Field>
      </div>
    </FormDialog>
  );
}

/* ───────── Line dialog ───────── */

function LineDialog({ poId, item, rateCards, taxRates, currency }: { poId: string; item?: PoItem; rateCards: RateCardOption[]; taxRates: TaxRateOption[]; currency: string }) {
  const defaultTax = taxRates.find((t) => t.is_default)?.id ?? "";
  const [v, setV] = useState({
    rateCardId: item?.rate_card_id ?? "", description: item?.description ?? "", category: item?.category ?? "SUPPLIER", quantity: item ? String(item.quantity) : "1", unit: item?.unit ?? "unit",
    unitCost: item ? String(item.unit_cost) : "", discountPercent: item ? String(item.discount_percent) : "0", discountAmount: item ? String(item.discount_amount) : "0", taxRateId: item ? item.tax_rate_id ?? "" : defaultTax,
  });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const pickCard = (id: string) => {
    const c = rateCards.find((r) => r.id === id);
    setV((s) => ({ ...s, rateCardId: id, ...(c ? { description: c.name, unit: c.unit, unitCost: String(c.unit_cost), category: c.service?.category ?? s.category } : {}) }));
  };
  const preview = useMemo(() => {
    try {
      const rate = taxRates.find((t) => t.id === v.taxRateId)?.rate_percent ?? 0;
      return computeLine({ quantity: v.quantity || 0, unitPrice: v.unitCost || 0, discountPercent: v.discountPercent || 0, discountAmount: v.discountAmount || 0, taxRatePercent: rate }, currency);
    } catch { return null; }
  }, [v, taxRates, currency]);
  return (
    <FormDialog
      trigger={item ? <Button size="sm" variant="ghost" aria-label="Edit line"><Pencil className="h-3.5 w-3.5" /></Button> : <Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add line</Button>}
      title={item ? "Edit line" : "New line"} size="lg" submitLabel={item ? "Save line" : "Add line"} success={item ? "Line updated" : "Line added"}
      onSubmit={async () => {
        const body = {
          rateCardId: v.rateCardId || null, description: v.description, category: v.category, quantity: Number(v.quantity), unit: v.unit, unitCost: v.unitCost,
          discountPercent: Number(v.discountPercent || 0), discountAmount: v.discountAmount || "0", taxRateId: v.taxRateId || null,
        };
        if (item) await api.patch(`/api/v1/procurement/orders/${poId}/items/${item.id}`, body);
        else await api.post(`/api/v1/procurement/orders/${poId}/items`, body);
      }}
    >
      {rateCards.length ? (
        <Field label="Prefill from rate card" htmlFor="ln-card">
          <Select id="ln-card" value={v.rateCardId} onChange={(e) => pickCard(e.target.value)}>
            <option value="">Manual line</option>
            {rateCards.map((r) => <option key={r.id} value={r.id}>{r.name} — {money(r.unit_cost, r.currency)} / {r.unit}</option>)}
          </Select>
        </Field>
      ) : <p className="text-xs text-muted">This supplier has no active rate cards; enter the line manually.</p>}
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Description" required htmlFor="ln-desc" className="sm:col-span-3"><Input id="ln-desc" required value={v.description} onChange={set("description")} /></Field>
        <Field label="Category" htmlFor="ln-cat"><Select id="ln-cat" value={v.category} onChange={set("category")}>{PROPOSAL_ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
        <Field label="Quantity" required htmlFor="ln-qty"><Input id="ln-qty" required type="number" min="0.01" step="0.01" value={v.quantity} onChange={set("quantity")} /></Field>
        <Field label="Unit" required htmlFor="ln-unit"><Input id="ln-unit" required value={v.unit} onChange={set("unit")} /></Field>
        <Field label={`Unit cost (${currency})`} required htmlFor="ln-cost"><Input id="ln-cost" required inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" value={v.unitCost} onChange={set("unitCost")} /></Field>
        <Field label="VAT" htmlFor="ln-tax"><Select id="ln-tax" value={v.taxRateId} onChange={set("taxRateId")}><option value="">No VAT</option>{taxRates.map((t) => <option key={t.id} value={t.id}>{t.name} ({Number(t.rate_percent)} %)</option>)}</Select></Field>
        <Field label="Discount %" htmlFor="ln-dp"><Input id="ln-dp" type="number" min="0" max="100" step="0.01" value={v.discountPercent} onChange={set("discountPercent")} /></Field>
        <Field label={`Discount (${currency})`} htmlFor="ln-da"><Input id="ln-da" inputMode="decimal" pattern="^\d+(\.\d{1,3})?$" value={v.discountAmount} onChange={set("discountAmount")} /></Field>
      </div>
      {preview ? (
        <p className="rounded-[12px] bg-sunken px-3 py-2 text-xs text-muted">
          Preview — net <span className="num text-strong">{money(preview.net, currency)}</span> · VAT <span className="num text-strong">{money(preview.tax, currency)}</span> · total <span className="num font-semibold text-strong">{money(preview.total, currency)}</span>. Stored totals are computed by the database.
        </p>
      ) : null}
    </FormDialog>
  );
}

/* ───────── Receive dialog ───────── */

function ReceiveDialog({ poId, items }: { poId: string; items: PoItem[] }) {
  const [all, setAll] = useState(true);
  return (
    <FormDialog
      trigger={<Button variant="accent" leftIcon={<PackageCheck className="h-4 w-4" />}>Receive goods</Button>}
      title="Goods receipt" description="Record what was delivered. Completing every line marks the order RECEIVED and fulfils the event requirement." size="lg" submitLabel="Record receipt" success="Receipt recorded"
      onSubmit={(fd) => api.post(`/api/v1/procurement/orders/${poId}/receive`, all ? {} : { lines: items.map((it) => ({ itemId: it.id, receivedQuantity: Number(opt(fd, `rq-${it.id}`) ?? it.received_quantity) })) })}
    >
      <div className="flex gap-2">
        <Button size="sm" variant={all ? "primary" : "secondary"} onClick={() => setAll(true)}>Everything received</Button>
        <Button size="sm" variant={!all ? "primary" : "secondary"} onClick={() => setAll(false)}>Per line</Button>
      </div>
      {!all ? (
        <Table>
          <THead><tr><TH>Line</TH><TH align="right">Ordered</TH><TH align="right">Received so far</TH><TH align="right">Received total</TH></tr></THead>
          <TBody>
            {items.map((it) => (
              <TR key={it.id}>
                <TD className="text-sm">{it.description}</TD>
                <TD align="right" className="num">{Number(it.quantity)} {it.unit}</TD>
                <TD align="right" className="num text-muted">{Number(it.received_quantity)}</TD>
                <TD align="right"><Input name={`rq-${it.id}`} type="number" min={0} max={Number(it.quantity)} step="0.01" defaultValue={String(Number(it.received_quantity))} className="h-9 w-28 text-right" aria-label={`Received quantity for ${it.description}`} /></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      ) : <p className="text-sm text-muted">All {items.length} lines will be marked as fully received.</p>}
    </FormDialog>
  );
}

/* ───────── Lines ───────── */

export function PoLines({ po, items, rateCards, taxRates, perms }: {
  po: { id: string; status: string; currency: string; subtotal: number; discount_total: number; net_total: number; tax_total: number; total: number };
  items: PoItem[]; rateCards: RateCardOption[]; taxRates: TaxRateOption[]; perms: Perms;
}) {
  const { busy, run } = useOpsAction();
  const a = poActions(po.status, items.length);
  const editable = a.edit && perms.write;
  const receiving = ["CONFIRMED", "PARTIALLY_RECEIVED", "RECEIVED"].includes(po.status);
  const cur = po.currency;
  return (
    <Panel>
      <PanelHeader
        title="Lines"
        description={editable ? "Lines can be edited until the order is sent." : po.status === "DRAFT" ? undefined : "Lines are frozen once the order has been sent."}
        actions={<span className="flex gap-2">
          {perms.write && a.receive && items.length ? <ReceiveDialog poId={po.id} items={items} /> : null}
          {editable ? <LineDialog poId={po.id} rateCards={rateCards} taxRates={taxRates} currency={cur} /> : null}
        </span>}
      />
      <PanelBody flush>
        {items.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No lines yet{editable ? " — add the first one." : "."}</p> : (
          <Table>
            <THead><tr>
              <TH>Description</TH><TH align="right">Qty</TH><TH align="right">Unit cost</TH><TH align="right">Discount</TH><TH align="right">VAT</TH><TH align="right">Total</TH>
              {receiving ? <TH align="right">Received</TH> : null}
              {editable ? <TH /> : null}
            </tr></THead>
            <TBody>
              {items.map((it) => {
                const left = outstanding(it.quantity, it.received_quantity);
                return (
                  <TR key={it.id}>
                    <TD><span className="block font-semibold text-strong">{it.description}</span><span className="block text-[11px] text-muted">{humanize(it.category)}</span></TD>
                    <TD align="right" className="num">{Number(it.quantity)} <span className="text-xs text-muted">{it.unit}</span></TD>
                    <TD align="right" className="num">{money(it.unit_cost, cur)}</TD>
                    <TD align="right" className="num text-xs">{Number(it.discount) > 0 ? money(it.discount, cur) : "—"}</TD>
                    <TD align="right" className="num text-xs">{Number(it.tax_rate_percent)} %</TD>
                    <TD align="right" className="num font-semibold">{money(it.total, cur)}</TD>
                    {receiving ? <TD align="right">{left === 0 ? <Badge tone="success">{Number(it.received_quantity)}</Badge> : <span className="num text-xs">{Number(it.received_quantity)} / {Number(it.quantity)}</span>}</TD> : null}
                    {editable ? (
                      <TD align="right">
                        <span className="inline-flex gap-1">
                          <LineDialog poId={po.id} item={it} rateCards={rateCards} taxRates={taxRates} currency={cur} />
                          <Button size="sm" variant="ghost" aria-label="Delete line" loading={busy === it.id} onClick={() => confirm("Delete this line?") && run(it.id, () => api.delete(`/api/v1/procurement/orders/${po.id}/items/${it.id}`), "Line deleted")}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </span>
                      </TD>
                    ) : null}
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
        <div className="flex justify-end border-t border-line px-5 py-4">
          <dl className="w-72 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd className="num">{money(po.subtotal, cur)}</dd></div>
            {Number(po.discount_total) > 0 ? <div className="flex justify-between"><dt className="text-muted">Discount</dt><dd className="num">−{money(po.discount_total, cur)}</dd></div> : null}
            <div className="flex justify-between"><dt className="text-muted">Net (HT)</dt><dd className="num">{money(po.net_total, cur)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">VAT</dt><dd className="num">{money(po.tax_total, cur)}</dd></div>
            <div className="flex justify-between border-t border-ink-900 pt-2 text-base font-semibold text-strong"><dt>Total TTC</dt><dd className="num">{money(po.total, cur)}</dd></div>
          </dl>
        </div>
      </PanelBody>
    </Panel>
  );
}
