import { Badge, PageHeader } from "@wiievent/ui";
import { events } from "@wiievent/validation";
import { requirePermission } from "@/server/auth/session";
import { listProposals } from "@/server/modules/events/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { ProposalsTable } from "./proposals-table";

export const metadata = { title: "Proposals" };
export const dynamic = "force-dynamic";

export default async function ProposalsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("events.proposals.read");
  const q = events.listProposalsQuery.parse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), status: str(sp, "status"), projectId: str(sp, "projectId"), customerId: str(sp, "customerId") });
  const result = await listProposals(db, q);
  return (
    <>
      <PageHeader eyebrow="Event production" title="Proposals"
        description="Versioned event proposals. Create a proposal from its project; sending issues and freezes the current version."
        meta={<Badge tone="neutral">{result.total} proposals</Badge>} />
      <ProposalsTable rows={result.data as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
