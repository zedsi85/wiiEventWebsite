import { Badge, PageHeader } from "@wiievent/ui";
import { crm } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listCustomers } from "@/server/modules/crm/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { CustomersTable } from "./customers-table";
import { CreateCustomerButton } from "./customer-dialogs";

export const metadata = { title: "Customers" };
export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("crm.customers.read");
  const q = crm.listCustomersQuery.parse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), type: str(sp, "type"), active: str(sp, "active"), tag: str(sp, "tag") });
  const result = await listCustomers(db, q);
  const canWrite = hasPermission(actor, "crm.customers.write");
  return (
    <>
      <PageHeader eyebrow="Customers" title="Customers" description="Shared by rental and event production. Companies, agencies, venues, public bodies and individuals." actions={canWrite ? <CreateCustomerButton /> : null} meta={<Badge tone="neutral">{result.total} customers</Badge>} />
      <CustomersTable rows={result.data} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
