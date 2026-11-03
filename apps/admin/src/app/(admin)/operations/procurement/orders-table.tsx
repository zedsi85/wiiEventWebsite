"use client";

import { Badge, statusTone } from "@wiievent/ui";
import { PURCHASE_ORDER_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { date, dateTime, money } from "@/lib/format";

export interface PurchaseOrderRow {
  id: string; po_number: string; status: string; currency: string; total: number; net_total: number; expected_delivery_at: string | null; created_at: string; sent_at: string | null;
  supplier: { id: string; name: string } | null; project: { id: string; project_number: string; title: string } | null; order: { id: string; order_number: string } | null;
}

export function PurchaseOrdersTable({ rows, suppliers, projects, ...paging }: {
  rows: PurchaseOrderRow[]; suppliers: { id: string; name: string }[]; projects: { id: string; label: string }[];
  total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc";
}) {
  return (
    <DataTable<PurchaseOrderRow>
      {...paging}
      rows={rows}
      rowKey={(r) => r.id}
      rowHref={(r) => `/operations/procurement/${r.id}`}
      searchPlaceholder="Search PO number or notes…"
      filters={<>
        <FilterSelect param="status" label="Status" options={PURCHASE_ORDER_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
        <FilterSelect param="supplierId" label="Supplier" options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
        <FilterSelect param="projectId" label="Project" options={projects.map((p) => ({ value: p.id, label: p.label }))} />
      </>}
      emptyTitle="No purchase orders"
      emptyDescription="Create one here, from a supplier page, or from an event supplier requirement."
      columns={[
        { key: "po_number", header: "Number", sortable: true, cell: (r) => <span className="font-mono text-[13px] font-semibold text-strong">{r.po_number}</span> },
        { key: "supplier", header: "Supplier", cell: (r) => r.supplier?.name ?? "—" },
        { key: "for", header: "For", cell: (r) => <span className="text-xs">{r.project ? `${r.project.project_number} · ${r.project.title}` : r.order ? r.order.order_number : <span className="text-neutral-400">—</span>}</span> },
        { key: "expected_delivery_at", header: "Expected", sortable: true, cell: (r) => <span className="num text-xs">{dateTime(r.expected_delivery_at)}</span> },
        { key: "total", header: "Total TTC", sortable: true, align: "right", cell: (r) => <span className="num">{money(r.total, r.currency)}</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
        { key: "created_at", header: "Created", sortable: true, cell: (r) => <span className="num text-xs text-muted">{date(r.created_at)}</span> },
      ]}
    />
  );
}
