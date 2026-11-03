import { Download } from "lucide-react";
import { Badge, PageHeader } from "@wiievent/ui";
import { inventory } from "@wiievent/validation";
import { requirePermission } from "@/server/auth/session";
import { listMovements, listWarehouses } from "@/server/modules/inventory/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { MovementsTable } from "./movements-table";
import type { MovementRow } from "@/components/inventory/movements-list";

export const metadata = { title: "Stock Movements" };
export const dynamic = "force-dynamic";

export default async function MovementsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("inventory.stock.read");
  const base = parsePage(sp, { sort: "occurred_at", order: "desc" });
  const filters = { movementType: str(sp, "movementType"), warehouseId: str(sp, "warehouseId"), equipmentId: str(sp, "equipmentId"), from: str(sp, "from"), to: str(sp, "to") };
  const parsed = inventory.listMovementsQuery.safeParse({ ...base, ...filters });
  const q = parsed.success ? parsed.data : inventory.listMovementsQuery.parse(base);
  const [result, warehouses] = await Promise.all([listMovements(db, q), listWarehouses(db)]);
  let equipmentName: string | null = null;
  if (q.equipmentId) {
    const { data } = await db.from("equipment").select("name,sku").eq("id", q.equipmentId).maybeSingle();
    equipmentName = data ? `${data.name} (${data.sku})` : null;
  }
  const exportParams = new URLSearchParams({ format: "csv" });
  for (const [k, v] of Object.entries({ movementType: q.movementType, warehouseId: q.warehouseId, equipmentId: q.equipmentId, from: q.from, to: q.to, q: q.q })) if (v) exportParams.set(k, v);
  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Stock movements"
        description="Immutable ledger of every physical change: receipts, checkouts, returns, transfers, maintenance, adjustments and write-offs."
        actions={<a href={`/api/v1/inventory/movements?${exportParams.toString()}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-card px-5 text-sm font-semibold text-strong hover:bg-neutral-100"><Download className="h-4 w-4" />Export CSV</a>}
        meta={<><Badge tone="neutral">{result.total} movements</Badge>{equipmentName ? <Badge tone="voltage">{equipmentName}</Badge> : null}</>}
      />
      <MovementsTable rows={result.data as unknown as MovementRow[]} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order}
        warehouses={warehouses.map((w) => ({ id: w.id, code: w.code }))} from={q.from} to={q.to} equipmentFiltered={!!q.equipmentId} />
    </>
  );
}
