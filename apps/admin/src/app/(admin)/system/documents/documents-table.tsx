"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { Badge, Button, type BadgeTone } from "@wiievent/ui";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { api, errorMessage } from "@/lib/api-client";

interface Row { id: string; kind: string; title: string; number: string | null; customer: string | null; version: number; sizeKb: number | null; updated: string }

const KINDS: { value: string; label: string; tone: BadgeTone }[] = [
  { value: "QUOTATION", label: "Quotation", tone: "voltage" }, { value: "PROPOSAL", label: "Proposal", tone: "voltage" },
  { value: "INVOICE", label: "Invoice", tone: "success" }, { value: "CREDIT_NOTE", label: "Credit note", tone: "warning" },
  { value: "PURCHASE_ORDER", label: "Purchase order", tone: "gold" }, { value: "PICK_LIST", label: "Pick list", tone: "neutral" },
  { value: "DELIVERY_NOTE", label: "Delivery note", tone: "neutral" }, { value: "RETURN_NOTE", label: "Return note", tone: "neutral" },
  { value: "CONTRACT", label: "Contract", tone: "ink" }, { value: "RECEIPT", label: "Receipt", tone: "neutral" }, { value: "OTHER", label: "Other", tone: "neutral" },
];
const kindOf = (k: string) => KINDS.find((x) => x.value === k) ?? { value: k, label: k, tone: "neutral" as BadgeTone };

function OpenButton({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const open = async () => {
    // Open the tab during the click so browsers do not treat it as a pop-up, then point it at the signed link.
    const tab = window.open("", "_blank");
    setBusy(true);
    try {
      const res = await api.get<{ data: { url: string } }>(`/api/v1/documents/${id}/url`);
      if (tab) tab.location.href = res.data.url; else window.location.href = res.data.url;
    } catch (err) { tab?.close(); toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  return <Button variant="ghost" size="sm" loading={busy} onClick={open} leftIcon={<ExternalLink className="h-3.5 w-3.5" />}>Open</Button>;
}

export function DocumentsTable(props: { rows: Row[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<Row>
      {...props}
      rowKey={(r) => r.id}
      searchPlaceholder="Search title or number…"
      emptyTitle="No documents yet"
      emptyDescription="Documents appear here when a quotation, proposal, invoice or delivery note is generated."
      filters={<FilterSelect param="kind" label="Type" options={KINDS.map((k) => ({ value: k.value, label: k.label }))} />}
      columns={[
        { key: "updated_at", header: "Updated", sortable: true, cell: (r) => <span className="num whitespace-nowrap text-xs">{r.updated}</span> },
        { key: "kind", header: "Type", sortable: true, cell: (r) => <Badge tone={kindOf(r.kind).tone}>{kindOf(r.kind).label}</Badge> },
        { key: "number", header: "Number", sortable: true, cell: (r) => <span className="num text-xs">{r.number ?? "—"}</span> },
        { key: "title", header: "Title", sortable: true, cell: (r) => <span className="text-sm text-strong">{r.title}</span> },
        { key: "customer", header: "Customer", cell: (r) => <span className="text-xs text-muted">{r.customer ?? "—"}</span> },
        { key: "version", header: "Version", cell: (r) => <span className="num text-xs text-muted">v{r.version}{r.sizeKb != null ? ` · ${r.sizeKb} KB` : ""}</span> },
        { key: "open", header: "", align: "right", cell: (r) => <OpenButton id={r.id} /> },
      ]}
    />
  );
}
