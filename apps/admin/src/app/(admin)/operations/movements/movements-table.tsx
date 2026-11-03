"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Badge, Button, Input } from "@wiievent/ui";
import { MOVEMENT_TYPES, humanize } from "@wiievent/shared/enums";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { dateTime, money } from "@/lib/format";
import { MovementDelta, movementTone, type MovementRow } from "@/components/inventory/movements-list";

function DateRange({ from, to, equipmentFiltered }: { from?: string; to?: string; equipmentFiltered: boolean }) {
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

export function MovementsTable(props: { rows: MovementRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; warehouses: { id: string; code: string }[]; from?: string; to?: string; equipmentFiltered: boolean }) {
  const { warehouses, from, to, equipmentFiltered, ...rest } = props;
  return (
    <DataTable<MovementRow>
      {...rest}
      dense
      rowKey={(r) => r.id}
      rowHref={(r) => (r.equipment ? `/rental/catalog/${r.equipment.id}?tab=movements` : undefined)}
      searchPlaceholder="Search reason or reference…"
      filters={
        <>
          <FilterSelect param="movementType" label="Type" options={MOVEMENT_TYPES.map((t) => ({ value: t, label: humanize(t) }))} />
          <FilterSelect param="warehouseId" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.code }))} />
          <DateRange from={from} to={to} equipmentFiltered={equipmentFiltered} />
        </>
      }
      emptyTitle="No movements"
      emptyDescription="Nothing matches these filters."
      columns={[
        { key: "occurred_at", header: "When", sortable: true, cell: (r) => <span className="text-xs num text-muted">{dateTime(r.occurred_at)}</span> },
        { key: "movement_type", header: "Type", sortable: true, cell: (r) => <Badge tone={movementTone(r.movement_type)}>{humanize(r.movement_type)}</Badge> },
        { key: "equipment", header: "Equipment", cell: (r) => <span className="block min-w-0"><span className="block truncate text-sm font-semibold text-strong">{r.equipment?.name}</span><span className="block font-mono text-[11px] text-muted">{r.equipment?.sku}{r.asset ? ` · ${r.asset.asset_tag}` : ""}</span></span> },
        { key: "warehouse", header: "Warehouse", cell: (r) => <span className="text-sm">{r.warehouse?.code}{r.counterpart ? <span className="text-xs text-muted"> ↔ {r.counterpart.code}</span> : null}</span> },
        { key: "quantity", header: "Qty", sortable: true, align: "right", cell: (r) => <span className="num font-semibold">{r.quantity}</span> },
        { key: "effect", header: "Effect", cell: (r) => <MovementDelta type={r.movement_type} quantity={r.quantity} /> },
        { key: "ref", header: "Reference / reason", cell: (r) => <span className="block max-w-72 truncate text-xs text-muted">{[r.reference_type, r.reason].filter(Boolean).join(" · ") || "—"}{r.unit_cost != null ? ` · ${money(r.unit_cost)}/u` : ""}</span> },
      ]}
    />
  );
}
