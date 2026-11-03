"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Badge, Button, Input, statusTone } from "@wiievent/ui";
import { MAINTENANCE_STATUSES, humanize } from "@wiievent/shared/enums";
import { inventory as inv } from "@wiievent/validation";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { dateTime, money } from "@/lib/format";
import { MaintenanceActions } from "@/components/inventory/maintenance";
import type { MaintenanceRow } from "@/components/inventory/maintenance-table";

function RangeFilter({ from, to, equipmentFiltered }: { from?: string; to?: string; equipmentFiltered: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  };
  return (
    <span className="flex items-center gap-1.5">
      <Input type="date" aria-label="From" className="h-10 w-40 text-[13px]" defaultValue={from ?? ""} onChange={(e) => set({ from: e.target.value || null })} />
      <span className="text-xs text-muted">→</span>
      <Input type="date" aria-label="To" className="h-10 w-40 text-[13px]" defaultValue={to ?? ""} onChange={(e) => set({ to: e.target.value || null })} />
      {equipmentFiltered ? <Button size="sm" variant="ghost" onClick={() => set({ equipmentId: null })}>All equipment</Button> : null}
    </span>
  );
}

export function MaintenanceList(props: { rows: MaintenanceRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; warehouses: { id: string; code: string }[]; canWrite: boolean; from?: string; to?: string; equipmentFiltered: boolean }) {
  const { warehouses, canWrite, from, to, equipmentFiltered, ...rest } = props;
  return (
    <DataTable<MaintenanceRow>
      {...rest}
      rowKey={(r) => r.id}
      searchPlaceholder="Search description or outcome…"
      filters={
        <>
          <FilterSelect param="status" label="Status" options={MAINTENANCE_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          <FilterSelect param="kind" label="Kind" options={inv.MAINTENANCE_KINDS.map((k) => ({ value: k, label: humanize(k) }))} />
          <FilterSelect param="warehouseId" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.code }))} />
          <RangeFilter from={from} to={to} equipmentFiltered={equipmentFiltered} />
        </>
      }
      emptyTitle="No maintenance records"
      emptyDescription={canWrite ? "Schedule preventive work, repairs, inspections or calibrations." : undefined}
      columns={[
        { key: "equipment", header: "Equipment", cell: (r) => r.equipment ? <Link href={`/rental/catalog/${r.equipment.id}?tab=maintenance`} className="block min-w-0"><span className="block truncate font-semibold text-strong hover:underline">{r.equipment.name}</span><span className="block font-mono text-[11px] text-muted">{r.equipment.sku}</span></Link> : "—" },
        { key: "kind", header: "Kind", sortable: true, cell: (r) => <Badge tone="neutral">{humanize(r.kind)}</Badge> },
        { key: "units", header: "Units", cell: (r) => <span className="text-sm">{r.asset ? <span className="font-mono text-xs">{r.asset.asset_tag}</span> : <span className="num">{r.quantity}</span>}<span className="block text-[11px] text-muted">{r.warehouse?.code}</span></span> },
        { key: "scheduled_period", header: "Period", sortable: true, cell: (r) => <span className="text-xs num">{dateTime(r.starts_at)}<span className="block text-muted">→ {dateTime(r.ends_at)}</span></span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
        { key: "notes", header: "Notes", cell: (r) => <span className="block max-w-64 truncate text-xs text-muted">{r.outcome ?? r.description ?? "—"}</span> },
        { key: "cost", header: "Cost", align: "right", cell: (r) => <span className="num text-sm">{r.cost != null ? money(r.cost) : "—"}</span> },
        ...(canWrite ? [{ key: "actions", header: "", align: "right" as const, cell: (r: MaintenanceRow) => <MaintenanceActions record={r} /> }] : []),
      ]}
    />
  );
}
