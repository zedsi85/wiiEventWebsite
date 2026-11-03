import { Badge, PageHeader } from "@wiievent/ui";
import { events } from "@wiievent/validation";
import { requirePermission } from "@/server/auth/session";
import { listBudgets } from "@/server/modules/events/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { BudgetsTable } from "./budgets-table";

export const metadata = { title: "Budgets" };
export const dynamic = "force-dynamic";

export default async function BudgetsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("events.budgets.read");
  const q = events.listBudgetsQuery.parse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), status: str(sp, "status") });
  const result = await listBudgets(db, q);
  return (
    <>
      <PageHeader eyebrow="Event production" title="Budgets"
        description="Project budgets created at proposal approval: revenue, estimated and actual cost, margin. Open one to edit a draft revision."
        meta={<Badge tone="neutral">{result.total} budgets</Badge>} />
      <BudgetsTable rows={result.data as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
