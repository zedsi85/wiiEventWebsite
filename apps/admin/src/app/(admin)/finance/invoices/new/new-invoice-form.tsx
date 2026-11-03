"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Field, Input, Panel, PanelBody, PanelHeader, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from "@wiievent/ui";
import { BUSINESS_DIVISIONS, INVOICE_KINDS, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";

type Source = "RENTAL_ORDER" | "EVENT_PROJECT" | "MANUAL";
interface Opt { id: string; label: string; status?: string; customerId?: string; hasApprovedProposal?: boolean }

export function NewInvoiceForm({ initialSource, customers, orders, projects, defaults }: {
  initialSource: Source; customers: Opt[]; orders: Opt[]; projects: Opt[]; defaults: { rentalOrderId?: string; eventProjectId?: string; customerId?: string };
}) {
  const router = useRouter();
  const [source, setSource] = useState<Source>(initialSource);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState(defaults.rentalOrderId ?? "");
  const [orderKind, setOrderKind] = useState("FINAL");
  const [projectId, setProjectId] = useState(defaults.eventProjectId ?? "");
  const [projectKind, setProjectKind] = useState("DEPOSIT");
  const [depositPercent, setDepositPercent] = useState("30");

  const create = async (body: Record<string, unknown>) => {
    setBusy(true); setError(null);
    try {
      const res = await api.post<{ data: { id: string } }>("/api/v1/invoices", body, { idempotencyKey: crypto.randomUUID() });
      toast.success("Draft invoice created");
      router.push(`/finance/invoices/${res.data.id}`);
      router.refresh();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  const submitManual = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => { const x = fd.get(k); return typeof x === "string" && x.trim() ? x.trim() : undefined; };
    void create({ source: "MANUAL", customerId: v("customerId"), division: v("division"), kind: v("kind"), issueDate: v("issueDate"), dueDate: v("dueDate"), paymentTerms: v("paymentTerms"), notes: v("notes") });
  };

  const project = projects.find((p) => p.id === projectId);

  return (
    <Panel className="max-w-3xl">
      <PanelHeader title="Source" description="Choose where the invoice lines come from." />
      <PanelBody>
        <Tabs value={source} onValueChange={(v) => { setSource(v as Source); setError(null); }}>
          <TabsList>
            <TabsTrigger value="RENTAL_ORDER">Rental order</TabsTrigger>
            <TabsTrigger value="EVENT_PROJECT">Event project</TabsTrigger>
            <TabsTrigger value="MANUAL">Manual</TabsTrigger>
          </TabsList>

          <TabsContent value="RENTAL_ORDER" className="mt-5 space-y-4">
            <p className="text-sm text-muted">FINAL copies the order lines and uninvoiced incident charges and nets previously issued deposit invoices. DEPOSIT bills the deposit percentage of the rental policy.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Rental order" required htmlFor="ni-order">
                <Select id="ni-order" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                  <option value="">Choose an order…</option>
                  {orders.map((o) => <option key={o.id} value={o.id}>{o.label} ({humanize(o.status ?? "")})</option>)}
                </Select>
              </Field>
              <Field label="Kind" htmlFor="ni-okind">
                <Select id="ni-okind" value={orderKind} onChange={(e) => setOrderKind(e.target.value)}>
                  <option value="FINAL">Final invoice</option><option value="DEPOSIT">Deposit invoice (acompte)</option><option value="PROFORMA">Proforma</option><option value="STANDARD">Standard</option>
                </Select>
              </Field>
            </div>
            <div className="flex justify-end"><Button variant="accent" loading={busy} disabled={!orderId} onClick={() => create({ source: "RENTAL_ORDER", rentalOrderId: orderId, kind: orderKind })}>Create draft</Button></div>
          </TabsContent>

          <TabsContent value="EVENT_PROJECT" className="mt-5 space-y-4">
            <p className="text-sm text-muted">Built from the approved proposal version. A DEPOSIT invoice bills a percentage of the approved net total; FINAL copies the proposal lines and nets issued deposit invoices.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Event project" required htmlFor="ni-proj" className="sm:col-span-3">
                <Select id="ni-proj" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                  <option value="">Choose a project…</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.label}{p.hasApprovedProposal ? "" : " — no approved proposal"}</option>)}
                </Select>
              </Field>
              <Field label="Kind" htmlFor="ni-pkind">
                <Select id="ni-pkind" value={projectKind} onChange={(e) => setProjectKind(e.target.value)}>
                  <option value="DEPOSIT">Deposit invoice (acompte)</option><option value="FINAL">Final invoice</option><option value="PROFORMA">Proforma</option>
                </Select>
              </Field>
              {projectKind === "DEPOSIT" ? (
                <Field label="Deposit %" htmlFor="ni-pct"><Input id="ni-pct" type="number" min={1} max={100} step="0.01" value={depositPercent} onChange={(e) => setDepositPercent(e.target.value)} /></Field>
              ) : null}
            </div>
            {project && !project.hasApprovedProposal ? <p className="text-sm text-danger-500">This project has no approved proposal yet; it cannot be invoiced from the proposal.</p> : null}
            <div className="flex justify-end">
              <Button variant="accent" loading={busy} disabled={!projectId} onClick={() => create({ source: "EVENT_PROJECT", eventProjectId: projectId, kind: projectKind, percent: projectKind === "DEPOSIT" ? Number(depositPercent) : 100 })}>Create draft</Button>
            </div>
          </TabsContent>

          <TabsContent value="MANUAL" className="mt-5">
            <form onSubmit={submitManual} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Customer" required htmlFor="ni-cust" className="sm:col-span-2">
                  <Select id="ni-cust" name="customerId" defaultValue={defaults.customerId ?? ""} required>
                    <option value="">Choose a customer…</option>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </Select>
                </Field>
                <Field label="Division" required htmlFor="ni-div"><Select id="ni-div" name="division" defaultValue="EVENT_PRODUCTION">{BUSINESS_DIVISIONS.map((d) => <option key={d} value={d}>{humanize(d)}</option>)}</Select></Field>
                <Field label="Kind" htmlFor="ni-kind"><Select id="ni-kind" name="kind" defaultValue="STANDARD">{INVOICE_KINDS.map((k) => <option key={k} value={k}>{humanize(k)}</option>)}</Select></Field>
                <Field label="Issue date" hint="Defaults to the day of issue" htmlFor="ni-issue"><Input id="ni-issue" type="date" name="issueDate" /></Field>
                <Field label="Due date" hint="Defaults to the payment terms setting" htmlFor="ni-due"><Input id="ni-due" type="date" name="dueDate" /></Field>
                <Field label="Payment terms" htmlFor="ni-terms" className="sm:col-span-2"><Input id="ni-terms" name="paymentTerms" placeholder="Paiement à 30 jours par virement" maxLength={500} /></Field>
                <Field label="Notes (printed)" htmlFor="ni-notes" className="sm:col-span-2"><Textarea id="ni-notes" name="notes" rows={2} /></Field>
              </div>
              <div className="flex justify-end"><Button type="submit" variant="accent" loading={busy}>Create draft</Button></div>
            </form>
          </TabsContent>
        </Tabs>
        {error ? <p className="mt-4 text-sm text-danger-500">{error}</p> : null}
      </PanelBody>
    </Panel>
  );
}
