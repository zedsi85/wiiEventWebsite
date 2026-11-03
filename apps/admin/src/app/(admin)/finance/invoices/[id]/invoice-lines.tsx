"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table } from "@wiievent/ui";
import { computeLine } from "@wiievent/shared/money";
import { api, errorMessage } from "@/lib/api-client";
import { money } from "@/lib/format";

export interface LineItem {
  id: string; description: string; equipment_id: string | null; quantity: number; unit: string; unit_price: number; discount_percent: number; discount_amount: number;
  tax_rate_id: string | null; tax_rate_percent: number; gross: number; discount: number; net: number; tax: number; total: number; source_type: string | null;
  equipment?: { id: string; name: string; sku: string } | null;
}
export interface TaxRateOpt { id: string; code: string; name: string; rate_percent: number; is_default: boolean }

function LineDialog({ endpoint, method, line, taxRates, equipment, trigger, title, allowEquipment = true, allowNegative = true }: {
  endpoint: string; method: "post" | "patch"; line?: Partial<LineItem>; taxRates: TaxRateOpt[]; equipment: { id: string; label: string }[]; trigger: React.ReactNode; title: string; allowEquipment?: boolean; allowNegative?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keepRate = Boolean(line && !line.tax_rate_id && Number(line.tax_rate_percent) > 0);
  const defaultTax = line ? line.tax_rate_id ?? (keepRate ? "__keep" : "") : taxRates.find((t) => t.is_default)?.id ?? "";
  const [f, setF] = useState({
    description: line?.description ?? "", equipmentId: line?.equipment_id ?? "", quantity: String(line?.quantity ?? 1), unit: line?.unit ?? "unit",
    unitPrice: line?.unit_price != null ? Number(line.unit_price).toFixed(3) : "", discountPercent: String(line?.discount_percent ?? 0), discountAmount: line?.discount_amount != null ? Number(line.discount_amount).toFixed(3) : "0", taxRateId: defaultTax,
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const rate = f.taxRateId === "__keep" ? Number(line?.tax_rate_percent ?? 0) : taxRates.find((t) => t.id === f.taxRateId)?.rate_percent ?? 0;
  let preview: ReturnType<typeof computeLine> | null = null;
  try {
    const q = Number(f.quantity); const p = Number(f.unitPrice || 0);
    if (Number.isFinite(q) && Number.isFinite(p)) {
      const r = computeLine({ quantity: Math.abs(q), unitPrice: Math.abs(p), discountPercent: f.discountPercent || 0, discountAmount: f.discountAmount || 0, taxRatePercent: rate });
      const sign = Math.sign(q) * Math.sign(p) < 0 ? "-" : "";
      preview = sign ? { gross: sign + r.gross, discount: sign + r.discount, net: sign + r.net, tax: sign + r.tax, total: sign + r.total } : r;
    }
  } catch { preview = null; }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const body = {
        description: f.description, quantity: Number(f.quantity), unit: f.unit || "unit", unitPrice: f.unitPrice.replace(",", "."), discountPercent: Number(f.discountPercent || 0),
        discountAmount: (f.discountAmount || "0").replace(",", "."), ...(f.taxRateId === "__keep" ? {} : { taxRateId: f.taxRateId || null }), ...(allowEquipment ? { equipmentId: f.equipmentId || null } : {}),
      };
      if (method === "post") await api.post(endpoint, body); else await api.patch(endpoint, body);
      toast.success(method === "post" ? "Line added" : "Line updated");
      setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent title={title} size="lg">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Description" required htmlFor="ln-desc" className="sm:col-span-4"><Input id="ln-desc" value={f.description} onChange={set("description")} required maxLength={500} /></Field>
            {allowEquipment ? (
              <Field label="Equipment (optional)" htmlFor="ln-eq" className="sm:col-span-4">
                <Select id="ln-eq" value={f.equipmentId} onChange={set("equipmentId")}><option value="">—</option>{equipment.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</Select>
              </Field>
            ) : null}
            <Field label="Quantity" required htmlFor="ln-qty" hint={allowNegative ? "Negative for deductions" : undefined}><Input id="ln-qty" type="number" step="0.01" min={allowNegative ? undefined : 0.01} value={f.quantity} onChange={set("quantity")} required className="num" /></Field>
            <Field label="Unit" htmlFor="ln-unit"><Input id="ln-unit" value={f.unit} onChange={set("unit")} maxLength={20} /></Field>
            <Field label="Unit price HT" required htmlFor="ln-price"><Input id="ln-price" inputMode="decimal" value={f.unitPrice} onChange={set("unitPrice")} required className="num" placeholder="0.000" /></Field>
            <Field label="VAT" htmlFor="ln-tax">
              <Select id="ln-tax" value={f.taxRateId} onChange={set("taxRateId")}>{keepRate ? <option value="__keep">Current rate ({Number(line?.tax_rate_percent)} %)</option> : null}<option value="">No VAT (0 %)</option>{taxRates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
            </Field>
            <Field label="Discount %" htmlFor="ln-dp"><Input id="ln-dp" type="number" min={0} max={100} step="0.01" value={f.discountPercent} onChange={set("discountPercent")} className="num" /></Field>
            <Field label="Discount amount" htmlFor="ln-da"><Input id="ln-da" inputMode="decimal" value={f.discountAmount} onChange={set("discountAmount")} className="num" /></Field>
          </div>
          {preview ? (
            <p className="rounded-[12px] bg-sunken px-3 py-2 text-xs text-muted num">
              Preview — gross {money(preview.gross)} · discount {money(preview.discount)} · net {money(preview.net)} · VAT {money(preview.tax)} · total <span className="font-semibold text-strong">{money(preview.total)}</span>. Stored totals are computed by the database.
            </p>
          ) : null}
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>{method === "post" ? "Add line" : "Save line"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DocumentLines({ basePath, lines, editable, taxRates, equipment, currency, totals, lockedNote, allowEquipment = true, allowNegative = true }: {
  basePath: string; lines: LineItem[]; editable: boolean; taxRates: TaxRateOpt[]; equipment: { id: string; label: string }[]; currency: string;
  totals: { subtotal: number; discount_total: number; net_total: number; tax_total: number; total: number }; lockedNote?: string; allowEquipment?: boolean; allowNegative?: boolean;
}) {
  const router = useRouter();
  const remove = async (l: LineItem) => {
    if (!confirm(`Delete line "${l.description}"?`)) return;
    try { await api.delete(`${basePath}/items/${l.id}`); toast.success("Line deleted"); router.refresh(); } catch (err) { toast.error(errorMessage(err)); }
  };
  return (
    <Panel>
      <PanelHeader title="Lines" description={editable ? "Draft — lines can be edited. Totals are recomputed by the database on every change." : undefined}
        actions={editable ? <LineDialog endpoint={`${basePath}/items`} method="post" taxRates={taxRates} equipment={equipment} title="Add line" allowEquipment={allowEquipment} allowNegative={allowNegative}
          trigger={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add line</Button>} /> : null} />
      {!editable && lockedNote ? <p className="mx-5 mb-3 flex items-center gap-2 rounded-[12px] bg-sunken px-3 py-2 text-xs text-muted"><Lock className="h-3.5 w-3.5" />{lockedNote}</p> : null}
      <PanelBody flush>
        {lines.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No lines yet{editable ? " — add the first one." : "."}</p> : (
          <Table>
            <THead><tr><TH>Description</TH><TH align="right">Qty</TH><TH align="right">Unit price</TH><TH align="right">Discount</TH><TH align="right">VAT</TH><TH align="right">Net HT</TH><TH align="right">Total TTC</TH>{editable ? <TH /> : null}</tr></THead>
            <TBody>
              {lines.map((l) => (
                <TR key={l.id}>
                  <TD><span className="block font-medium text-strong">{l.description}</span>{l.equipment ? <span className="block text-[11px] text-muted">{l.equipment.name} · {l.equipment.sku}</span> : null}</TD>
                  <TD align="right" className="num">{l.quantity} {l.unit !== "unit" ? l.unit : ""}</TD>
                  <TD align="right" className="num">{money(l.unit_price, currency)}</TD>
                  <TD align="right" className="num text-xs">{Number(l.discount) !== 0 ? `${Number(l.discount_percent) > 0 ? `${l.discount_percent} % · ` : ""}${money(l.discount, currency)}` : "—"}</TD>
                  <TD align="right" className="num text-xs">{Number(l.tax_rate_percent)} %</TD>
                  <TD align="right" className={`num ${Number(l.net) < 0 ? "text-muted" : ""}`}>{money(l.net, currency)}</TD>
                  <TD align="right" className="num font-semibold">{money(l.total, currency)}</TD>
                  {editable ? (
                    <TD align="right">
                      <span className="flex justify-end gap-1">
                        <LineDialog endpoint={`${basePath}/items/${l.id}`} method="patch" line={l} taxRates={taxRates} equipment={equipment} title="Edit line" allowEquipment={allowEquipment} allowNegative={allowNegative}
                          trigger={<Button size="sm" variant="ghost" aria-label="Edit line"><Pencil className="h-3.5 w-3.5" /></Button>} />
                        <Button size="sm" variant="ghost" aria-label="Delete line" onClick={() => remove(l)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </span>
                    </TD>
                  ) : null}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        <dl className="ml-auto mt-2 w-full max-w-xs space-y-1 px-5 pb-5 text-sm num">
          <div className="flex justify-between"><dt className="text-muted">Subtotal HT</dt><dd>{money(totals.subtotal, currency)}</dd></div>
          {Number(totals.discount_total) !== 0 ? <div className="flex justify-between"><dt className="text-muted">Discounts</dt><dd>−{money(totals.discount_total, currency)}</dd></div> : null}
          <div className="flex justify-between"><dt className="text-muted">Net HT</dt><dd>{money(totals.net_total, currency)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">VAT</dt><dd>{money(totals.tax_total, currency)}</dd></div>
          <div className="flex justify-between border-t border-line pt-1.5 text-base font-bold text-strong"><dt>Total TTC</dt><dd>{money(totals.total, currency)}</dd></div>
        </dl>
      </PanelBody>
    </Panel>
  );
}
