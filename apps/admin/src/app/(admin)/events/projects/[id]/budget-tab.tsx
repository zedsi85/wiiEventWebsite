"use client";

import { useState } from "react";
import { CheckCircle2, GitBranch, Pencil } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, EmptyState, Field, Input, Panel, PanelBody, PanelHeader, Select, Stat, TBody, TD, TH, THead, TR, Table, Textarea, cn, statusTone } from "@wiievent/ui";
import { PROPOSAL_ITEM_CATEGORIES, humanize } from "@wiievent/shared/enums";
import { api } from "@/lib/api-client";
import { dateTime, money, percent } from "@/lib/format";
import { variance } from "@/components/events/lib";
import { ActionButton, opt, useMutate } from "@/components/events/ui";

interface BudgetItem { id: string; category: string; description: string; quantity: number; unit: string; estimated_unit_cost: number; estimated_cost: number; actual_cost: number; revenue: number; notes: string | null; sort_order: number }
interface Budget { id: string; version: number; status: string; currency: string; total_revenue: number; total_estimated_cost: number; total_actual_cost: number; expected_margin_percent: number; notes: string | null; approved_at: string | null; created_at: string; event_budget_items: BudgetItem[] }

function ItemDialog({ budgetId, item, onClose }: { budgetId: string; item: BudgetItem; onClose: () => void }) {
  const { busy, run } = useMutate();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Edit budget line" description="Estimated cost = quantity × unit cost (computed by the database).">
        <form className="space-y-4" onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const r = await run(() => api.patch(`/api/v1/event-budgets/${budgetId}/items/${item.id}`, {
            category: fd.get("category"), description: opt(fd.get("description")), quantity: opt(fd.get("quantity")), estimatedUnitCost: opt(fd.get("estimatedUnitCost")), revenue: opt(fd.get("revenue")), notes: opt(fd.get("notes")) ?? null,
          }), "Line updated");
          if (r) onClose();
        }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category" htmlFor="bi-cat"><Select id="bi-cat" name="category" defaultValue={item.category}>{PROPOSAL_ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
            <Field label="Description" required htmlFor="bi-desc"><Input id="bi-desc" name="description" required defaultValue={item.description} /></Field>
            <Field label={`Quantity (${item.unit})`} htmlFor="bi-qty"><Input id="bi-qty" name="quantity" type="number" min={0} step="0.01" defaultValue={item.quantity} /></Field>
            <Field label="Estimated unit cost" htmlFor="bi-uc"><Input id="bi-uc" name="estimatedUnitCost" type="number" min={0} step="0.001" defaultValue={item.estimated_unit_cost} /></Field>
            <Field label="Revenue" htmlFor="bi-rev"><Input id="bi-rev" name="revenue" type="number" min={0} step="0.001" defaultValue={item.revenue} /></Field>
            <Field label="Notes" htmlFor="bi-notes" className="sm:col-span-2"><Textarea id="bi-notes" name="notes" rows={2} defaultValue={item.notes ?? ""} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Save</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BudgetTab({ projectId, budgets, canWrite, currency }: { projectId: string; budgets: Budget[]; canWrite: boolean; currency: string }) {
  const [selected, setSelected] = useState(budgets[0]?.id ?? "");
  const [editing, setEditing] = useState<BudgetItem | null>(null);
  const b = budgets.find((x) => x.id === selected) ?? budgets[0];
  const hasDraft = budgets.some((x) => x.status === "DRAFT");
  if (!b) return <EmptyState title="No budget yet" description="The budget is created automatically when a proposal is approved — equipment lines are costed with the internal cost policy." />;
  const draft = b.status === "DRAFT";
  const v = variance(b.total_estimated_cost, b.total_actual_cost);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Select value={b.id} onChange={(e) => setSelected(e.target.value)} className="h-10 w-56 text-[13px]" aria-label="Budget version">
            {budgets.map((x) => <option key={x.id} value={x.id}>Budget v{x.version} — {humanize(x.status)}</option>)}
          </Select>
          <Badge tone={statusTone(b.status)}>{humanize(b.status)}</Badge>
          {b.approved_at ? <span className="text-xs text-muted">Approved {dateTime(b.approved_at)}</span> : null}
        </div>
        {canWrite ? (
          <div className="flex gap-2">
            {!hasDraft ? <ActionButton variant="secondary" size="sm" leftIcon={<GitBranch className="h-3.5 w-3.5" />} action={() => api.post(`/api/v1/events/projects/${projectId}/budgets`, {})} success="Draft revision opened">Revise budget</ActionButton> : null}
            {draft ? <ActionButton variant="accent" size="sm" leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />} confirmText="Approve this revision? The current approved budget will be locked." action={() => api.post(`/api/v1/event-budgets/${b.id}/approve`, {})} success="Budget approved">Approve revision</ActionButton> : null}
          </div>
        ) : null}
      </div>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Revenue" value={money(b.total_revenue, currency)} />
        <Stat label="Estimated cost" value={money(b.total_estimated_cost, currency)} hint={`Margin ${percent(b.expected_margin_percent)}`} />
        <Stat label="Actual cost" value={money(b.total_actual_cost, currency)} />
        <Stat label="Variance" value={<span className={cn(v > 0 ? "text-danger-500" : "text-strong")}>{v > 0 ? "+" : ""}{money(v, currency)}</span>} hint={v > 0 ? "Over estimate" : "Within estimate"} />
      </section>
      <Panel>
        <PanelHeader title={`Budget v${b.version} lines`} description={draft ? "Draft: estimates can be edited." : "Estimates are frozen. Actual costs roll up from approved bills, expenses, timesheets and internal equipment."} />
        <PanelBody flush>
          <Table>
            <THead><tr><TH>Category</TH><TH>Description</TH><TH align="right">Qty</TH><TH align="right">Unit cost</TH><TH align="right">Estimated</TH><TH align="right">Actual</TH><TH align="right">Revenue</TH><TH align="right">Variance</TH>{draft && canWrite ? <TH /> : null}</tr></THead>
            <TBody>
              {b.event_budget_items.map((it) => {
                const iv = variance(it.estimated_cost, it.actual_cost);
                return (
                  <TR key={it.id}>
                    <TD><Badge tone="neutral">{humanize(it.category)}</Badge></TD>
                    <TD><span className="text-strong">{it.description}</span>{it.notes ? <span className="block text-xs text-muted">{it.notes}</span> : null}</TD>
                    <TD align="right">{Number(it.quantity)} {it.unit}</TD>
                    <TD align="right">{money(it.estimated_unit_cost, currency)}</TD>
                    <TD align="right">{money(it.estimated_cost, currency)}</TD>
                    <TD align="right">{money(it.actual_cost, currency)}</TD>
                    <TD align="right">{money(it.revenue, currency)}</TD>
                    <TD align="right" className={cn(iv > 0 && "text-danger-500")}>{iv > 0 ? "+" : ""}{money(iv, currency)}</TD>
                    {draft && canWrite ? <TD align="right"><Button size="icon" variant="ghost" aria-label="Edit line" onClick={() => setEditing(it)}><Pencil className="h-3.5 w-3.5" /></Button></TD> : null}
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </PanelBody>
      </Panel>
      {editing ? <ItemDialog budgetId={b.id} item={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
