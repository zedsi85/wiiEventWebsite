import { Badge, PageHeader } from "@wiievent/ui";
import { catalog } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listCategories, listEquipment } from "@/server/modules/catalog/service";
import { listWarehouses } from "@/server/modules/inventory/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { CatalogTable } from "./catalog-table";
import { CreateEquipmentButton } from "./equipment-dialogs";

export const metadata = { title: "Equipment Catalog" };
export const dynamic = "force-dynamic";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("catalog.equipment.read");
  const parsed = catalog.listEquipmentQuery.safeParse({
    ...parsePage(sp, { sort: "name", order: "asc" }), categoryId: str(sp, "categoryId"), trackingType: str(sp, "trackingType"), active: str(sp, "active"), featured: str(sp, "featured"),
  });
  const q = parsed.success ? parsed.data : catalog.listEquipmentQuery.parse({ ...parsePage(sp, { sort: "name", order: "asc" }) });
  const [result, categories] = await Promise.all([listEquipment(db, q), listCategories(db)]);
  const canWrite = hasPermission(actor, "catalog.equipment.write");
  const canPrice = hasPermission(actor, "catalog.pricing.write");
  // Initial stock on creation goes to the default warehouse, for users allowed to receive stock.
  const warehouses = canWrite && hasPermission(actor, "inventory.stock.write") ? await listWarehouses(db, { active: "true" }).catch(() => []) : [];
  const stockWarehouse = warehouses[0] ? { id: warehouses[0].id, name: warehouses[0].name } : null;
  const cats = categories.map((c) => ({ id: c.id, name: c.name, parent_id: c.parent_id, is_active: c.is_active }));
  return (
    <>
      <PageHeader
        eyebrow="Rental"
        title="Equipment catalog"
        description="Everything WiiEvent rents or uses on productions: pricing grid, stock and availability per item."
        actions={canWrite ? <CreateEquipmentButton categories={cats} canPrice={canPrice} stockWarehouse={stockWarehouse} /> : null}
        meta={<Badge tone="neutral">{result.total} items</Badge>}
      />
      <CatalogTable rows={result.data} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} categories={cats} canWrite={canWrite} />
    </>
  );
}
