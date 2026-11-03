import { Badge, PageHeader, Panel, PanelBody, PanelHeader } from "@wiievent/ui";
import { inventory } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listBalances, listTransfers, listWarehouses } from "@/server/modules/inventory/service";
import { listCategories } from "@/server/modules/catalog/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { MovementDialog } from "@/components/inventory/stock-dialogs";
import { CreateTransferDialog, TransfersTable, type TransferRow } from "@/components/inventory/transfers";
import { FilterSelect } from "@/components/data/data-table";
import { BalancesTable, type BalanceTableRow } from "./balances-table";

export const metadata = { title: "Inventory" };
export const dynamic = "force-dynamic";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("inventory.stock.read");
  const base = parsePage(sp, { sort: "updated_at", order: "desc" });
  const parsed = inventory.listBalancesQuery.safeParse({ ...base, warehouseId: str(sp, "warehouseId"), categoryId: str(sp, "categoryId"), stock: str(sp, "stock") });
  const q = parsed.success ? parsed.data : inventory.listBalancesQuery.parse(base);
  const tStatus = inventory.transferStatus.safeParse(str(sp, "transferStatus"));
  const [balances, warehouses, categories, transfers] = await Promise.all([
    listBalances(db, q),
    listWarehouses(db),
    hasPermission(actor, "catalog.equipment.read") ? listCategories(db) : Promise.resolve([]),
    listTransfers(db, { page: 1, pageSize: 25, order: "desc", sort: "created_at", status: tStatus.success ? tStatus.data : undefined }),
  ]);
  const canWrite = hasPermission(actor, "inventory.stock.write");
  const whOptions = warehouses.filter((w) => w.is_active).map((w) => ({ id: w.id, code: w.code, name: w.name, is_default: w.is_default }));
  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Inventory"
        description="Stock per equipment and warehouse, maintained from the movement ledger. Serialized items are received by registering assets on their catalog page."
        actions={canWrite && whOptions.length ? <div className="flex flex-wrap gap-2"><MovementDialog kind="RECEIPT" warehouses={whOptions} variant="accent" /><MovementDialog kind="ADJUSTMENT" warehouses={whOptions} /><MovementDialog kind="WRITE_OFF" warehouses={whOptions} /></div> : null}
        meta={<Badge tone="neutral">{balances.total} stock lines</Badge>}
      />
      <BalancesTable
        rows={balances.data as unknown as BalanceTableRow[]} total={balances.total} page={balances.page} pageSize={balances.pageSize} sort={q.sort} order={q.order}
        warehouses={whOptions} categories={categories.map((c) => ({ id: c.id, name: c.name }))} lowThreshold={inventory.LOW_STOCK_THRESHOLD}
      />
      <Panel className="mt-6">
        <PanelHeader title="Transfers" description="Draft → ship (units leave the source) → receive (units arrive). Showing the 25 most recent." actions={
          <div className="flex flex-wrap gap-2">
            <FilterSelect param="transferStatus" label="Status" options={inventory.TRANSFER_STATUSES.map((s) => ({ value: s, label: s.replace("_", " ").toLowerCase() }))} />
            {canWrite ? <CreateTransferDialog warehouses={whOptions} /> : null}
          </div>
        } />
        <PanelBody flush><TransfersTable rows={transfers.data as unknown as TransferRow[]} canWrite={canWrite} /></PanelBody>
      </Panel>
    </>
  );
}
