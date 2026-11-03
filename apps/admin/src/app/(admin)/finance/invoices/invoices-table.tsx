"use client";

import { Badge, statusTone } from "@wiievent/ui";
import { BUSINESS_DIVISIONS, INVOICE_KINDS, INVOICE_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { DateParam } from "@/components/finance/controls";
import { date, money } from "@/lib/format";

export interface InvoiceRow {
  id: string; invoice_number: string | null; draft_reference: string; kind: string; status: string; division: string; currency: string;
  issue_date: string | null; due_date: string | null; net_total: number; total: number; paid_total: number; balance_due: number | null;
  customer: { id: string; display_name: string; customer_number: string } | null;
}

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });

export function InvoicesTable(props: { rows: InvoiceRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; customers: { id: string; label: string }[] }) {
  const t = today();
  const isOverdue = (r: InvoiceRow) => (r.status === "ISSUED" || r.status === "PARTIALLY_PAID") && !!r.due_date && r.due_date < t;
  return (
    <DataTable<InvoiceRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/finance/invoices/${r.id}`}
      searchPlaceholder="Search number, draft reference or notes…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={[{ value: "OPEN", label: "Open (unpaid)" }, { value: "OVERDUE", label: "Overdue" }, ...INVOICE_STATUSES.map((s) => ({ value: s, label: humanize(s) }))]} />
          <FilterSelect param="kind" label="Kind" options={INVOICE_KINDS.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="division" label="Division" options={BUSINESS_DIVISIONS.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="customerId" label="Customer" options={props.customers.map((c) => ({ value: c.id, label: c.label }))} />
          <DateParam param="from" label="Issued from" />
          <DateParam param="to" label="Issued to" />
        </>
      }
      emptyTitle="No invoices"
      emptyDescription="Create invoices from a rental order, an event project (deposit or final) or manually."
      columns={[
        { key: "invoice_number", header: "Invoice", sortable: true, cell: (r) => (
          <span className="block min-w-0">
            <span className="block font-semibold text-strong">{r.invoice_number ?? <span className="text-muted">{r.draft_reference}</span>}</span>
            <span className="block text-[11px] text-muted">{humanize(r.kind)} · {r.division === "RENTAL" ? "Rental" : "Events"}</span>
          </span>
        ) },
        { key: "customer", header: "Customer", cell: (r) => <span className="block max-w-[220px] truncate">{r.customer?.display_name ?? "—"}</span> },
        { key: "issue_date", header: "Issued", sortable: true, cell: (r) => <span className="num text-xs">{date(r.issue_date)}</span> },
        { key: "due_date", header: "Due", sortable: true, cell: (r) => <span className={`num text-xs ${isOverdue(r) ? "font-semibold text-danger-500" : ""}`}>{date(r.due_date)}{isOverdue(r) ? " · overdue" : ""}</span> },
        { key: "total", header: "Total TTC", sortable: true, align: "right", cell: (r) => <span className="num">{money(r.total, r.currency)}</span> },
        { key: "balance_due", header: "Balance", sortable: true, align: "right", cell: (r) => r.status === "DRAFT" || r.status === "CANCELLED" ? <span className="text-neutral-400">—</span> : <span className={`num ${Number(r.balance_due) > 0 ? (isOverdue(r) ? "font-semibold text-danger-500" : "font-semibold text-strong") : "text-muted"}`}>{money(r.balance_due, r.currency)}</span> },
        { key: "status", header: "Status", sortable: true, align: "right", cell: (r) => <Badge tone={isOverdue(r) ? "danger" : statusTone(r.status)}>{isOverdue(r) ? "Overdue" : humanize(r.status)}</Badge> },
      ]}
    />
  );
}
