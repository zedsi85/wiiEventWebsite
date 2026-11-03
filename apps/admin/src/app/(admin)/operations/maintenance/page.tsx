import { Badge, PageHeader } from "@wiievent/ui";
import { inventory } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listMaintenance, listWarehouses } from "@/server/modules/inventory/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { ScheduleMaintenanceDialog } from "@/components/inventory/maintenance";
import type { MaintenanceRow } from "@/components/inventory/maintenance-table";
import { MaintenanceList } from "./maintenance-list";

export const metadata = { title: "Maintenance" };
export const dynamic = "force-dynamic";

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("inventory.maintenance.read");
  const base = parsePage(sp, { sort: "scheduled_period", order: "desc" });
  const filters = { status: str(sp, "status"), kind: str(sp, "kind"), warehouseId: str(sp, "warehouseId"), equipmentId: str(sp, "equipmentId"), from: str(sp, "from"), to: str(sp, "to") };
  const parsed = inventory.listMaintenanceQuery.safeParse({ ...base, ...filters });
  const q = parsed.success ? parsed.data : inventory.listMaintenanceQuery.parse(base);
  const [result, warehouses, open] = await Promise.all([
    listMaintenance(db, q),
    listWarehouses(db, { active: "true" }),
    db.from("equipment_maintenance_records").select("id", { count: "exact", head: true }).in("status", ["SCHEDULED", "IN_PROGRESS"]),
  ]);
  const canWrite = hasPermission(actor, "inventory.maintenance.write");
  const whOptions = warehouses.map((w) => ({ id: w.id, code: w.code, name: w.name, is_default: w.is_default }));
  let equipmentName: string | null = null;
  if (q.equipmentId) {
    const { data } = await db.from("equipment").select("name,sku").eq("id", q.equipmentId).maybeSingle();
    equipmentName = data ? `${data.name} (${data.sku})` : null;
  }
  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Maintenance"
        description="Scheduled work blocks the units for its period. Start moves them out of stock; complete brings them back and releases the block."
        actions={canWrite && whOptions.length ? <ScheduleMaintenanceDialog warehouses={whOptions} /> : null}
        meta={<><Badge tone="neutral">{result.total} records</Badge><Badge tone="voltage">{open.count ?? 0} open</Badge>{equipmentName ? <Badge tone="voltage">{equipmentName}</Badge> : null}</>}
      />
      <MaintenanceList rows={result.data as unknown as MaintenanceRow[]} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order}
        warehouses={whOptions} canWrite={canWrite} from={q.from} to={q.to} equipmentFiltered={!!q.equipmentId} />
    </>
  );
}
