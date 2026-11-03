"use client";

import { Badge } from "@wiievent/ui";
import { DataTable } from "@/components/data/data-table";

interface Row { id: string; first_name: string; last_name: string; job_title: string | null; email: string | null; phone: string | null; mobile: string | null; is_primary: boolean; receives_invoices: boolean; customer: { id: string; display_name: string; customer_number: string } | null }

export function ContactsTable(props: { rows: Row[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<Row>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => (r.customer ? `/customers/${r.customer.id}` : undefined)}
      searchPlaceholder="Search name, email or phone…"
      emptyTitle="No contacts"
      columns={[
        { key: "last_name", header: "Name", sortable: true, cell: (r) => <span className="font-semibold text-strong">{r.first_name} {r.last_name}{r.is_primary ? <Badge tone="gold" className="ml-2">Primary</Badge> : null}</span> },
        { key: "customer", header: "Customer", cell: (r) => r.customer ? <span>{r.customer.display_name} <span className="font-mono text-[11px] text-muted">{r.customer.customer_number}</span></span> : "—" },
        { key: "job", header: "Job title", cell: (r) => r.job_title ?? <span className="text-neutral-400">—</span> },
        { key: "email", header: "Email", sortable: true, cell: (r) => r.email ?? <span className="text-neutral-400">—</span> },
        { key: "phone", header: "Phone", cell: (r) => r.phone ?? r.mobile ?? <span className="text-neutral-400">—</span> },
        { key: "inv", header: "", cell: (r) => r.receives_invoices ? <Badge tone="neutral">Invoices</Badge> : null },
      ]}
    />
  );
}
