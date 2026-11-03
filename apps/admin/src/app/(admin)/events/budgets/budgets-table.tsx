"use client";

import { Badge, cn, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { events } from "@wiievent/validation";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { dateTime, money, percent } from "@/lib/format";
import { variance } from "@/components/events/lib";

export interface BudgetRow {
  id: string; project_id: string; version: number; status: string; currency: string; total_revenue: number; total_estimated_cost: number; total_actual_cost: number; expected_margin_percent: number;
  approved_at: string | null; created_at: string; project: { id: string; project_number: string; title: string; status: string; starts_at: string | null } | null;
}

export function BudgetsTable(props: { rows: BudgetRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<BudgetRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/events/projects/${r.project_id}?tab=budget`}
      searchPlaceholder="Search project title or number…"
      filters={<FilterSelect param="status" label="Status" options={events.BUDGET_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />}
      emptyTitle="No budgets"
      emptyDescription="Budgets are created when a proposal approval is recorded."
      columns={[
        { key: "project", header: "Project", cell: (r) => (
          <span className="block min-w-0"><span className="block truncate font-semibold text-strong">{r.project?.title ?? "—"}</span><span className="block font-mono text-[11px] text-muted">{r.project?.project_number} · v{r.version} · {dateTime(r.project?.starts_at)}</span></span>
        ) },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
        { key: "total_revenue", header: "Revenue", sortable: true, align: "right", cell: (r) => money(r.total_revenue, r.currency) },
        { key: "total_estimated_cost", header: "Estimated", sortable: true, align: "right", cell: (r) => money(r.total_estimated_cost, r.currency) },
        { key: "total_actual_cost", header: "Actual", sortable: true, align: "right", cell: (r) => money(r.total_actual_cost, r.currency) },
        { key: "variance", header: "Variance", align: "right", cell: (r) => { const v = variance(r.total_estimated_cost, r.total_actual_cost); return <span className={cn(v > 0 && "text-danger-500")}>{v > 0 ? "+" : ""}{money(v, r.currency)}</span>; } },
        { key: "expected_margin_percent", header: "Margin", sortable: true, align: "right", cell: (r) => percent(r.expected_margin_percent) },
      ]}
    />
  );
}
