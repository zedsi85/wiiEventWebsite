"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban } from "lucide-react";
import { Button } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import { ReasonDialog } from "@/components/finance/controls";

export function PaymentActions({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ReasonDialog title="Cancel payment" description="The payment is kept for the audit trail with status CANCELLED; its allocations and ledger entry are reversed and the invoices/bills reopen."
      confirmLabel="Cancel payment" onConfirm={async (reason) => { await api.post(`/api/v1/payments/${id}/cancel`, { reason }); toast.success("Payment cancelled"); router.refresh(); }}
      trigger={<Button variant="danger" leftIcon={<Ban className="h-4 w-4" />}>Cancel payment</Button>} />
  );
}
