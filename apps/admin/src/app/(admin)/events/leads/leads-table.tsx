"use client";

import Link from "next/link";
import { Badge, statusTone } from "@wiievent/ui";
import { LEAD_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { date, money } from "@/lib/format";

export interface EventLeadRow {
  id: string; lead_number: string; status: string; source: string; title: string; contact_name: string | null; company_name: string | null; contact_email: string | null; contact_phone: string | null;
  event_date: string | null; estimated_value: number | null; currency: string; owner_name: string | null; converted_event_project_id: string | null; created_at: string;
  customer: { id: string; display_name: string } | null;
}

export function LeadsTable(props: { rows: EventLeadRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<EventLeadRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/customers/pipeline/${r.id}`}
      searchPlaceholder="Search title, contact, company or number…"
      filters={<FilterSelect param="status" label="Stage" options={LEAD_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />}
      emptyTitle="No event leads"
      emptyDescription="Event leads are created by website briefs, internal briefs and the CRM pipeline."
      columns={[
        { key: "title", header: "Lead", sortable: true, cell: (r) => (
          <span className="block min-w-0">
            <span className="block truncate font-semibold text-strong">{r.title}</span>
            <span className="block font-mono text-[11px] text-muted">{r.lead_number} · {humanize(r.source)}</span>
          </span>
        ) },
        { key: "customer", header: "Customer / contact", cell: (r) => (
          <span className="text-xs"><span className="block text-strong">{r.customer?.display_name ?? r.company_name ?? r.contact_name ?? "—"}</span><span className="block text-muted">{r.contact_email ?? r.contact_phone ?? ""}</span></span>
        ) },
        { key: "event_date", header: "Event date", sortable: true, cell: (r) => <span className="num text-xs">{date(r.event_date)}</span> },
        { key: "estimated_value", header: "Value", sortable: true, align: "right", cell: (r) => (r.estimated_value != null ? money(r.estimated_value, r.currency) : "—") },
        { key: "owner", header: "Owner", cell: (r) => r.owner_name ?? <span className="text-neutral-400">Unassigned</span> },
        { key: "status", header: "Stage", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
        { key: "project", header: "", align: "right", cell: (r) => (r.converted_event_project_id ? <Link onClick={(e) => e.stopPropagation()} href={`/events/projects/${r.converted_event_project_id}`} className="text-xs font-semibold text-voltage-600 hover:underline">Project →</Link> : null) },
      ]}
    />
  );
}
