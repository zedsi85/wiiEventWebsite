"use client";

import { Badge, statusTone } from "@wiievent/ui";
import { SUPPLIER_BILL_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { DateParam } from "@/components/finance/controls";
import { date, money } from "@/lib/format";

export interface BillRow {
  id: string; bill_number: string; status: string; currency: string; bill_date: string; due_date: string | null; net_total: number; tax_total: number; total: number; paid_total: number; category: string | null;
  supplier: { id: string; name: string; supplier_number: string } | null; event_project: { id: string; project_number: string; title: string } | null; purchase_order: { id: string; po_number: string } | null;
}
type Opt = { id: string; label: string };

export function BillsTable(props: { rows: BillRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; suppliers: Opt[]; projects: Opt[] }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Tunis" });
  const overdue = (r: BillRow) => ["RECEIVED", "APPROVED", "PARTIALLY_PAID"].includes(r.status) && !!r.due_date && r.due_date < today;
  return (
    <DataTable<BillRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/finance/bills/${r.id}`}
      searchPlaceholder="Search bill number, description or category…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={[{ value: "OPEN", label: "Open (unpaid)" }, { value: "OVERDUE", label: "Overdue" }, ...SUPPLIER_BILL_STATUSES.map((s) => ({ value: s, label: humanize(s) }))]} />
          <FilterSelect param="supplierId" label="Supplier" options={props.suppliers.map((s) => ({ value: s.id, label: s.label }))} />
          <FilterSelect param="eventProjectId" label="Project" options={props.projects.map((s) => ({ value: s.id, label: s.label }))} />
          <DateParam param="dueFrom" label="Due from" />
          <DateParam param="dueTo" label="Due to" />
        </>
      }
      emptyTitle="No supplier bills"
      emptyDescription="Record bills manually or from a purchase order."
      columns={[
        { key: "bill_number", header: "Bill", sortable: true, cell: (r) => (
          <span className="block"><span className="block font-semibold text-strong">{r.bill_number}</span><span className="block text-[11px] text-muted">{r.supplier?.name ?? "—"}{r.purchase_order ? ` · ${r.purchase_order.po_number}` : ""}</span></span>
        ) },
        { key: "project", header: "Project", cell: (r) => <span className="text-xs">{r.event_project ? `${r.event_project.project_number}` : "—"}</span> },
        { key: "bill_date", header: "Date", sortable: true, cell: (r) => <span className="num text-xs">{date(r.bill_date)}</span> },
        { key: "due_date", header: "Due", sortable: true, cell: (r) => <span className={`num text-xs ${overdue(r) ? "font-semibold text-danger-500" : ""}`}>{date(r.due_date)}{overdue(r) ? " · overdue" : ""}</span> },
        { key: "total", header: "Total TTC", sortable: true, align: "right", cell: (r) => <span className="num">{money(r.total, r.currency)}</span> },
        { key: "open", header: "To pay", align: "right", cell: (r) => r.status === "CANCELLED" || r.status === "PAID" ? <span className="text-neutral-400">—</span> : <span className={`num font-semibold ${overdue(r) ? "text-danger-500" : "text-strong"}`}>{money(Number(r.total) - Number(r.paid_total), r.currency)}</span> },
        { key: "status", header: "Status", sortable: true, align: "right", cell: (r) => <Badge tone={overdue(r) ? "danger" : statusTone(r.status)}>{overdue(r) ? "Overdue" : humanize(r.status)}</Badge> },
      ]}
    />
  );
}
