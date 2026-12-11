"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, Undo2 } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTrigger, Field, Input, Select, Textarea } from "@wiievent/ui";
import { PAYMENT_METHODS, humanize } from "@wiievent/shared/enums";
import { api, errorMessage } from "@/lib/api-client";
import { money } from "@/lib/format";
import { ReasonDialog } from "@/components/finance/controls";

/** Pays the customer's credit held on this payment back (outbound payment linked to it). */
export function RefundCreditDialog({ id, available, currency }: { id: string; available: number; currency: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(available.toFixed(3));
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const reason = String(fd.get("reason") ?? "").trim();
    if (!reason) { setError("Please give a reason."); return; }
    setBusy(true); setError(null);
    try {
      const res = await api.post<{ data: { payment_number: string } }>(`/api/v1/payments/${id}/refund`, { amount: amount.replace(",", "."), method: fd.get("method"), reason }, { idempotencyKey: crypto.randomUUID() });
      toast.success(`Refund ${res.data.payment_number} recorded`); setOpen(false); router.refresh();
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="secondary" leftIcon={<Undo2 className="h-4 w-4" />}>Refund credit</Button></DialogTrigger>
      <DialogContent title="Refund customer credit" description={`${money(available, currency)} of this payment is neither allocated to an invoice nor refunded. The refund is recorded as an outbound payment.`} size="sm">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Amount" required htmlFor="rf-amount"><Input id="rf-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="num" /></Field>
          <Field label="Method" htmlFor="rf-method"><Select id="rf-method" name="method" defaultValue="BANK_TRANSFER">{PAYMENT_METHODS.filter((m) => m !== "ONLINE").map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
          <Field label="Reason" required htmlFor="rf-reason"><Textarea id="rf-reason" name="reason" rows={2} maxLength={1000} /></Field>
          {error ? <p className="text-sm text-danger-500">{error}</p> : null}
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOpen(false)}>Close</Button><Button type="submit" variant="accent" loading={busy}>Record refund</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentActions({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ReasonDialog title="Cancel payment" description="The payment is kept for the audit trail with status CANCELLED; its allocations and ledger entry are reversed and the invoices/bills reopen."
      confirmLabel="Cancel payment" onConfirm={async (reason) => { await api.post(`/api/v1/payments/${id}/cancel`, { reason }); toast.success("Payment cancelled"); router.refresh(); }}
      trigger={<Button variant="danger" leftIcon={<Ban className="h-4 w-4" />}>Cancel payment</Button>} />
  );
}
