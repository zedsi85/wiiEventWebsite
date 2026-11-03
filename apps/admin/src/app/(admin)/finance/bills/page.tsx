import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, PageHeader } from "@wiievent/ui";
import { finance } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listBills } from "@/server/modules/finance/service";
import { projectOptions, supplierOptions } from "@/server/modules/finance/lookups";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { BillsTable } from "./bills-table";

export const metadata = { title: "Supplier bills" };
export const dynamic = "force-dynamic";

export default async function BillsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("procurement.bills.read");
  const parsed = finance.listBillsQuery.safeParse({
    ...parsePage(sp, { sort: "bill_date", order: "desc" }), status: str(sp, "status"), supplierId: str(sp, "supplierId"), eventProjectId: str(sp, "eventProjectId"),
    rentalOrderId: str(sp, "rentalOrderId"), purchaseOrderId: str(sp, "purchaseOrderId"), dueFrom: str(sp, "dueFrom"), dueTo: str(sp, "dueTo"),
  });
  const q = parsed.success ? parsed.data : finance.listBillsQuery.parse(parsePage(sp));
  const [result, suppliers, projects] = await Promise.all([listBills(db, q), supplierOptions(db), projectOptions(db)]);
  const canWrite = hasPermission(actor, "procurement.bills.write");
  return (
    <>
      <PageHeader eyebrow="Finance" title="Supplier bills" description="Bills received from suppliers. Approval books the cost on the linked project or order; payments are recorded as outbound payments allocated to the bill."
        meta={<Badge tone="neutral">{result.total} bills</Badge>}
        actions={canWrite ? <Link href="/finance/bills/new" className="inline-flex h-11 items-center gap-2 rounded-full bg-voltage-500 px-5 text-sm font-semibold text-white hover:bg-voltage-600"><Plus className="h-4 w-4" />Record bill</Link> : null} />
      <BillsTable rows={result.data as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} suppliers={suppliers} projects={projects.map((p) => ({ id: p.id, label: p.label }))} />
    </>
  );
}
