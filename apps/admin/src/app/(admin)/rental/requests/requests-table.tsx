"use client";

import { Badge, statusTone } from "@wiievent/ui";
import { RENTAL_REQUEST_KINDS, RENTAL_REQUEST_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { DateRangeFilter } from "@/components/rental/filters";
import { date, dateTime, money } from "@/lib/format";

export interface RequestRow {
  id: string; request_number: string; kind: string; status: string; source: string; contact_name: string; company_name: string | null; contact_email: string | null; contact_phone: string | null;
  starts_at: string; ends_at: string; estimated_total: number; currency: string; assigned_to: string | null; created_at: string;
  customer: { id: string; display_name: string } | null; rental_request_items: { count: number }[];
}

export function RequestsTable(props: { rows: RequestRow[]; names: Record<string, string>; users: { value: string; label: string }[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  const { names, users, ...rest } = props;
  return (
    <DataTable<RequestRow>
      {...rest}
      rowKey={(r) => r.id}
      rowHref={(r) => `/rental/requests/${r.id}`}
      searchPlaceholder="Search number, contact, company, e-mail…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={RENTAL_REQUEST_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="kind" label="Kind" options={RENTAL_REQUEST_KINDS.map((s) => ({ value: s, label: humanize(s) }))} />
          {users.length ? <FilterSelect param="assignedTo" label="Assignee" options={users} /> : null}
          <DateRangeFilter />
        </>
      }
      emptyTitle="No rental requests"
      emptyDescription="Requests arrive from the website booking form or are recorded here by the team."
      columns={[
        { key: "request_number", header: "Request", sortable: true, cell: (r) => (
          <span className="block min-w-0">
            <span className="block font-semibold text-strong">{r.request_number}</span>
            <span className="block text-[11px] text-muted">{humanize(r.kind)} · {humanize(r.source)}</span>
          </span>
        ) },
        { key: "contact_name", header: "Contact", sortable: true, cell: (r) => (
          <span className="block min-w-0 text-xs">
            <span className="block text-sm font-semibold text-strong truncate">{r.customer?.display_name ?? r.company_name ?? r.contact_name}</span>
            <span className="block text-muted truncate">{r.contact_name}{r.contact_email ? ` · ${r.contact_email}` : r.contact_phone ? ` · ${r.contact_phone}` : ""}</span>
          </span>
        ) },
        { key: "starts_at", header: "Period", sortable: true, cell: (r) => <span className="num text-xs">{dateTime(r.starts_at)}<span className="block text-muted">→ {dateTime(r.ends_at)}</span></span> },
        { key: "items", header: "Lines", align: "right", cell: (r) => <span className="num">{r.rental_request_items?.[0]?.count ?? 0}</span> },
        { key: "estimated_total", header: "Estimate", sortable: true, align: "right", cell: (r) => <span className="num">{money(r.estimated_total, r.currency)}</span> },
        { key: "assigned", header: "Assignee", cell: (r) => (r.assigned_to ? names[r.assigned_to] ?? "Assigned" : <span className="text-neutral-400">—</span>) },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
        { key: "created_at", header: "Received", sortable: true, align: "right", cell: (r) => <span className="num text-xs text-muted">{date(r.created_at)}</span> },
      ]}
    />
  );
}
