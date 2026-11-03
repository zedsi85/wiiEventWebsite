"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Calculator, Plus } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table } from "@wiievent/ui";
import { CUSTOMER_TYPES, humanize } from "@wiievent/shared/enums";
import { catalog as cat } from "@wiievent/validation";
import { api } from "@/lib/api-client";
import { date, money } from "@/lib/format";
import { tunisToday } from "@/components/catalog/utils";
import { localToIso, opt, stockErrorMessage } from "@/components/inventory/feedback";

export interface PriceRow { id: string; currency: string; daily_price: number; weekend_price: number | null; weekly_price: number | null; monthly_price: number | null; deposit_amount: number; valid_from: string; valid_to: string | null; is_active: boolean }

export function PriceHistoryPanel({ equipmentId, rows, currentId, canPrice }: { equipmentId: string; rows: PriceRow[]; currentId: string | null; canPrice: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.post(`/api/v1/equipment/${equipmentId}/pricing`, {
        dailyPrice: opt(fd.get("dailyPrice")), weekendPrice: opt(fd.get("weekendPrice")) ?? null, weeklyPrice: opt(fd.get("weeklyPrice")) ?? null, monthlyPrice: opt(fd.get("monthlyPrice")) ?? null,
        depositAmount: opt(fd.get("depositAmount")) ?? "0", validFrom: fd.get("validFrom"), validTo: opt(fd.get("validTo")) ?? null, currency: "TND",
      }, { idempotencyKey: crypto.randomUUID() });
      toast.success("Price row added"); setOpen(false); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  const latest = rows[0];
  return (
    <Panel>
      <PanelHeader title="Price grid" description="The newest active row valid on the rental start date is used. Rows are never edited: add a new one with its start date." actions={canPrice ? (
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
          <DialogTrigger asChild><Button size="sm" variant="accent" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add price</Button></DialogTrigger>
          <DialogContent title="New price row" description="Amounts in TND for one unit.">
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Daily" required htmlFor="pr-d"><Input id="pr-d" name="dailyPrice" inputMode="decimal" required defaultValue={latest ? String(latest.daily_price) : ""} /></Field>
                <Field label="Weekend (Fri/Sat start, ≤ 3 days)" htmlFor="pr-we"><Input id="pr-we" name="weekendPrice" inputMode="decimal" defaultValue={latest?.weekend_price != null ? String(latest.weekend_price) : ""} /></Field>
                <Field label="Weekly (7 days)" htmlFor="pr-w"><Input id="pr-w" name="weeklyPrice" inputMode="decimal" defaultValue={latest?.weekly_price != null ? String(latest.weekly_price) : ""} /></Field>
                <Field label="Monthly (28 days)" htmlFor="pr-m"><Input id="pr-m" name="monthlyPrice" inputMode="decimal" defaultValue={latest?.monthly_price != null ? String(latest.monthly_price) : ""} /></Field>
                <Field label="Deposit per unit" htmlFor="pr-dep"><Input id="pr-dep" name="depositAmount" inputMode="decimal" defaultValue={latest ? String(latest.deposit_amount) : "0"} /></Field>
                <div />
                <Field label="Valid from" required htmlFor="pr-from"><Input id="pr-from" name="validFrom" type="date" required defaultValue={tunisToday()} /></Field>
                <Field label="Valid to" htmlFor="pr-to"><Input id="pr-to" name="validTo" type="date" /></Field>
              </div>
              {error ? <p className="text-sm text-danger-500">{error}</p> : null}
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Add price</Button></div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null} />
      <PanelBody flush>
        {rows.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No pricing yet — this item cannot be quoted until a price row exists.</p> : (
          <Table>
            <THead><tr><TH>Valid</TH><TH align="right">Daily</TH><TH align="right">Weekend</TH><TH align="right">Weekly</TH><TH align="right">Monthly</TH><TH align="right">Deposit</TH><TH align="right" /></tr></THead>
            <TBody>
              {rows.map((p) => (
                <TR key={p.id} className={p.id === currentId ? "bg-voltage-050/40" : undefined}>
                  <TD className="text-xs num">{date(p.valid_from)} → {p.valid_to ? date(p.valid_to) : "open"}</TD>
                  <TD align="right" className="num font-semibold">{money(p.daily_price, p.currency)}</TD>
                  <TD align="right" className="num">{money(p.weekend_price, p.currency)}</TD>
                  <TD align="right" className="num">{money(p.weekly_price, p.currency)}</TD>
                  <TD align="right" className="num">{money(p.monthly_price, p.currency)}</TD>
                  <TD align="right" className="num">{money(p.deposit_amount, p.currency)}</TD>
                  <TD align="right">{p.id === currentId ? <Badge tone="success">Current</Badge> : !p.is_active ? <Badge tone="neutral">Inactive</Badge> : p.valid_from > tunisToday() ? <Badge tone="voltage">Scheduled</Badge> : <Badge tone="neutral">Past</Badge>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}

interface PriceResult { days: number; basePeriodPrice: string; adjustmentPercent: number; unitPeriodPrice: string; lineTotal: string; depositPerUnit: string; currency: string }

/** Runs the authoritative SQL pricing (price_rental_line) for a period — what quotations will use. */
export function PriceCalculator({ equipmentId }: { equipmentId: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PriceResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null); setResult(null);
    try {
      const res = await api.post<{ data: PriceResult }>("/api/v1/catalog/price", { equipmentId, startsAt: localToIso(fd.get("startsAt")), endsAt: localToIso(fd.get("endsAt")), quantity: Number(fd.get("quantity") || 1), customerType: opt(fd.get("customerType")) });
      setResult(res.data);
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Panel>
      <PanelHeader title="Price check" description="Same computation as quotations: grid + applicable rules." />
      <PanelBody>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <Field label="Start" required htmlFor="pc-s"><Input id="pc-s" name="startsAt" type="datetime-local" required /></Field>
          <Field label="End" required htmlFor="pc-e"><Input id="pc-e" name="endsAt" type="datetime-local" required /></Field>
          <Field label="Quantity" htmlFor="pc-q"><Input id="pc-q" name="quantity" type="number" min={1} defaultValue="1" /></Field>
          <Field label="Customer type" htmlFor="pc-ct"><Select id="pc-ct" name="customerType" defaultValue=""><option value="">Any</option>{CUSTOMER_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
          <div className="sm:col-span-2 flex justify-end"><Button type="submit" variant="secondary" loading={busy} leftIcon={<Calculator className="h-4 w-4" />}>Compute</Button></div>
        </form>
        {error ? <p className="mt-3 text-sm text-danger-500">{error}</p> : null}
        {result ? (
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-[14px] bg-sunken p-4 text-sm">
            <dt className="text-muted">Billable days</dt><dd className="num text-right">{result.days}</dd>
            <dt className="text-muted">Grid price / unit</dt><dd className="num text-right">{money(result.basePeriodPrice, result.currency)}</dd>
            <dt className="text-muted">Rules</dt><dd className="num text-right">{result.adjustmentPercent > 0 ? "+" : ""}{result.adjustmentPercent} %</dd>
            <dt className="text-muted">Price / unit</dt><dd className="num text-right font-semibold text-strong">{money(result.unitPeriodPrice, result.currency)}</dd>
            <dt className="text-muted">Line total</dt><dd className="num text-right font-bold text-strong">{money(result.lineTotal, result.currency)}</dd>
            <dt className="text-muted">Deposit / unit</dt><dd className="num text-right">{money(result.depositPerUnit, result.currency)}</dd>
          </dl>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

export interface RuleRow {
  id: string; name: string; rule_type: string; equipment_id: string | null; category_id: string | null; customer_type: string | null; min_quantity: number | null; min_days: number | null;
  valid_from: string | null; valid_to: string | null; percent_adjustment: number; priority: number; is_active: boolean;
  equipment: { name: string } | null; category: { name: string } | null;
}

export function PriceRulesPanel({ rules, equipmentId, categoryId, categoryName, canPrice }: { rules: RuleRow[]; equipmentId: string; categoryId: string; categoryName: string; canPrice: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toggle = async (r: RuleRow) => {
    setBusy(r.id);
    try { await api.patch(`/api/v1/catalog/price-rules/${r.id}`, { isActive: !r.is_active }); toast.success(r.is_active ? "Rule disabled" : "Rule enabled"); router.refresh(); }
    catch (err) { toast.error(stockErrorMessage(err)); } finally { setBusy(null); }
  };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const scope = fd.get("scope");
    setBusy("new"); setError(null);
    try {
      const pct = Number(fd.get("percent"));
      await api.post("/api/v1/catalog/price-rules", {
        name: opt(fd.get("name")), ruleType: fd.get("ruleType"), equipmentId: scope === "equipment" ? equipmentId : null, categoryId: scope === "category" ? categoryId : null,
        customerType: opt(fd.get("customerType")) ?? null, minQuantity: opt(fd.get("minQuantity")) ? Number(fd.get("minQuantity")) : null, minDays: opt(fd.get("minDays")) ? Number(fd.get("minDays")) : null,
        validFrom: opt(fd.get("validFrom")) ?? null, validTo: opt(fd.get("validTo")) ?? null, percentAdjustment: fd.get("direction") === "discount" ? -Math.abs(pct) : Math.abs(pct),
        priority: Number(fd.get("priority") || 100), isActive: fd.get("isActive") === "on",
      }, { idempotencyKey: crypto.randomUUID() });
      toast.success("Price rule created"); setOpen(false); router.refresh();
    } catch (err) { setError(stockErrorMessage(err)); } finally { setBusy(null); }
  };
  const scopeLabel = (r: RuleRow) => (r.equipment_id ? "This item" : r.category_id ? `Category: ${r.category?.name ?? "—"}` : "All equipment");
  const conditions = (r: RuleRow) => [r.min_quantity ? `qty ≥ ${r.min_quantity}` : null, r.min_days ? `${r.min_days}+ days` : null, r.customer_type ? humanize(r.customer_type) : null, r.valid_from || r.valid_to ? `${r.valid_from ? date(r.valid_from) : "…"} → ${r.valid_to ? date(r.valid_to) : "…"}` : null].filter(Boolean).join(" · ") || "Always";
  return (
    <Panel>
      <PanelHeader title="Price rules" description="Rules that can apply to this item. Per rule type, the lowest priority number wins; types add up." actions={canPrice ? (
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); setError(null); }}>
          <DialogTrigger asChild><Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>New rule</Button></DialogTrigger>
          <DialogContent title="New price rule" size="lg">
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name" required htmlFor="ru-name" className="sm:col-span-2"><Input id="ru-name" name="name" required placeholder="Volume discount 50+" /></Field>
                <Field label="Type" required htmlFor="ru-type"><Select id="ru-type" name="ruleType">{cat.PRICE_RULE_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
                <Field label="Applies to" required htmlFor="ru-scope"><Select id="ru-scope" name="scope" defaultValue="equipment"><option value="equipment">This item only</option><option value="category">Category: {categoryName}</option><option value="all">All equipment</option></Select></Field>
                <Field label="Adjustment" required htmlFor="ru-pct">
                  <div className="flex gap-2"><Select name="direction" defaultValue="discount" aria-label="Direction" className="w-36"><option value="discount">Discount −</option><option value="surcharge">Surcharge +</option></Select><Input id="ru-pct" name="percent" type="number" step="0.01" min={0} max={500} required placeholder="%" /></div>
                </Field>
                <Field label="Priority" htmlFor="ru-prio" hint="Lower wins within a type"><Input id="ru-prio" name="priority" type="number" min={0} defaultValue="100" /></Field>
                <Field label="Minimum quantity" htmlFor="ru-mq"><Input id="ru-mq" name="minQuantity" type="number" min={1} /></Field>
                <Field label="Minimum days" htmlFor="ru-md"><Input id="ru-md" name="minDays" type="number" min={1} /></Field>
                <Field label="Customer type" htmlFor="ru-ct"><Select id="ru-ct" name="customerType" defaultValue=""><option value="">Any</option>{CUSTOMER_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
                <div />
                <Field label="Valid from" htmlFor="ru-vf"><Input id="ru-vf" name="validFrom" type="date" /></Field>
                <Field label="Valid to" htmlFor="ru-vt"><Input id="ru-vt" name="validTo" type="date" /></Field>
              </div>
              <Checkbox name="isActive" defaultChecked label="Active" />
              {error ? <p className="text-sm text-danger-500">{error}</p> : null}
              <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy === "new"}>Create rule</Button></div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null} />
      <PanelBody flush>
        {rules.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No rules apply to this item.</p> : (
          <Table>
            <THead><tr><TH>Rule</TH><TH>Scope</TH><TH>Conditions</TH><TH align="right">Adjustment</TH><TH align="right">Priority</TH><TH align="right">Status</TH></tr></THead>
            <TBody>
              {rules.map((r) => (
                <TR key={r.id}>
                  <TD><span className="font-semibold text-strong">{r.name}</span><span className="block text-xs text-muted">{humanize(r.rule_type)}</span></TD>
                  <TD className="text-sm">{scopeLabel(r)}</TD>
                  <TD className="text-xs text-muted">{conditions(r)}</TD>
                  <TD align="right" className={`num font-semibold ${r.percent_adjustment < 0 ? "text-[#1E8A5B]" : "text-danger-500"}`}>{r.percent_adjustment > 0 ? "+" : ""}{r.percent_adjustment} %</TD>
                  <TD align="right" className="num">{r.priority}</TD>
                  <TD align="right">{canPrice ? <Button size="sm" variant={r.is_active ? "secondary" : "ghost"} loading={busy === r.id} onClick={() => toggle(r)}>{r.is_active ? "Active" : "Disabled"}</Button> : <Badge tone={r.is_active ? "success" : "neutral"}>{r.is_active ? "Active" : "Disabled"}</Badge>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}
