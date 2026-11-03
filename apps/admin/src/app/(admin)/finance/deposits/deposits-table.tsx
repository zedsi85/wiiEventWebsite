"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge, Button, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea, statusTone } from "@wiievent/ui";
import { DEPOSIT_STATUSES, PAYMENT_METHODS, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { api, errorMessage } from "@/lib/api-client";
import { date, money } from "@/lib/format";

export interface DepositRow {
  id: string; amount: number; currency: string; status: string; method: string | null; received_at: string | null; retained_amount: number; refunded_amount: number; settled_at: string | null; reason: string | null;
  payment_id: string | null; refund_payment_id: string | null;
  order: { id: string; order_number: string; status: string; starts_at: string; ends_at: string; customer: { id: string; display_name: string } | null } | null;
}
interface Tx { id: string; rental_deposit_id: string; type: string; amount: number; payment_id: string | null; occurred_at: string; notes: string | null }
type Opt = { id: string; label: string };

const toMil = (v: string) => Math.round(Number(v.replace(",", ".")) * 1000) || 0;

function SettleDialog({ d, accounts }: { d: DepositRow; accounts: { id: string; code: string; name: string; is_default: boolean }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retain, setRetain] = useState("0.000");
  const refund = (Math.round(Number(d.amount) * 1000) - toMil(retain)) / 1000;
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setError(null);
    try {
      await api.post(`/api/v1/finance/deposits/${d.id}/settle`, { retainAmount: retain.replace(",", "."), reason: String(fd.get("reason") ?? "") || null, refundMethod: fd.get("refundMethod"), accountId: fd.get("accountId") || undefined });
      toast.success("Deposit settled"); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="secondary">Settle</Button></DialogTrigger>
      <DialogContent title={`Settle deposit — ${d.order?.order_number ?? ""}`} description={`Held: ${money(d.amount, d.currency)}. Retained amounts stay with Wii Event; the rest is refunded as an outbound payment.`} size="md">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount retained" htmlFor="sd-ret"><Input id="sd-ret" inputMode="decimal" value={retain} onChange={(e) => setRetain(e.target.value)} className="num" /></Field>
            <Field label="Refund to customer"><p className={`num py-2.5 text-sm font-semibold ${refund < 0 ? "text-danger-500" : "text-strong"}`}>{money(refund, d.currency)}</p></Field>
            <Field label="Refund method" htmlFor="sd-method"><Select id="sd-method" name="refundMethod" defaultValue="BANK_TRANSFER">{PAYMENT_METHODS.filter((m) => m !== "ONLINE").map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
            <Field label="Refund from account" htmlFor="sd-acct"><Select id="sd-acct" name="accountId" defaultValue={accounts.find((a) => a.is_default)?.id}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select></Field>
            <Field label="Reason" required={toMil(retain) > 0} htmlFor="sd-reason" className="sm:col-span-2"><Textarea id="sd-reason" name="reason" rows={2} required={toMil(retain) > 0} placeholder="Damaged chair (incident #…)" /></Field>
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy} disabled={refund < 0}>Settle deposit</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DepositsTable(props: { rows: DepositRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; transactions: Tx[]; canSettle: boolean; accounts: { id: string; code: string; name: string; is_default: boolean }[]; customers: Opt[] }) {
  const { transactions, canSettle, accounts, customers, ...table } = props;
  return (
    <DataTable<DepositRow>
      {...table}
      rowKey={(r) => r.id}
      searchPlaceholder="Search order number…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={DEPOSIT_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="customerId" label="Customer" options={customers.map((c) => ({ value: c.id, label: c.label }))} />
        </>
      }
      emptyTitle="No rental deposits"
      emptyDescription="Deposits are created with rental orders that require a security deposit."
      columns={[
        { key: "order", header: "Order", cell: (r) => r.order ? (
          <span className="block"><Link href={`/rental/orders/${r.order.id}`} className="font-semibold text-voltage-600 hover:underline">{r.order.order_number}</Link><span className="block text-[11px] text-muted">{r.order.customer?.display_name} · {date(r.order.starts_at)} → {date(r.order.ends_at)}</span></span>
        ) : "—" },
        { key: "amount", header: "Deposit", sortable: true, align: "right", cell: (r) => <span className="num font-semibold">{money(r.amount, r.currency)}</span> },
        { key: "received_at", header: "Received", sortable: true, cell: (r) => r.received_at ? <span className="text-xs">{date(r.received_at)}{r.method ? ` · ${humanize(r.method)}` : ""}{r.payment_id ? <> · <Link href={`/finance/payments/${r.payment_id}`} className="text-voltage-600 hover:underline">receipt</Link></> : null}</span> : <span className="text-xs text-muted">Awaiting payment</span> },
        { key: "retained", header: "Retained", align: "right", cell: (r) => Number(r.retained_amount) > 0 ? <span className="num">{money(r.retained_amount, r.currency)}</span> : <span className="text-neutral-400">—</span> },
        { key: "refunded", header: "Refunded", align: "right", cell: (r) => Number(r.refunded_amount) > 0 ? (r.refund_payment_id ? <Link href={`/finance/payments/${r.refund_payment_id}`} className="num text-voltage-600 hover:underline">{money(r.refunded_amount, r.currency)}</Link> : <span className="num">{money(r.refunded_amount, r.currency)}</span>) : <span className="text-neutral-400">—</span> },
        { key: "history", header: "History", cell: (r) => {
          const t = transactions.filter((x) => x.rental_deposit_id === r.id);
          return t.length ? <span className="block text-[11px] text-muted">{t.map((x) => `${humanize(x.type)} ${money(x.amount, r.currency)}`).join(" · ")}{r.reason ? ` — ${r.reason}` : ""}</span> : <span className="text-neutral-400">—</span>;
        } },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
        { key: "actions", header: "", align: "right", cell: (r) => canSettle && r.status === "HELD" ? <SettleDialog d={r} accounts={accounts} /> : null },
      ]}
    />
  );
}
