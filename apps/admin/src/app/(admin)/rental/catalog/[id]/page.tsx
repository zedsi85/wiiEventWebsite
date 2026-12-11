import Link from "next/link";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat } from "@wiievent/ui";
import { requirePermission, hasPermission, hasAnyPermission } from "@/server/auth/session";
import { defaultWarehouseId, equipmentAvailability, getEquipment, listCategories, listImages, listPriceRules } from "@/server/modules/catalog/service";
import { bulkUnitsAwaitingRepair, listAssets, listBalances, listMaintenance, listMovements, listWarehouses } from "@/server/modules/inventory/service";
import { addDays, tunisToday } from "@/components/catalog/utils";
import { MovementsList, type MovementRow } from "@/components/inventory/movements-list";
import { MaintenanceTable, type MaintenanceRow } from "@/components/inventory/maintenance-table";
import { ScheduleMaintenanceDialog } from "@/components/inventory/maintenance";
import type { EquipmentOption } from "@/components/inventory/feedback";
import { date, money } from "@/lib/format";
import { str, type SearchParams } from "@/lib/search-params";
import { EditEquipmentButton } from "../equipment-dialogs";
import { EquipmentTabs } from "./equipment-tabs";
import { AttributesPanel, SpecificationsPanel } from "./overview-tab";
import { PriceCalculator, PriceHistoryPanel, PriceRulesPanel, type RuleRow } from "./pricing-tab";
import { ImagesPanel } from "./images-tab";
import { AssetsPanel, BalancesPanel, type AssetRow } from "./stock-tab";
import { AvailabilityPanel, type ReservationRow } from "./availability-tab";

export const dynamic = "force-dynamic";

const isoDate = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export default async function EquipmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { db, actor } = await requirePermission("catalog.equipment.read");
  const canWrite = hasPermission(actor, "catalog.equipment.write");
  const canPrice = hasPermission(actor, "catalog.pricing.write");
  const canStock = hasPermission(actor, "inventory.stock.read");
  const canStockWrite = hasPermission(actor, "inventory.stock.write");
  const canMaint = hasPermission(actor, "inventory.maintenance.read");
  const canMaintWrite = hasPermission(actor, "inventory.maintenance.write");
  const canAvail = hasAnyPermission(actor, ["inventory.reservations.read", "inventory.stock.read"]);

  const e = await getEquipment(db, id);
  const from = isoDate(str(sp, "from")) ?? tunisToday();
  let to = isoDate(str(sp, "to")) ?? addDays(from, 27);
  if (to < from) to = from;
  if (to > addDays(from, 366)) to = addDays(from, 366);

  const [categories, images, rules, warehouses, balances, assets, movements, maintenance] = await Promise.all([
    listCategories(db),
    listImages(db, id),
    listPriceRules(db, { equipmentId: id }),
    listWarehouses(db, { active: "true" }),
    canStock ? listBalances(db, { equipmentId: id, page: 1, pageSize: 200, order: "desc" }) : null,
    canStock && e.tracking_type === "SERIALIZED" ? listAssets(db, { equipmentId: id, page: 1, pageSize: 200, order: "asc", sort: "asset_tag" }) : null,
    canStock ? listMovements(db, { equipmentId: id, page: 1, pageSize: 50, order: "desc", format: "json" }) : null,
    canMaint ? listMaintenance(db, { equipmentId: id, page: 1, pageSize: 50, order: "desc" }) : null,
  ]);
  // Bulk units damaged on return wait off the shelf until a Repair maintenance brings them back.
  const awaitingRepair = balances && e.tracking_type === "BULK" ? await bulkUnitsAwaitingRepair(db, id, balances.data.map((b) => b.warehouse_id)) : {};
  const warehouseId = str(sp, "warehouseId") ?? (await defaultWarehouseId(db, id)) ?? undefined;
  const availability = canAvail && warehouseId ? await equipmentAvailability(db, id, { from, to, warehouseId }) : null;

  const whOptions = warehouses.map((w) => ({ id: w.id, code: w.code, name: w.name, is_default: w.is_default }));
  const locations = warehouses.flatMap((w) => w.warehouse_locations.map((l) => ({ id: l.id, warehouse_id: w.id, code: l.code, name: l.name })));
  const option: EquipmentOption = { id: e.id, sku: e.sku, name: e.name, tracking_type: e.tracking_type, unit: e.unit };
  const totals = (balances?.data ?? []).reduce((s, b) => ({ total: s.total + b.quantity_total, onHand: s.onHand + b.quantity_on_hand }), { total: 0, onHand: 0 });
  const cur = e.current_price;
  const category = e.category as { id: string; name: string; default_internal_cost_percent: number | null } | null;

  const tabs = [
    {
      value: "overview", label: "Overview", content: (
        <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
          <div className="space-y-4">
            <Panel>
              <PanelHeader title="Details" />
              <PanelBody>
                <DescriptionList columns={3} items={[
                  { label: "Category", value: category?.name }, { label: "Tracking", value: e.tracking_type === "SERIALIZED" ? "Serialized (per asset)" : "Bulk (quantity)" }, { label: "Unit", value: e.unit },
                  { label: "Brand", value: e.brand }, { label: "Model", value: e.model }, { label: "Slug", value: <span className="font-mono text-xs">{e.slug}</span> },
                  { label: "Replacement value", value: money(e.replacement_value) }, { label: "Internal daily cost", value: e.internal_daily_cost != null ? money(e.internal_daily_cost) : category?.default_internal_cost_percent != null ? `${category.default_internal_cost_percent} % of daily price (category)` : "Company policy" },
                  { label: "Minimum rental", value: `${e.min_rental_days} day${e.min_rental_days > 1 ? "s" : ""}` },
                  { label: "Weight", value: e.weight_kg != null ? `${e.weight_kg} kg` : null }, { label: "Power", value: e.power_watts != null ? `${e.power_watts} W` : null }, { label: "Setup", value: e.setup_minutes ? `${e.setup_minutes} min` : null },
                  { label: "Operator", value: e.requires_operator ? "Required" : "Not required" }, { label: "Tags", value: e.tags.length ? e.tags.join(", ") : null }, { label: "Created", value: date(e.created_at) },
                ]} />
                {e.short_description ? <p className="mt-4 text-sm font-semibold text-strong">{e.short_description}</p> : null}
                {e.description ? <p className="mt-2 whitespace-pre-wrap text-sm">{e.description}</p> : null}
              </PanelBody>
            </Panel>
            <AttributesPanel equipmentId={e.id} attributes={e.equipment_attributes} canWrite={canWrite} />
          </div>
          <SpecificationsPanel equipmentId={e.id} specifications={(e.specifications ?? {}) as Record<string, unknown>} canWrite={canWrite} />
        </div>
      ),
    },
    {
      value: "pricing", label: "Pricing", content: (
        <>
          <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
            <PriceHistoryPanel equipmentId={e.id} rows={e.equipment_pricing} currentId={cur?.id ?? null} canPrice={canPrice} />
            <PriceCalculator equipmentId={e.id} />
          </div>
          <PriceRulesPanel rules={rules as unknown as RuleRow[]} equipmentId={e.id} categoryId={e.category_id} categoryName={category?.name ?? "this category"} canPrice={canPrice} />
        </>
      ),
    },
    { value: "images", label: `Images (${images.length})`, content: <ImagesPanel equipmentId={e.id} images={images} canWrite={canWrite} /> },
    ...(canStock ? [{
      value: "stock", label: "Stock", content: (
        <>
          <BalancesPanel equipment={option} balances={balances?.data ?? []} warehouses={whOptions} canWrite={canStockWrite} awaitingRepair={awaitingRepair} />
          {e.tracking_type === "SERIALIZED" ? <AssetsPanel equipment={option} assets={(assets?.data ?? []) as unknown as AssetRow[]} warehouses={whOptions} locations={locations} canWrite={canStockWrite} /> : null}
        </>
      ),
    }] : []),
    ...(availability ? [{
      value: "availability", label: "Availability", content: (
        <AvailabilityPanel from={from} to={to} warehouseId={availability.warehouseId} warehouses={whOptions} days={availability.days} reservations={availability.reservations as unknown as ReservationRow[]} reservationsVisible={availability.reservationsVisible} />
      ),
    }] : []),
    ...(movements ? [{
      value: "movements", label: "Movements", content: (
        <Panel>
          <PanelHeader title="Stock ledger" description={`Latest ${Math.min(50, movements.total)} of ${movements.total} movements. Movements are immutable.`} actions={<Link href={`/operations/movements?equipmentId=${e.id}`} className="text-xs font-semibold text-voltage-600 hover:underline">Full ledger & export</Link>} />
          <PanelBody flush><MovementsList rows={movements.data as unknown as MovementRow[]} /></PanelBody>
        </Panel>
      ),
    }] : []),
    ...(maintenance ? [{
      value: "maintenance", label: "Maintenance", content: (
        <Panel>
          <PanelHeader title="Maintenance" description="Scheduled maintenance blocks the units for its period." actions={canMaintWrite && whOptions.length ? <ScheduleMaintenanceDialog warehouses={whOptions} equipment={option} size="sm" /> : null} />
          <PanelBody flush><MaintenanceTable rows={maintenance.data as unknown as MaintenanceRow[]} canWrite={canMaintWrite} showEquipment={false} /></PanelBody>
        </Panel>
      ),
    }] : []),
  ];

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Equipment catalog", href: "/rental/catalog" }, { label: e.name }]}
        eyebrow={e.sku}
        title={e.name}
        description={e.short_description ?? undefined}
        meta={<>
          {category ? <Badge tone="neutral">{category.name}</Badge> : null}
          <Badge tone={e.tracking_type === "SERIALIZED" ? "voltage" : "neutral"}>{e.tracking_type === "SERIALIZED" ? "Serialized" : "Bulk"}</Badge>
          {e.is_featured ? <Badge tone="gold">Featured</Badge> : null}
          {!e.is_rentable ? <Badge tone="neutral">Internal use</Badge> : null}
          {!e.is_active ? <Badge tone="danger">Inactive</Badge> : null}
        </>}
        actions={canWrite ? <EditEquipmentButton equipment={e as never} categories={categories.map((c) => ({ id: c.id, name: c.name, parent_id: c.parent_id, is_active: c.is_active }))} /> : null}
      />
      <section className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Daily price" value={cur ? money(cur.daily_price, cur.currency) : "—"} hint={cur ? `Deposit ${money(cur.deposit_amount, cur.currency)} / unit` : "No active price"} />
        <Stat label="Owned" value={canStock ? `${totals.total} ${e.unit}` : "—"} hint={canStock ? `${balances?.data.length ?? 0} warehouse${(balances?.data.length ?? 0) === 1 ? "" : "s"}` : "Requires stock access"} />
        <Stat label="On hand" value={canStock ? totals.onHand : "—"} hint={canStock ? `${totals.total - totals.onHand} out or in maintenance` : undefined} />
        <Stat label="Replacement value" value={money(e.replacement_value)} hint="per unit" />
      </section>
      <EquipmentTabs tabs={tabs} initial={str(sp, "tab") ?? "overview"} />
    </>
  );
}
