import { Badge, PageHeader } from "@wiievent/ui";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listWarehouses } from "@/server/modules/inventory/service";
import { WarehouseDialog, WarehousesList, type WarehouseRow } from "./warehouses-list";

export const metadata = { title: "Warehouses" };
export const dynamic = "force-dynamic";

export default async function WarehousesPage() {
  const { db, actor } = await requirePermission("inventory.warehouses.read");
  const warehouses = await listWarehouses(db);
  const canWrite = hasPermission(actor, "inventory.warehouses.write");
  let stockByWarehouse: Record<string, { lines: number; owned: number; onHand: number }> = {};
  if (hasPermission(actor, "inventory.stock.read")) {
    const { data } = await db.from("inventory_balances").select("warehouse_id,quantity_total,quantity_on_hand").limit(10000);
    stockByWarehouse = (data ?? []).reduce<typeof stockByWarehouse>((acc, b) => {
      const s = (acc[b.warehouse_id] ??= { lines: 0, owned: 0, onHand: 0 });
      if (b.quantity_total > 0) s.lines++;
      s.owned += b.quantity_total; s.onHand += b.quantity_on_hand;
      return acc;
    }, {});
  }
  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Warehouses"
        description="Stock locations. The default warehouse is used when an order or project does not name one."
        actions={canWrite ? <WarehouseDialog /> : null}
        meta={<Badge tone="neutral">{warehouses.length} warehouses</Badge>}
      />
      <WarehousesList warehouses={warehouses as unknown as WarehouseRow[]} stock={stockByWarehouse} canWrite={canWrite} />
    </>
  );
}
