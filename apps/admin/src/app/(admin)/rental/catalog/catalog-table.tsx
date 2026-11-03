"use client";

import { ImageOff } from "lucide-react";
import { Badge } from "@wiievent/ui";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { money } from "@/lib/format";
import type { CategoryOption } from "./equipment-dialogs";

export interface CatalogRow {
  id: string; sku: string; name: string; tracking_type: string; unit: string; is_active: boolean; is_featured: boolean; is_rentable: boolean;
  category: { id: string; name: string } | null; daily_price: number | null; current_price: { currency: string } | null;
  quantity_total: number | null; quantity_on_hand: number | null; thumbnail_url: string | null;
}

export function CatalogTable(props: { rows: CatalogRow[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc"; categories: CategoryOption[]; canWrite: boolean }) {
  const { categories, canWrite, ...rest } = props;
  return (
    <DataTable<CatalogRow>
      {...rest}
      rowKey={(r) => r.id}
      rowHref={(r) => `/rental/catalog/${r.id}`}
      searchPlaceholder="Search name or SKU…"
      filters={
        <>
          <FilterSelect param="categoryId" label="Category" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          <FilterSelect param="trackingType" label="Tracking" options={[{ value: "BULK", label: "Bulk" }, { value: "SERIALIZED", label: "Serialized" }]} />
          <FilterSelect param="active" label="Status" options={[{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }]} />
          <FilterSelect param="featured" label="Featured" options={[{ value: "true", label: "Featured" }, { value: "false", label: "Not featured" }]} />
        </>
      }
      emptyTitle="No equipment found"
      emptyDescription={canWrite ? "Create the first item with “New equipment”, or clear the filters." : "Try a different search or clear the filters."}
      columns={[
        { key: "name", header: "Equipment", sortable: true, cell: (r) => (
          <span className="flex min-w-0 items-center gap-3">
            {r.thumbnail_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={r.thumbnail_url} alt="" className="h-10 w-10 shrink-0 rounded-[10px] border border-line object-cover" />
              : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-sunken text-neutral-400"><ImageOff className="h-4 w-4" /></span>}
            <span className="min-w-0">
              <span className="block truncate font-semibold text-strong">{r.name}</span>
              <span className="block font-mono text-[11px] text-muted">{r.sku}</span>
            </span>
          </span>
        ) },
        { key: "category", header: "Category", cell: (r) => r.category?.name ?? <span className="text-neutral-400">—</span> },
        { key: "tracking_type", header: "Tracking", sortable: true, cell: (r) => <Badge tone={r.tracking_type === "SERIALIZED" ? "voltage" : "neutral"}>{r.tracking_type === "SERIALIZED" ? "Serialized" : "Bulk"}</Badge> },
        { key: "price", header: "Daily price", align: "right", cell: (r) => r.daily_price != null ? <span className="num">{money(r.daily_price, r.current_price?.currency ?? "TND")}</span> : <span className="text-xs text-warning-500">No price</span> },
        { key: "stock", header: "Owned / on hand", align: "right", cell: (r) => <span className="num text-sm"><span className="font-semibold text-strong">{r.quantity_total ?? 0}</span><span className="text-muted"> / {r.quantity_on_hand ?? 0}</span> <span className="text-xs text-muted">{r.unit}</span></span> },
        { key: "status", header: "Status", align: "right", cell: (r) => (
          <span className="flex justify-end gap-1">
            {r.is_featured ? <Badge tone="gold">Featured</Badge> : null}
            {!r.is_rentable ? <Badge tone="neutral">Internal</Badge> : null}
            {r.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>}
          </span>
        ) },
      ]}
    />
  );
}
