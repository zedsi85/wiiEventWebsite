"use client";

import { Badge } from "@wiievent/ui";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { date } from "@/lib/format";

export interface BalanceTableRow {
  equipment_id: string; warehouse_id: string; quantity_total: number; quantity_on_hand: number; quantity_out: number; updated_at: string;
  equipment: { id: string; sku: string; name: string; unit: string; tracking_type: string; is_active: boolean; category: { name: string } | null } | null;
  warehouse: { code: string; name: string } | null;
}

export function BalancesTable(props: { rows: BalanceTableRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; warehouses: { id: string; code: string; name: string }[]; categories: { id: string; name: string }[]; lowThreshold: number }) {
  const { warehouses, categories, lowThreshold, ...rest } = props;
  return (
    <DataTable<BalanceTableRow>
      {...rest}
      rowKey={(r) => `${r.equipment_id}:${r.warehouse_id}`}
      rowHref={(r) => `/rental/catalog/${r.equipment_id}?tab=stock`}
      searchPlaceholder="Search equipment name or SKU…"
      filters={
        <>
          <FilterSelect param="warehouseId" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.code }))} />
          {categories.length ? <FilterSelect param="categoryId" label="Category" options={categories.map((c) => ({ value: c.id, label: c.name }))} /> : null}
          <FilterSelect param="stock" label="Stock" options={[{ value: "low", label: `Low (≤ ${lowThreshold} on hand)` }, { value: "out", label: "None on hand" }]} />
        </>
      }
      emptyTitle="No stock lines"
      emptyDescription="Stock lines appear after the first receipt or asset registration."
      columns={[
        { key: "equipment", header: "Equipment", cell: (r) => (
          <span className="block min-w-0">
            <span className="block truncate font-semibold text-strong">{r.equipment?.name}</span>
            <span className="block font-mono text-[11px] text-muted">{r.equipment?.sku}{r.equipment?.category ? ` · ${r.equipment.category.name}` : ""}</span>
          </span>
        ) },
        { key: "warehouse", header: "Warehouse", cell: (r) => <span className="text-sm"><span className="font-semibold">{r.warehouse?.code}</span> <span className="text-xs text-muted">{r.warehouse?.name}</span></span> },
        { key: "tracking", header: "Tracking", cell: (r) => <Badge tone={r.equipment?.tracking_type === "SERIALIZED" ? "voltage" : "neutral"}>{r.equipment?.tracking_type === "SERIALIZED" ? "Serialized" : "Bulk"}</Badge> },
        { key: "quantity_total", header: "Owned", sortable: true, align: "right", cell: (r) => <span className="num font-semibold text-strong">{r.quantity_total}</span> },
        { key: "quantity_on_hand", header: "On hand", sortable: true, align: "right", cell: (r) => <span className={`num ${r.quantity_on_hand === 0 ? "text-danger-500 font-semibold" : r.quantity_on_hand <= lowThreshold ? "text-warning-500 font-semibold" : ""}`}>{r.quantity_on_hand}</span> },
        { key: "out", header: "Out / maint.", align: "right", cell: (r) => <span className="num text-muted">{r.quantity_out}</span> },
        { key: "unit", header: "Unit", cell: (r) => <span className="text-xs text-muted">{r.equipment?.unit}</span> },
        { key: "updated_at", header: "Updated", sortable: true, align: "right", cell: (r) => <span className="text-xs text-muted num">{date(r.updated_at)}</span> },
      ]}
    />
  );
}
