"use client";

import { Badge, statusTone } from "@wiievent/ui";
import { QUOTATION_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { DateRangeFilter } from "@/components/rental/filters";
import { date, dateTime, money } from "@/lib/format";

export interface QuotationRow {
  id: string; quotation_number: string; status: string; version: number; currency: string; starts_at: string; ends_at: string; total: number; deposit_amount: number;
  valid_until: string | null; sent_at: string | null; created_at: string; customer: { id: string; display_name: string; customer_number: string } | null;
}

export function QuotationsTable(props: { rows: QuotationRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <DataTable<QuotationRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/rental/quotations/${r.id}`}
      searchPlaceholder="Search number, recipient, signatory…"
      filters={<><FilterSelect param="status" label="Status" options={QUOTATION_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} /><DateRangeFilter /></>}
      emptyTitle="No quotations"
      emptyDescription="Create one from a rental request once the customer is identified."
      columns={[
        { key: "quotation_number", header: "Quotation", sortable: true, cell: (r) => <span className="block"><span className="block font-semibold text-strong">{r.quotation_number}</span><span className="font-mono text-[11px] text-muted">v{r.version}</span></span> },
        { key: "customer", header: "Customer", cell: (r) => r.customer?.display_name ?? "—" },
        { key: "starts_at", header: "Period", sortable: true, cell: (r) => <span className="num text-xs">{dateTime(r.starts_at)}<span className="block text-muted">→ {dateTime(r.ends_at)}</span></span> },
        { key: "total", header: "Total TTC", sortable: true, align: "right", cell: (r) => <span className="num font-semibold">{money(r.total, r.currency)}</span> },
        { key: "deposit", header: "Deposit", align: "right", cell: (r) => <span className="num text-xs text-muted">{money(r.deposit_amount, r.currency)}</span> },
        { key: "valid_until", header: "Valid until", sortable: true, cell: (r) => <span className={`num text-xs ${r.status === "SENT" && r.valid_until && r.valid_until < today ? "text-danger-500 font-semibold" : "text-muted"}`}>{date(r.valid_until)}</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
        { key: "created_at", header: "Created", sortable: true, align: "right", cell: (r) => <span className="num text-xs text-muted">{date(r.created_at)}</span> },
      ]}
    />
  );
}
