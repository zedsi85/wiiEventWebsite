import { Badge, PageHeader } from "@wiievent/ui";
import { procurement } from "@wiievent/validation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import { listPurchaseOrders, supplierOptions } from "@/server/modules/operations/service-procurement";
import { referenceTargets } from "@/server/modules/operations/service-workforce";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { NewPurchaseOrderDialog } from "@/components/operations/dialogs";
import { PurchaseOrdersTable, type PurchaseOrderRow } from "./orders-table";

export const metadata = { title: "Procurement" };
export const dynamic = "force-dynamic";

export default async function ProcurementPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("procurement.orders.read");
  const q = procurement.listPurchaseOrdersQuery.safeParse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), status: str(sp, "status"), supplierId: str(sp, "supplierId"), projectId: str(sp, "projectId"), orderId: str(sp, "orderId") });
  const query = q.success ? q.data : procurement.listPurchaseOrdersQuery.parse(parsePage(sp));
  const [result, suppliers, targets] = await Promise.all([listPurchaseOrders(db, query), supplierOptions(db).catch(() => []), referenceTargets(db)]);
  const canWrite = hasPermission(actor, "procurement.orders.write");
  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Procurement"
        description="Purchase orders to suppliers: draft lines, approval and sending, confirmation and goods receipt. Supplier bills are recorded in Finance."
        actions={canWrite ? <NewPurchaseOrderDialog suppliers={suppliers} targets={targets} /> : null}
        meta={<Badge tone="neutral">{result.total} purchase orders</Badge>}
      />
      <PurchaseOrdersTable rows={result.data as unknown as PurchaseOrderRow[]} suppliers={suppliers} projects={targets.projects} total={result.total} page={result.page} pageSize={result.pageSize} sort={query.sort} order={query.order} />
    </>
  );
}
