"use client";

import { useRouter } from "next/navigation";
import { Send, Trash2 } from "lucide-react";
import { Button } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import { SignedUrlButton, useAction } from "@/components/finance/controls";

export function CreditNoteActions({ id, status, canIssue, hasLines, invoiceId }: { id: string; status: string; canIssue: boolean; hasLines: boolean; invoiceId: string | null }) {
  const router = useRouter();
  const { busy, run } = useAction();
  const isDraft = status === "DRAFT";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SignedUrlButton endpoint={`/api/v1/credit-notes/${id}/pdf`} label={isDraft ? "Preview PDF" : "Download PDF"} />
      {isDraft && canIssue ? (
        <Button variant="ghost" loading={busy === "delete"} leftIcon={<Trash2 className="h-4 w-4" />} onClick={async () => {
          if (!confirm("Delete this draft credit note?")) return;
          if (await run("delete", () => api.delete(`/api/v1/credit-notes/${id}`), "Draft deleted")) router.push(invoiceId ? `/finance/invoices/${invoiceId}` : "/finance/invoices");
        }}>Delete draft</Button>
      ) : null}
      {isDraft && canIssue ? (
        <Button variant="accent" disabled={!hasLines} loading={busy === "issue"} leftIcon={<Send className="h-4 w-4" />} onClick={() => {
          if (!confirm("Issue this credit note? It is numbered, becomes immutable and reduces the invoice balance.")) return;
          void run("issue", () => api.post(`/api/v1/credit-notes/${id}/issue`), "Credit note issued");
        }}>Issue credit note</Button>
      ) : null}
    </div>
  );
}
