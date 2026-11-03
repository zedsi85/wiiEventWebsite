"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Receipt } from "lucide-react";
import { Badge, Button, DescriptionList, Dialog, DialogContent, Field, Input, Panel, PanelBody, PanelHeader, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { date, money, percent } from "@/lib/format";
import { useMutate } from "@/components/events/ui";

interface Profitability {
  currency: string; contractValue: number; invoicedNet: number; invoicedTotal: number; collected: number; outstanding: number; estimatedCost: number; actualCost: number;
  costBreakdown: Record<string, number>; expectedProfit: number; expectedMarginPercent: number; actualProfit: number; actualMarginPercent: number;
}
interface Invoice { id: string; invoice_number: string | null; draft_reference: string; kind: string; status: string; issue_date: string | null; due_date: string | null; net_total: number; total: number; balance_due: number | null; currency: string }

export function FinanceTab({ projectId, profitability: p, invoices, hasApproved, canInvoice, canSeeInvoices }: { projectId: string; profitability: Profitability | null; invoices: Invoice[]; hasApproved: boolean; canInvoice: boolean; canSeeInvoices: boolean }) {
  const { router } = useMutate();
  const [depositOpen, setDepositOpen] = useState(false);
  const [pct, setPct] = useState("30");
  const [busy, setBusy] = useState(false);
  const cur = p?.currency ?? "TND";
  const create = async (kind: "DEPOSIT" | "FINAL", percentValue?: number) => {
    setBusy(true);
    try {
      const res = await api.post<{ data: { id: string } }>(`/api/v1/events/projects/${projectId}/invoices`, { kind, percent: percentValue });
      toast.success(`${kind === "DEPOSIT" ? "Deposit" : "Final"} invoice created as draft`);
      router.push(`/finance/invoices/${res.data.id}`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); setDepositOpen(false); }
  };
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
      <Panel>
        <PanelHeader title="Profitability" description="Contract value from the approved proposal; costs roll up from approved bills, expenses, timesheets and internal equipment use." />
        <PanelBody>
          {p ? (
            <>
              <DescriptionList columns={3} items={[
                { label: "Contract value", value: <span className="num">{money(p.contractValue, cur)}</span> },
                { label: "Invoiced (net)", value: <span className="num">{money(p.invoicedNet, cur)}</span> },
                { label: "Invoiced (incl. VAT)", value: <span className="num">{money(p.invoicedTotal, cur)}</span> },
                { label: "Collected", value: <span className="num">{money(p.collected, cur)}</span> },
                { label: "Outstanding", value: <span className="num">{money(p.outstanding, cur)}</span> },
                { label: "Uninvoiced", value: <span className="num">{money(Math.max(0, Number(p.contractValue) - Number(p.invoicedNet)), cur)}</span> },
                { label: "Estimated cost", value: <span className="num">{money(p.estimatedCost, cur)}</span> },
                { label: "Expected profit", value: <span className="num">{money(p.expectedProfit, cur)} · {percent(p.expectedMarginPercent)}</span> },
                { label: "Actual cost", value: <span className="num">{money(p.actualCost, cur)}</span> },
                { label: "Actual profit", value: <span className="num">{money(p.actualProfit, cur)} · {percent(p.actualMarginPercent)}</span> },
              ]} />
              {Object.keys(p.costBreakdown ?? {}).length ? (
                <div className="mt-4">
                  <p className="eyebrow mb-1">Actual cost by source</p>
                  <ul className="grid gap-1 sm:grid-cols-2">{Object.entries(p.costBreakdown).map(([k, v]) => <li key={k} className="flex justify-between rounded-[10px] bg-sunken px-3 py-1.5 text-sm"><span>{humanize(k)}</span><span className="num">{money(v, cur)}</span></li>)}</ul>
                </div>
              ) : null}
            </>
          ) : <p className="text-sm text-muted">Profitability is not available.</p>}
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Invoices" actions={canInvoice ? <>
          <Button size="sm" variant="secondary" disabled={!hasApproved} onClick={() => setDepositOpen(true)}>Deposit invoice</Button>
          <Button size="sm" variant="accent" leftIcon={<Receipt className="h-3.5 w-3.5" />} disabled={!hasApproved} loading={busy} onClick={() => { if (confirm("Create the final invoice from the approved proposal? Issued deposits are deducted.")) void create("FINAL"); }}>Final invoice</Button>
        </> : null} />
        <PanelBody flush>
          {!hasApproved ? <p className="px-5 pb-3 text-xs text-muted">Invoices can be created once a proposal is approved.</p> : null}
          {!canSeeInvoices ? <p className="px-5 pb-5 text-sm text-muted">You do not have access to invoices.</p> : invoices.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No invoices yet.</p> : (
            <ul className="divide-y divide-line">
              {invoices.map((i) => (
                <li key={i.id}>
                  <Link href={`/finance/invoices/${i.id}`} className="flex items-center justify-between gap-2 px-5 py-2.5 hover:bg-neutral-050">
                    <span className="text-sm"><span className="font-semibold text-strong">{i.invoice_number ?? i.draft_reference}</span><span className="block text-xs text-muted">{humanize(i.kind)} · {i.issue_date ? `issued ${date(i.issue_date)}` : "draft"}{i.due_date ? ` · due ${date(i.due_date)}` : ""}</span></span>
                    <span className="flex items-center gap-2"><span className="num text-sm">{money(i.total, i.currency)}</span><Badge tone={statusTone(i.status)}>{humanize(i.status)}</Badge></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </PanelBody>
      </Panel>
      <Dialog open={depositOpen} onOpenChange={setDepositOpen}>
        <DialogContent title="Deposit invoice" description="A draft deposit invoice computed on the approved net contract value.">
          <div className="space-y-4">
            <Field label="Deposit percentage" htmlFor="dep-pct" hint={p ? `≈ ${money((Number(p.contractValue) * Number(pct || 0)) / 100, cur)} excl. VAT` : undefined}><Input id="dep-pct" type="number" min={1} max={100} step="1" value={pct} onChange={(e) => setPct(e.target.value)} /></Field>
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setDepositOpen(false)}>Cancel</Button><Button variant="accent" loading={busy} onClick={() => create("DEPOSIT", Number(pct))} disabled={!(Number(pct) > 0 && Number(pct) <= 100)}>Create deposit invoice</Button></div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
