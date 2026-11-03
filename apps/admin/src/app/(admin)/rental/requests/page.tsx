import { Badge, PageHeader } from "@wiievent/ui";
import { rental } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { assignableUsers, listRequests } from "@/server/modules/rental/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { RequestsTable, type RequestRow } from "./requests-table";
import { CreateRequestButton } from "./create-request";

export const metadata = { title: "Rental requests" };
export const dynamic = "force-dynamic";

export default async function RentalRequestsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("rental.requests.read");
  const parsed = rental.listRequestsQuery.safeParse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), kind: str(sp, "kind"), status: str(sp, "status"), from: str(sp, "from"), to: str(sp, "to"), assignedTo: str(sp, "assignedTo") });
  const q = parsed.success ? parsed.data : rental.listRequestsQuery.parse(parsePage(sp));
  const [result, users] = await Promise.all([listRequests(db, q), assignableUsers(db)]);
  const names = Object.fromEntries(users.map((u) => [u.id, u.full_name || u.email]));
  const open = result.data.filter((r) => r.status === "NEW").length;
  return (
    <>
      <PageHeader
        eyebrow="Rental"
        title="Rental requests"
        description="Website bookings, quotation requests and requests taken by phone. Identify the customer, check availability, then quote."
        actions={hasPermission(actor, "rental.requests.write") ? <CreateRequestButton /> : null}
        meta={<><Badge tone="neutral">{result.total} requests</Badge>{open ? <Badge tone="voltage">{open} new on this page</Badge> : null}</>}
      />
      <RequestsTable rows={result.data as unknown as RequestRow[]} names={names} users={users.map((u) => ({ value: u.id, label: u.full_name || u.email }))} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
