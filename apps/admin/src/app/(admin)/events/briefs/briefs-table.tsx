"use client";

import { Badge, statusTone } from "@wiievent/ui";
import { EVENT_BRIEF_STATUSES, EVENT_TYPES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { date, money } from "@/lib/format";

export interface BriefRow {
  id: string; brief_number: string; status: string; source: string; title: string; event_type: string; event_date: string | null; city: string | null; location_name: string | null;
  expected_attendees: number | null; estimated_budget: number | null; currency: string; contact_name: string; company_name: string | null; assigned_name: string | null; created_at: string;
  customer: { id: string; display_name: string } | null;
}

export function BriefsTable(props: { rows: BriefRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<BriefRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/events/briefs/${r.id}`}
      searchPlaceholder="Search title, contact, company, city or number…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={EVENT_BRIEF_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="eventType" label="Type" options={EVENT_TYPES.map((s) => ({ value: s, label: humanize(s) }))} />
        </>
      }
      emptyTitle="No briefs"
      emptyDescription="Briefs arrive from the website form or are recorded here with “New brief”."
      columns={[
        { key: "title", header: "Brief", sortable: true, cell: (r) => (
          <span className="block min-w-0">
            <span className="block truncate font-semibold text-strong">{r.title}</span>
            <span className="block font-mono text-[11px] text-muted">{r.brief_number} · {humanize(r.source)}</span>
          </span>
        ) },
        { key: "contact", header: "Client", cell: (r) => <span className="text-xs"><span className="block text-strong">{r.customer?.display_name ?? r.company_name ?? r.contact_name}</span><span className="block text-muted">{r.contact_name}</span></span> },
        { key: "event_type", header: "Type", cell: (r) => <Badge tone="neutral">{humanize(r.event_type)}</Badge> },
        { key: "event_date", header: "Date", sortable: true, cell: (r) => <span className="num text-xs">{date(r.event_date)}</span> },
        { key: "where", header: "Where", cell: (r) => <span className="text-xs">{[r.location_name, r.city].filter(Boolean).join(", ") || "—"}</span> },
        { key: "estimated_budget", header: "Budget", sortable: true, align: "right", cell: (r) => (r.estimated_budget != null ? money(r.estimated_budget, r.currency) : "—") },
        { key: "assigned", header: "Assigned", cell: (r) => r.assigned_name ?? <span className="text-neutral-400">—</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
      ]}
    />
  );
}
