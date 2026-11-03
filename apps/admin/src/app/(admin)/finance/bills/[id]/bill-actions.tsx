"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, CheckCircle2, Pencil, RotateCcw, Wallet } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { PAYMENT_METHODS, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { money } from "@/lib/format";
import { ReasonDialog, SignedUrlButton, UploadButton, useAction } from "@/components/finance/controls";
import { BillForm, type BillValues } from "../bill-form";

type Opt = { id: string; label: string };

export function BillActions({ bill, canWrite, accounts, lookups }: {
  bill: BillValues & { id: string; status: string; total: number; paid_total: number; currency: string; storage_path: string | null };
  canWrite: boolean; accounts: { id: string; code: string; name: string; is_default: boolean }[]; lookups: { suppliers: Opt[]; projects: Opt[]; orders: Opt[] };
}) {
  const router = useRouter();
  const { busy, run } = useAction();
  const [edit, setEdit] = useState(false);
  const open = Number(bill.total) - Number(bill.paid_total);
  const payable = bill.status === "APPROVED" || bill.status === "PARTIALLY_PAID";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {bill.storage_path ? <SignedUrlButton endpoint={`/api/v1/finance/bills/${bill.id}/document`} label="View bill scan" icon="open" /> : null}
      {canWrite && bill.status !== "CANCELLED" ? <UploadButton endpoint={`/api/v1/finance/bills/${bill.id}/document`} label={bill.storage_path ? "Replace scan" : "Upload scan"} size="md" /> : null}
      {canWrite && bill.status !== "CANCELLED" && bill.status !== "PAID" ? (
        <Dialog open={edit} onOpenChange={setEdit}>
          <DialogTrigger asChild><Button variant="secondary" leftIcon={<Pencil className="h-4 w-4" />}>Edit</Button></DialogTrigger>
          <DialogContent title={`Edit bill ${bill.billNumber}`} description={["DRAFT", "RECEIVED"].includes(bill.status) ? undefined : "Approved bills keep their amounts; only links, due date and notes can change."} size="lg">
            <BillForm {...lookups} bill={bill} amountsLocked={!["DRAFT", "RECEIVED"].includes(bill.status)} onDone={() => setEdit(false)} />
          </DialogContent>
        </Dialog>
      ) : null}
      {canWrite && (bill.status === "RECEIVED" || bill.status === "DRAFT") ? (
        <Button variant="accent" loading={busy === "approve"} leftIcon={<CheckCircle2 className="h-4 w-4" />} onClick={() => {
          if (!confirm(`Approve bill ${bill.billNumber} for ${money(bill.total, bill.currency)}? The cost is booked on the linked project/order and the bill becomes payable.`)) return;
          void run("approve", () => api.post(`/api/v1/finance/bills/${bill.id}/approve`, {}), "Bill approved");
        }}>Approve</Button>
      ) : null}
      {canWrite && payable ? <PayBillDialog billId={bill.id} open={open} currency={bill.currency} accounts={accounts} /> : null}
      {canWrite && bill.status === "APPROVED" && Number(bill.paid_total) === 0 ? (
        <ReasonDialog title="Reopen bill" description="Moves the bill back to RECEIVED so amounts can be corrected; the booked cost is removed until it is approved again." optional variant="secondary"
          confirmLabel="Reopen" onConfirm={async (reason) => { await api.post(`/api/v1/finance/bills/${bill.id}/reopen`, { reason: reason || null }); toast.success("Bill reopened"); router.refresh(); }}
          trigger={<Button variant="ghost" leftIcon={<RotateCcw className="h-4 w-4" />}>Reopen</Button>} />
      ) : null}
      {canWrite && ["DRAFT", "RECEIVED", "APPROVED"].includes(bill.status) && Number(bill.paid_total) === 0 ? (
        <ReasonDialog title="Cancel bill" confirmLabel="Cancel bill" onConfirm={async (reason) => { await api.post(`/api/v1/finance/bills/${bill.id}/cancel`, { reason }); toast.success("Bill cancelled"); router.refresh(); }}
          trigger={<Button variant="ghost" leftIcon={<Ban className="h-4 w-4" />}>Cancel</Button>} />
      ) : null}
    </div>
  );
}

function PayBillDialog({ billId, open: remaining, currency, accounts }: { billId: string; open: number; currency: string; accounts: { id: string; code: string; name: string; is_default: boolean }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const s = (k: string) => { const x = fd.get(k); return typeof x === "string" && x.trim() ? x.trim() : undefined; };
    setBusy(true); setError(null);
    try {
      const res = await api.post<{ data: { payment_number: string } }>(`/api/v1/finance/bills/${billId}/payments`, {
        amount: (s("amount") ?? "").replace(",", "."), method: s("method"), accountId: s("accountId"), paidAt: s("paidAt"), reference: s("reference"), notes: s("notes"),
      }, { idempotencyKey: crypto.randomUUID() });
      toast.success(`Payment ${res.data.payment_number} recorded`); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="accent" leftIcon={<Wallet className="h-4 w-4" />}>Record payment</Button></DialogTrigger>
      <DialogContent title="Pay supplier bill" description={`Remaining ${money(remaining, currency)}. Creates an OUTBOUND payment allocated to this bill.`} size="md">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount" required htmlFor="pb-amt"><Input id="pb-amt" name="amount" inputMode="decimal" defaultValue={remaining.toFixed(3)} required className="num" /></Field>
            <Field label="Method" htmlFor="pb-method"><Select id="pb-method" name="method" defaultValue="BANK_TRANSFER">{PAYMENT_METHODS.filter((m) => m !== "ONLINE").map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
            <Field label="Paid from" htmlFor="pb-acct"><Select id="pb-acct" name="accountId" defaultValue={accounts.find((a) => a.is_default)?.id}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</Select></Field>
            <Field label="Date" htmlFor="pb-date"><Input id="pb-date" type="date" name="paidAt" defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" })} /></Field>
            <Field label="Reference" htmlFor="pb-ref" className="sm:col-span-2"><Input id="pb-ref" name="reference" maxLength={200} placeholder="Transfer ref. / cheque n°" /></Field>
            <Field label="Notes" htmlFor="pb-notes" className="sm:col-span-2"><Textarea id="pb-notes" name="notes" rows={2} /></Field>
          </div>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={busy}>Record payment</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
