"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button, Checkbox, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { PAYMENT_METHODS, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { date, money } from "@/lib/format";

export interface Option { id: string; label: string }
export interface AccountOption { id: string; code: string; name: string; is_default: boolean }
export interface DepositOption { id: string; label: string; amount: number | string; customerId: string; orderId: string }

interface OpenInvoice { id: string; invoice_number: string | null; due_date: string | null; total: number; balance_due: number | null; currency: string }
interface OpenBill { id: string; bill_number: string; due_date: string | null; total: number; paid_total: number; currency: string }
interface Target { id: string; label: string; due: string | null; open: number }

/** Decimal string → integer millimes (UI preview arithmetic only; the database is authoritative). */
const toMil = (v: string | number | null | undefined) => {
  const s = String(v ?? "").trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return 0;
  return Math.round(Number(s) * 1000);
};
const fromMil = (m: number) => (m / 1000).toFixed(3);
const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });

export function RecordPaymentDialog({
  trigger, accounts, customers = [], suppliers = [], deposits = [], defaults, lockParty = false, allowDirection = true,
}: {
  trigger?: ReactNode; accounts: AccountOption[]; customers?: Option[]; suppliers?: Option[]; deposits?: DepositOption[];
  defaults?: { direction?: "INBOUND" | "OUTBOUND"; customerId?: string; supplierId?: string; invoiceId?: string; billId?: string; amount?: string; rentalOrderId?: string; eventProjectId?: string };
  lockParty?: boolean; allowDirection?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [direction, setDirection] = useState<"INBOUND" | "OUTBOUND">(defaults?.direction ?? "INBOUND");
  const [customerId, setCustomerId] = useState(defaults?.customerId ?? "");
  const [supplierId, setSupplierId] = useState(defaults?.supplierId ?? "");
  const [amount, setAmount] = useState(defaults?.amount ?? "");
  const [method, setMethod] = useState("BANK_TRANSFER");
  const [accountId, setAccountId] = useState(accounts.find((a) => a.is_default)?.id ?? accounts[0]?.id ?? "");
  const [receivedAt, setReceivedAt] = useState(todayIso());
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [depositId, setDepositId] = useState("");
  const [targets, setTargets] = useState<Target[]>([]);
  const [alloc, setAlloc] = useState<Record<string, string>>({});
  const [loadingTargets, setLoadingTargets] = useState(false);

  const party = direction === "INBOUND" ? customerId : supplierId;

  useEffect(() => {
    if (!open || !party) { setTargets([]); return; }
    let cancelled = false;
    setLoadingTargets(true);
    const qs = direction === "INBOUND" ? `customerId=${party}` : `supplierId=${party}`;
    api.get<{ data: { invoices: OpenInvoice[]; bills: OpenBill[] } }>(`/api/v1/payments/open-items?${qs}`)
      .then((res) => {
        if (cancelled) return;
        const t: Target[] = direction === "INBOUND"
          ? res.data.invoices.map((i) => ({ id: i.id, label: i.invoice_number ?? "—", due: i.due_date, open: toMil(i.balance_due) }))
          : res.data.bills.map((b) => ({ id: b.id, label: b.bill_number, due: b.due_date, open: toMil(b.total) - toMil(b.paid_total) }));
        setTargets(t);
        const preset = direction === "INBOUND" ? defaults?.invoiceId : defaults?.billId;
        const hit = t.find((x) => x.id === preset);
        if (hit) {
          const amt = defaults?.amount ? Math.min(toMil(defaults.amount), hit.open) : hit.open;
          setAlloc({ [hit.id]: fromMil(amt) });
          if (!defaults?.amount) setAmount(fromMil(hit.open));
        } else setAlloc({});
      })
      .catch((e) => !cancelled && toast.error(errorMessage(e)))
      .finally(() => !cancelled && setLoadingTargets(false));
    return () => { cancelled = true; };
  }, [open, party, direction, defaults?.invoiceId, defaults?.billId, defaults?.amount]);

  const allocated = useMemo(() => Object.values(alloc).reduce((s, v) => s + toMil(v), 0), [alloc]);
  const remaining = toMil(amount) - allocated;

  const autoAllocate = () => {
    let left = toMil(amount);
    const next: Record<string, string> = {};
    for (const t of [...targets].sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"))) {
      if (left <= 0) break;
      const take = Math.min(left, t.open);
      if (take > 0) { next[t.id] = fromMil(take); left -= take; }
    }
    setAlloc(next);
  };

  const depositChoices = deposits.filter((d) => !customerId || d.customerId === customerId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (toMil(amount) <= 0) { setError("Enter an amount greater than zero."); return; }
    if (remaining < 0) { setError("Allocations exceed the payment amount."); return; }
    const allocations = Object.entries(alloc).filter(([, v]) => toMil(v) > 0).map(([id, v]) => (direction === "INBOUND" ? { invoiceId: id, amount: v } : { supplierBillId: id, amount: v }));
    const dep = deposits.find((d) => d.id === depositId);
    setBusy(true);
    try {
      const res = await api.post<{ data: { id: string; payment_number: string } }>("/api/v1/payments", {
        direction, method, amount: amount.replace(",", "."), accountId: accountId || undefined, receivedAt,
        customerId: customerId || undefined, supplierId: direction === "OUTBOUND" ? supplierId || undefined : undefined,
        rentalDepositId: direction === "INBOUND" && dep ? dep.id : undefined, rentalOrderId: dep?.orderId ?? defaults?.rentalOrderId, eventProjectId: defaults?.eventProjectId,
        reference: reference || undefined, notes: notes || undefined, allocations,
      }, { idempotencyKey: crypto.randomUUID() });
      toast.success(`Payment ${res.data.payment_number} recorded`);
      setOpen(false); setAlloc({}); setReference(""); setNotes(""); setDepositId("");
      router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger ?? <Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>Record payment</Button>}</DialogTrigger>
      <DialogContent title="Record payment" description="Manual payment (cash, bank transfer, cheque or card terminal). Allocations update invoice and bill balances immediately." size="lg">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {allowDirection && !lockParty ? (
              <Field label="Direction" htmlFor="rp-dir">
                <Select id="rp-dir" value={direction} onChange={(e) => { setDirection(e.target.value as "INBOUND" | "OUTBOUND"); setAlloc({}); }}>
                  <option value="INBOUND">Inbound — from a customer</option>
                  <option value="OUTBOUND">Outbound — to a supplier / refund</option>
                </Select>
              </Field>
            ) : null}
            {direction === "INBOUND" || !lockParty ? (
              <Field label={direction === "INBOUND" ? "Customer" : "Customer (refunds only)"} required={direction === "INBOUND"} htmlFor="rp-cust">
                <Select id="rp-cust" value={customerId} disabled={lockParty} onChange={(e) => { setCustomerId(e.target.value); setAlloc({}); setDepositId(""); }}>
                  <option value="">—</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </Select>
              </Field>
            ) : null}
            {direction === "OUTBOUND" ? (
              <Field label="Supplier" htmlFor="rp-sup">
                <Select id="rp-sup" value={supplierId} disabled={lockParty} onChange={(e) => { setSupplierId(e.target.value); setAlloc({}); }}>
                  <option value="">—</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </Select>
              </Field>
            ) : null}
            <Field label="Amount (TND)" required htmlFor="rp-amt"><Input id="rp-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.000" className="num" required /></Field>
            <Field label="Method" htmlFor="rp-method">
              <Select id="rp-method" value={method} onChange={(e) => setMethod(e.target.value)}>{PAYMENT_METHODS.filter((m) => m !== "ONLINE").map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select>
            </Field>
            <Field label="Account" htmlFor="rp-acct">
              <Select id="rp-acct" value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select>
            </Field>
            <Field label="Date" htmlFor="rp-date"><Input id="rp-date" type="date" value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} /></Field>
            <Field label="Reference (cheque n°, transfer ref.)" htmlFor="rp-ref"><Input id="rp-ref" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={200} /></Field>
            {direction === "INBOUND" && depositChoices.length ? (
              <Field label="Rental deposit (optional)" htmlFor="rp-dep" hint="Records the security deposit as received (status HELD).">
                <Select id="rp-dep" value={depositId} onChange={(e) => { setDepositId(e.target.value); const d = deposits.find((x) => x.id === e.target.value); if (d) { setAmount(Number(d.amount).toFixed(3)); setAlloc({}); if (d.customerId) setCustomerId(d.customerId); } }}>
                  <option value="">—</option>
                  {depositChoices.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                </Select>
              </Field>
            ) : null}
          </div>

          {party && !depositId ? (
            <div className="rounded-[14px] border border-line">
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <p className="eyebrow">{direction === "INBOUND" ? "Allocate to open invoices" : "Allocate to approved bills"}</p>
                {targets.length ? <Button size="sm" variant="ghost" onClick={autoAllocate}>Auto-allocate (oldest due first)</Button> : null}
              </div>
              {loadingTargets ? <p className="px-4 pb-3 text-sm text-muted">Loading…</p> : targets.length === 0 ? (
                <p className="px-4 pb-3 text-sm text-muted">{direction === "INBOUND" ? "No open invoices: the payment stays unallocated (it can be allocated later)." : "No approved unpaid bills for this supplier."}</p>
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {targets.map((t) => {
                    const checked = alloc[t.id] !== undefined;
                    return (
                      <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2">
                        <Checkbox checked={checked} onChange={(e) => setAlloc((a) => { const n = { ...a }; if (e.target.checked) n[t.id] = fromMil(Math.min(t.open, Math.max(remaining, 0) || t.open)); else delete n[t.id]; return n; })}
                          label={<span className="text-sm"><span className="font-semibold text-strong">{t.label}</span> <span className="text-xs text-muted">due {date(t.due)} · open {money(fromMil(t.open))}</span></span>} />
                        <Input aria-label={`Amount for ${t.label}`} disabled={!checked} value={alloc[t.id] ?? ""} onChange={(e) => setAlloc((a) => ({ ...a, [t.id]: e.target.value }))} inputMode="decimal" className="num h-9 w-32 text-right" />
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className={`border-t border-line px-4 py-2 text-xs num ${remaining < 0 ? "text-danger-500" : "text-muted"}`}>
                Allocated {money(fromMil(allocated))} · unallocated {money(fromMil(remaining))}
              </p>
            </div>
          ) : null}

          <Field label="Notes" htmlFor="rp-notes"><Textarea id="rp-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Record payment</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
