import { Badge, PageHeader } from "@wiievent/ui";
import { rental } from "@wiievent/validation";
import { requirePermission } from "@/server/auth/session";
import { listQuotations } from "@/server/modules/rental/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { QuotationsTable, type QuotationRow } from "./quotations-table";

export const metadata = { title: "Quotations" };
export const dynamic = "force-dynamic";

export default async function QuotationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("rental.quotations.read");
  const parsed = rental.listQuotationsQuery.safeParse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), status: str(sp, "status"), customerId: str(sp, "customerId"), from: str(sp, "from"), to: str(sp, "to") });
  const q = parsed.success ? parsed.data : rental.listQuotationsQuery.parse(parsePage(sp));
  const result = await listQuotations(db, q);
  return (
    <>
      <PageHeader eyebrow="Rental" title="Quotations" description="Rental quotations are created from requests, edited while draft, then sent, accepted and turned into orders. Each revision is a new version." meta={<Badge tone="neutral">{result.total} quotations</Badge>} />
      <QuotationsTable rows={result.data as unknown as QuotationRow[]} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
