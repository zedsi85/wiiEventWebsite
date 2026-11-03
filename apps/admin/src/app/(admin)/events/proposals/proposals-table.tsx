"use client";

import { Badge, statusTone } from "@wiievent/ui";
import { QUOTATION_STATUSES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { date, money, percent } from "@/lib/format";

export interface ProposalListRow {
  id: string; proposal_number: string; status: string; title: string; currency: string; valid_until: string | null; sent_at: string | null; created_at: string;
  project: { id: string; project_number: string; title: string; status: string } | null; customer: { id: string; display_name: string } | null;
  current: { id: string; version_number: number; status: string; net_total: number; total: number; expected_margin_percent: number } | null;
}

export function ProposalsTable(props: { rows: ProposalListRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<ProposalListRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/events/proposals/${r.id}`}
      searchPlaceholder="Search title or number…"
      filters={<FilterSelect param="status" label="Status" options={QUOTATION_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />}
      emptyTitle="No proposals"
      emptyDescription="Open an event project and use “New proposal”."
      columns={[
        { key: "title", header: "Proposal", sortable: true, cell: (r) => (
          <span className="block min-w-0"><span className="block truncate font-semibold text-strong">{r.title}</span><span className="block font-mono text-[11px] text-muted">{r.proposal_number} · v{r.current?.version_number ?? 1} {r.current ? humanize(r.current.status) : ""}</span></span>
        ) },
        { key: "customer", header: "Customer", cell: (r) => r.customer?.display_name ?? "—" },
        { key: "project", header: "Project", cell: (r) => <span className="text-xs"><span className="block text-strong">{r.project?.title ?? "—"}</span><span className="block font-mono text-muted">{r.project?.project_number}</span></span> },
        { key: "net", header: "Net", align: "right", cell: (r) => money(r.current?.net_total ?? 0, r.currency) },
        { key: "total", header: "Total TTC", align: "right", cell: (r) => money(r.current?.total ?? 0, r.currency) },
        { key: "margin", header: "Margin", align: "right", cell: (r) => percent(r.current?.expected_margin_percent ?? 0) },
        { key: "valid_until", header: "Valid until", sortable: true, cell: (r) => <span className="num text-xs">{date(r.valid_until)}</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
      ]}
    />
  );
}
