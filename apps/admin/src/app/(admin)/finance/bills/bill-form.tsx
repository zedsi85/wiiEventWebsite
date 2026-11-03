"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Field, Input, Panel, PanelBody, Select, Textarea } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";
import { money } from "@/lib/format";

type Opt = { id: string; label: string };
export interface BillValues {
  id?: string; billNumber?: string; supplierId?: string; purchaseOrderId?: string | null; poNumber?: string; eventProjectId?: string | null; rentalOrderId?: string | null;
  billDate?: string; dueDate?: string | null; netTotal?: number | string; taxTotal?: number | string; category?: string | null; description?: string | null; notes?: string | null;
}

const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });
const toMil = (v: string) => Math.round(Number(v.replace(",", ".")) * 1000) || 0;

/** Create (no `bill.id`) or edit a supplier bill. Amount fields are disabled when `amountsLocked`. */
export function BillForm({ suppliers, projects, orders, prefill, bill, amountsLocked = false, onDone }: {
  suppliers: Opt[]; projects: Opt[]; orders: Opt[]; prefill?: BillValues; bill?: BillValues; amountsLocked?: boolean; onDone?: () => void;
}) {
  const router = useRouter();
  const v = bill ?? prefill ?? {};
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [net, setNet] = useState(v.netTotal != null ? Number(v.netTotal).toFixed(3) : "");
  const [tax, setTax] = useState(v.taxTotal != null ? Number(v.taxTotal).toFixed(3) : "0.000");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => { const x = fd.get(k); return typeof x === "string" && x.trim() ? x.trim() : null; };
    setBusy(true); setError(null);
    try {
      const common = { eventProjectId: s("eventProjectId"), rentalOrderId: s("rentalOrderId"), dueDate: s("dueDate"), category: s("category"), description: s("description"), notes: s("notes") };
      const amounts = amountsLocked ? {} : { billNumber: s("billNumber") ?? "", supplierId: s("supplierId") ?? "", billDate: s("billDate") ?? undefined, netTotal: net.replace(",", "."), taxTotal: (tax || "0").replace(",", ".") };
      if (bill?.id) {
        await api.patch(`/api/v1/finance/bills/${bill.id}`, { ...common, ...amounts });
        toast.success("Bill updated"); onDone?.(); router.refresh();
      } else {
        const res = await api.post<{ data: { id: string } }>("/api/v1/finance/bills", { ...common, ...amounts, purchaseOrderId: v.purchaseOrderId ?? null, status: fd.get("status") === "DRAFT" ? "DRAFT" : "RECEIVED" }, { idempotencyKey: crypto.randomUUID() });
        toast.success("Bill recorded"); router.push(`/finance/bills/${res.data.id}`); router.refresh();
      }
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  const form = (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Supplier" required htmlFor="bf-sup">
          <Select id="bf-sup" name="supplierId" defaultValue={v.supplierId ?? ""} required disabled={amountsLocked || Boolean(v.purchaseOrderId && !bill)}>
            <option value="">Choose a supplier…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
          {v.purchaseOrderId && !bill ? <input type="hidden" name="supplierId" value={v.supplierId ?? ""} /> : null}
        </Field>
        <Field label="Supplier's bill number" required htmlFor="bf-num"><Input id="bf-num" name="billNumber" defaultValue={v.billNumber ?? ""} required maxLength={80} disabled={amountsLocked} /></Field>
        <Field label="Bill date" htmlFor="bf-date"><Input id="bf-date" type="date" name="billDate" defaultValue={v.billDate ?? todayIso()} disabled={amountsLocked} /></Field>
        <Field label="Due date" htmlFor="bf-due" hint="Empty = bill date + supplier payment terms"><Input id="bf-due" type="date" name="dueDate" defaultValue={v.dueDate ?? ""} /></Field>
        <Field label="Net amount (HT)" required htmlFor="bf-net"><Input id="bf-net" inputMode="decimal" value={net} onChange={(e) => setNet(e.target.value)} required className="num" disabled={amountsLocked} /></Field>
        <Field label="VAT amount" htmlFor="bf-tax"><Input id="bf-tax" inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} className="num" disabled={amountsLocked} /></Field>
        <p className="sm:col-span-2 text-sm text-muted num">Total TTC: <span className="font-semibold text-strong">{money((toMil(net) + toMil(tax)) / 1000)}</span> (stored by the database as net + VAT)</p>
        <Field label="Event project" htmlFor="bf-proj"><Select id="bf-proj" name="eventProjectId" defaultValue={v.eventProjectId ?? ""}><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select></Field>
        <Field label="Rental order" htmlFor="bf-order"><Select id="bf-order" name="rentalOrderId" defaultValue={v.rentalOrderId ?? ""}><option value="">—</option>{orders.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</Select></Field>
        <Field label="Cost category" htmlFor="bf-cat" hint="Used on cost allocations (e.g. CATERING, SECURITY)"><Input id="bf-cat" name="category" defaultValue={v.category ?? ""} maxLength={60} /></Field>
        {!bill ? (
          <Field label="Initial status" htmlFor="bf-status"><Select id="bf-status" name="status" defaultValue="RECEIVED"><option value="RECEIVED">Received (awaiting approval)</option><option value="DRAFT">Draft</option></Select></Field>
        ) : <div />}
        <Field label="Description" htmlFor="bf-desc" className="sm:col-span-2"><Input id="bf-desc" name="description" defaultValue={v.description ?? ""} maxLength={1000} /></Field>
        <Field label="Notes" htmlFor="bf-notes" className="sm:col-span-2"><Textarea id="bf-notes" name="notes" rows={2} defaultValue={v.notes ?? ""} /></Field>
      </div>
      {v.poNumber ? <p className="text-xs text-muted">Linked to purchase order {v.poNumber}.</p> : null}
      {error ? <p className="text-sm text-danger-500">{error}</p> : null}
      <div className="flex justify-end gap-2">
        {bill ? <Button variant="secondary" onClick={() => onDone?.()}>Cancel</Button> : <Button variant="secondary" onClick={() => router.push("/finance/bills")}>Cancel</Button>}
        <Button type="submit" variant="accent" loading={busy}>{bill ? "Save" : "Record bill"}</Button>
      </div>
    </form>
  );
  return bill ? form : <Panel className="max-w-3xl"><PanelBody className="pt-5">{form}</PanelBody></Panel>;
}
