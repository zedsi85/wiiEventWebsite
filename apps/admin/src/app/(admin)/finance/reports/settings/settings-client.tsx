"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Checkbox, Dialog, DialogContent, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, Textarea } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { date, money } from "@/lib/format";

interface Account { id: string; code: string; name: string; type: string; currency: string; bank_name: string | null; iban: string | null; bic: string | null; opening_balance: number; is_default: boolean; is_active: boolean; notes: string | null }
interface Rate { id: string; code: string; name: string; rate_percent: number; is_default: boolean; is_active: boolean; valid_from: string; valid_to: string | null }

function useCrud(base: string, label: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (id: string | null, body: Record<string, unknown>) => {
    setBusy(true); setError(null);
    try {
      if (id) await api.patch(`${base}/${id}`, body); else await api.post(base, body, { idempotencyKey: crypto.randomUUID() });
      toast.success(`${label} saved`); router.refresh(); return true;
    } catch (err) { setError(errorMessage(err)); return false; } finally { setBusy(false); }
  };
  const remove = async (id: string, name: string) => {
    if (!confirm(`Delete ${name}?`)) return;
    try { await api.delete(`${base}/${id}`); toast.success(`${label} deleted`); router.refresh(); } catch (err) { toast.error(errorMessage(err)); }
  };
  return { busy, error, setError, save, remove };
}

export function AccountsPanel({ accounts }: { accounts: Account[] }) {
  const crud = useCrud("/api/v1/finance/accounts", "Account");
  const [editing, setEditing] = useState<Account | null | "new">(null);
  const a = editing && editing !== "new" ? editing : null;
  const [flags, setFlags] = useState({ isDefault: false, isActive: true });
  const open = (x: Account | "new") => { setEditing(x); crud.setError(null); setFlags({ isDefault: x !== "new" && x.is_default, isActive: x === "new" ? true : x.is_active }); };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() ? v.trim() : null; };
    const ok = await crud.save(a?.id ?? null, {
      code: s("code"), name: s("name"), type: s("type"), currency: s("currency") ?? "TND", bankName: s("bankName"), iban: s("iban"), bic: s("bic"),
      openingBalance: (s("openingBalance") ?? "0").replace(",", "."), notes: s("notes"), ...flags,
    });
    if (ok) setEditing(null);
  };
  return (
    <Panel>
      <PanelHeader title="Financial accounts" description="Bank accounts, cash boxes and mobile money wallets." actions={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => open("new")}>Add account</Button>} />
      <PanelBody flush>
        <Table>
          <THead><tr><TH>Account</TH><TH>Type</TH><TH>Bank / IBAN</TH><TH align="right">Opening balance</TH><TH /></tr></THead>
          <TBody>
            {accounts.map((x) => (
              <TR key={x.id}>
                <TD><span className="font-semibold text-strong">{x.name}</span> <span className="font-mono text-[11px] text-muted">{x.code}</span>{x.is_default ? <Badge tone="voltage" className="ml-2">Default</Badge> : null}{!x.is_active ? <Badge tone="neutral" className="ml-2">Inactive</Badge> : null}</TD>
                <TD className="text-xs">{humanize(x.type)} · {x.currency}</TD>
                <TD className="text-xs">{[x.bank_name, x.iban, x.bic].filter(Boolean).join(" · ") || "—"}</TD>
                <TD align="right" className="num">{money(x.opening_balance, x.currency)}</TD>
                <TD align="right"><span className="flex justify-end gap-1"><Button size="sm" variant="ghost" aria-label={`Edit ${x.name}`} onClick={() => open(x)}><Pencil className="h-3.5 w-3.5" /></Button><Button size="sm" variant="ghost" aria-label={`Delete ${x.name}`} onClick={() => crud.remove(x.id, x.name)}><Trash2 className="h-3.5 w-3.5" /></Button></span></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </PanelBody>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent title={a ? `Edit ${a.name}` : "New account"} size="lg">
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code" required htmlFor="ac-code"><Input id="ac-code" name="code" defaultValue={a?.code ?? ""} required maxLength={20} /></Field>
              <Field label="Name" required htmlFor="ac-name"><Input id="ac-name" name="name" defaultValue={a?.name ?? ""} required maxLength={120} /></Field>
              <Field label="Type" htmlFor="ac-type"><Select id="ac-type" name="type" defaultValue={a?.type ?? "BANK"}>{["BANK", "CASH", "MOBILE_MONEY", "OTHER"].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
              <Field label="Currency" htmlFor="ac-cur"><Input id="ac-cur" name="currency" defaultValue={a?.currency ?? "TND"} maxLength={3} /></Field>
              <Field label="Bank" htmlFor="ac-bank"><Input id="ac-bank" name="bankName" defaultValue={a?.bank_name ?? ""} /></Field>
              <Field label="BIC" htmlFor="ac-bic"><Input id="ac-bic" name="bic" defaultValue={a?.bic ?? ""} /></Field>
              <Field label="RIB / IBAN" htmlFor="ac-iban" className="sm:col-span-2"><Input id="ac-iban" name="iban" defaultValue={a?.iban ?? ""} placeholder="TN59 …" /></Field>
              <Field label="Opening balance" htmlFor="ac-open"><Input id="ac-open" name="openingBalance" inputMode="decimal" defaultValue={a ? Number(a.opening_balance).toFixed(3) : "0.000"} className="num" /></Field>
              <div className="flex flex-col justify-end gap-2 pb-1">
                <Checkbox checked={flags.isDefault} onChange={(e) => setFlags((f) => ({ ...f, isDefault: e.target.checked }))} label="Default account (printed on invoices)" />
                <Checkbox checked={flags.isActive} onChange={(e) => setFlags((f) => ({ ...f, isActive: e.target.checked }))} label="Active" />
              </div>
              <Field label="Notes" htmlFor="ac-notes" className="sm:col-span-2"><Textarea id="ac-notes" name="notes" rows={2} defaultValue={a?.notes ?? ""} /></Field>
            </div>
            {crud.error ? <p className="text-sm text-danger-500">{crud.error}</p> : null}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" loading={crud.busy}>Save</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

export function TaxRatesPanel({ rates }: { rates: Rate[] }) {
  const crud = useCrud("/api/v1/finance/tax-rates", "Tax rate");
  const [editing, setEditing] = useState<Rate | null | "new">(null);
  const r = editing && editing !== "new" ? editing : null;
  const [flags, setFlags] = useState({ isDefault: false, isActive: true });
  const open = (x: Rate | "new") => { setEditing(x); crud.setError(null); setFlags({ isDefault: x !== "new" && x.is_default, isActive: x === "new" ? true : x.is_active }); };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => { const v = fd.get(k); return typeof v === "string" && v.trim() ? v.trim() : null; };
    const ok = await crud.save(r?.id ?? null, { code: s("code"), name: s("name"), ratePercent: Number(s("ratePercent") ?? 0), validFrom: s("validFrom") ?? undefined, validTo: s("validTo"), ...flags });
    if (ok) setEditing(null);
  };
  return (
    <Panel>
      <PanelHeader title="Tax rates (TVA)" description="The default rate is proposed on new invoice lines." actions={<Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => open("new")}>Add rate</Button>} />
      <PanelBody flush>
        <Table>
          <THead><tr><TH>Rate</TH><TH align="right">Percent</TH><TH>Validity</TH><TH /></tr></THead>
          <TBody>
            {rates.map((x) => (
              <TR key={x.id}>
                <TD><span className="font-semibold text-strong">{x.name}</span> <span className="font-mono text-[11px] text-muted">{x.code}</span>{x.is_default ? <Badge tone="voltage" className="ml-2">Default</Badge> : null}{!x.is_active ? <Badge tone="neutral" className="ml-2">Inactive</Badge> : null}</TD>
                <TD align="right" className="num">{Number(x.rate_percent)} %</TD>
                <TD className="text-xs">{date(x.valid_from)} → {x.valid_to ? date(x.valid_to) : "open"}</TD>
                <TD align="right"><span className="flex justify-end gap-1"><Button size="sm" variant="ghost" aria-label={`Edit ${x.name}`} onClick={() => open(x)}><Pencil className="h-3.5 w-3.5" /></Button><Button size="sm" variant="ghost" aria-label={`Delete ${x.name}`} onClick={() => crud.remove(x.id, x.name)}><Trash2 className="h-3.5 w-3.5" /></Button></span></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </PanelBody>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent title={r ? `Edit ${r.name}` : "New tax rate"} size="md">
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code" required htmlFor="tr-code"><Input id="tr-code" name="code" defaultValue={r?.code ?? ""} required maxLength={20} /></Field>
              <Field label="Name" required htmlFor="tr-name"><Input id="tr-name" name="name" defaultValue={r?.name ?? ""} required maxLength={80} /></Field>
              <Field label="Rate %" required htmlFor="tr-rate"><Input id="tr-rate" name="ratePercent" type="number" min={0} max={100} step="0.001" defaultValue={r ? String(Number(r.rate_percent)) : ""} required className="num" /></Field>
              <div />
              <Field label="Valid from" htmlFor="tr-from"><Input id="tr-from" type="date" name="validFrom" defaultValue={r?.valid_from ?? ""} /></Field>
              <Field label="Valid to" htmlFor="tr-to"><Input id="tr-to" type="date" name="validTo" defaultValue={r?.valid_to ?? ""} /></Field>
              <Checkbox checked={flags.isDefault} onChange={(e) => setFlags((f) => ({ ...f, isDefault: e.target.checked }))} label="Default rate" />
              <Checkbox checked={flags.isActive} onChange={(e) => setFlags((f) => ({ ...f, isActive: e.target.checked }))} label="Active" />
            </div>
            {crud.error ? <p className="text-sm text-danger-500">{crud.error}</p> : null}
            <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" loading={crud.busy}>Save</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
