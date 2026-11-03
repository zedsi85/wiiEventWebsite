import { Badge, PageHeader } from "@wiievent/ui";
import { procurement } from "@wiievent/validation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import { listSuppliers, supplierCategories } from "@/server/modules/operations/service-procurement";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { SupplierDialog, SuppliersTable, type SupplierRow } from "./supplier-dialogs";

export const metadata = { title: "Suppliers" };
export const dynamic = "force-dynamic";

export default async function SuppliersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("procurement.suppliers.read");
  const q = procurement.listSuppliersQuery.parse({ ...parsePage(sp, { sort: "name", order: "asc" }), category: str(sp, "category"), preferred: str(sp, "preferred"), active: str(sp, "active") });
  const [result, categories] = await Promise.all([listSuppliers(db, q), supplierCategories(db)]);
  return (
    <>
      <PageHeader eyebrow="Operations" title="Suppliers" description="Subcontractors with their contacts, services and negotiated rate cards." actions={hasPermission(actor, "procurement.suppliers.write") ? <SupplierDialog /> : null} meta={<Badge tone="neutral">{result.total} suppliers</Badge>} />
      <SuppliersTable rows={result.data as unknown as SupplierRow[]} categories={categories} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
