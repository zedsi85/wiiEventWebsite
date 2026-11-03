"use client";

import { Badge } from "@wiievent/ui";
import { CUSTOMER_TYPES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { date } from "@/lib/format";

export interface CustomerRow {
  id: string; customer_number: string; type: string; display_name: string; email: string | null; phone: string | null; industry: string | null; tags: string[]; is_active: boolean; created_at: string;
  owner: { id: string; full_name: string } | null;
}

export function CustomersTable(props: { rows: CustomerRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<CustomerRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/customers/${r.id}`}
      searchPlaceholder="Search name, email, phone or number…"
      filters={
        <>
          <FilterSelect param="type" label="Type" options={CUSTOMER_TYPES.map((t) => ({ value: t, label: humanize(t) }))} />
          <FilterSelect param="active" label="Status" options={[{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }]} />
        </>
      }
      emptyTitle="No customers yet"
      emptyDescription="Customers are created here, from website requests, or when an event brief is converted."
      columns={[
        { key: "display_name", header: "Customer", sortable: true, cell: (r) => (
          <span className="min-w-0 block">
            <span className="block font-semibold text-strong truncate">{r.display_name}</span>
            <span className="block font-mono text-[11px] text-muted">{r.customer_number}</span>
          </span>
        ) },
        { key: "type", header: "Type", sortable: true, cell: (r) => <Badge tone="neutral">{humanize(r.type)}</Badge> },
        { key: "contact", header: "Contact", cell: (r) => <span className="text-xs"><span className="block">{r.email ?? "—"}</span><span className="block text-muted">{r.phone ?? ""}</span></span> },
        { key: "industry", header: "Industry", cell: (r) => r.industry ?? <span className="text-neutral-400">—</span> },
        { key: "owner", header: "Owner", cell: (r) => r.owner?.full_name ?? <span className="text-neutral-400">—</span> },
        { key: "tags", header: "Tags", cell: (r) => <span className="flex flex-wrap gap-1">{r.tags.slice(0, 3).map((t) => <Badge key={t} tone="voltage">{t}</Badge>)}</span> },
        { key: "created_at", header: "Since", sortable: true, cell: (r) => <span className="text-xs text-muted num">{date(r.created_at)}</span> },
        { key: "status", header: "", align: "right", cell: (r) => r.is_active ? null : <Badge tone="danger">Inactive</Badge> },
      ]}
    />
  );
}
