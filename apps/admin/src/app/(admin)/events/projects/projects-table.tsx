"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Badge, Input, statusTone } from "@wiievent/ui";
import { EVENT_PROJECT_STATUSES, EVENT_TYPES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { dateTime, money } from "@/lib/format";

export interface ProjectRow {
  id: string; project_number: string; status: string; title: string; event_type: string; starts_at: string | null; ends_at: string | null; venue_name: string | null; city: string | null;
  contract_value: number; estimated_cost: number; actual_cost: number; currency: string; pm_name: string | null; customer: { id: string; display_name: string } | null;
}

function DateFilter({ param, label }: { param: string; label: string }) {
  const router = useRouter(); const pathname = usePathname(); const params = useSearchParams();
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      {label}
      <Input type="date" className="h-10 w-40 text-[13px]" value={params.get(param) ?? ""} onChange={(e) => {
        const next = new URLSearchParams(params.toString());
        if (e.target.value) next.set(param, e.target.value); else next.delete(param);
        next.delete("page"); router.push(`${pathname}?${next.toString()}`);
      }} />
    </label>
  );
}

export function ProjectsTable({ people, showContract, ...props }: { rows: ProjectRow[]; showContract: boolean; people: { value: string; label: string }[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<ProjectRow>
      {...props}
      rowKey={(r) => r.id}
      rowHref={(r) => `/events/projects/${r.id}`}
      searchPlaceholder="Search title, number, venue or city…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={EVENT_PROJECT_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="projectManagerId" label="PM" options={people} />
          <FilterSelect param="eventType" label="Type" options={EVENT_TYPES.map((s) => ({ value: s, label: humanize(s) }))} />
          <DateFilter param="from" label="From" />
          <DateFilter param="to" label="To" />
        </>
      }
      emptyTitle="No projects"
      emptyDescription="Projects are created by converting a brief or with “New project”."
      columns={[
        { key: "title", header: "Project", sortable: true, cell: (r) => (
          <span className="block min-w-0">
            <span className="block truncate font-semibold text-strong">{r.title}</span>
            <span className="block font-mono text-[11px] text-muted">{r.project_number} · {humanize(r.event_type)}</span>
          </span>
        ) },
        { key: "customer", header: "Customer", cell: (r) => r.customer?.display_name ?? "—" },
        { key: "starts_at", header: "Event", sortable: true, cell: (r) => <span className="text-xs"><span className="block num">{dateTime(r.starts_at)}</span><span className="block text-muted">{[r.venue_name, r.city].filter(Boolean).join(", ")}</span></span> },
        { key: "pm", header: "PM", cell: (r) => r.pm_name ?? <span className="text-neutral-400">—</span> },
        ...(showContract ? [{ key: "contract_value", header: "Contract", sortable: true, align: "right" as const, cell: (r: ProjectRow) => (Number(r.contract_value) ? money(r.contract_value, r.currency) : "—") }] : []),
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
      ]}
    />
  );
}
