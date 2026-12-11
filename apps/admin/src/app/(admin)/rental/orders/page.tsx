import { Badge, PageHeader } from "@wiievent/ui";
import { rental } from "@wiievent/validation";
import { requirePermission } from "@/server/auth/session";
import { canSeeRentalFinancials, listOrders, listWarehouses, withoutOrderFinancials } from "@/server/modules/rental/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { OrdersTable, type OrderRow } from "./orders-table";

export const metadata = { title: "Rental orders" };
export const dynamic = "force-dynamic";

export default async function RentalOrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("rental.orders.read");
  const canMoney = canSeeRentalFinancials(actor);
  const parsed = rental.listOrdersQuery.safeParse({
    ...parsePage(sp, { sort: "starts_at", order: "desc" }), status: str(sp, "status"), customerId: str(sp, "customerId"), warehouseId: str(sp, "warehouseId"),
    from: str(sp, "from"), to: str(sp, "to"), overdue: str(sp, "overdue"),
  });
  const q = parsed.success ? parsed.data : rental.listOrdersQuery.parse(parsePage(sp));
  const [result, warehouses, customer, overdue] = await Promise.all([
    listOrders(db, q),
    listWarehouses(db),
    q.customerId ? db.from("customers").select("id,display_name").eq("id", q.customerId).maybeSingle().then((r) => r.data) : Promise.resolve(null),
    db.from("rental_orders").select("id", { count: "exact", head: true }).in("status", ["DISPATCHED", "ACTIVE"]).lt("ends_at", new Date().toISOString()).then((r) => r.count ?? 0),
  ]);
  return (
    <>
      <PageHeader
        eyebrow="Rental"
        title="Rental orders"
        description="Confirmed bookings from reservation to return. Orders are created from accepted quotations."
        meta={<><Badge tone="neutral">{result.total} orders</Badge>{overdue ? <Badge tone="danger">{overdue} overdue return{overdue > 1 ? "s" : ""}</Badge> : null}</>}
      />
      <OrdersTable
        rows={(canMoney ? result.data : result.data.map(withoutOrderFinancials)) as unknown as OrderRow[]} showMoney={canMoney} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order}
        warehouses={warehouses.map((w) => ({ value: w.id, label: w.name }))} customer={customer ? { id: customer.id, name: customer.display_name } : null}
      />
    </>
  );
}
