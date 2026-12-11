import Link from "next/link";
import { Badge, PageHeader, cn } from "@wiievent/ui";
import { rental } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { canSeeRentalFinancials, listIncidents, listReturns, withoutIncidentFinancials, withoutReturnFinancials } from "@/server/modules/rental/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { IncidentsTable, ReturnsTable, type IncidentBoardRow, type ReturnBoardRow } from "./boards";

export const metadata = { title: "Returns and incidents" };
export const dynamic = "force-dynamic";

export default async function RentalReturnsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("rental.orders.read");
  const tab = str(sp, "tab") === "incidents" ? "incidents" : "returns";
  // The late fee is a share of the order net: hidden from roles that do not see rental prices.
  const canMoney = canSeeRentalFinancials(actor);
  const [openIncidents, pendingReturns] = await Promise.all([
    db.from("rental_incidents").select("id", { count: "exact", head: true }).is("resolved_at", null).then((r) => r.count ?? 0),
    db.from("rental_returns").select("id", { count: "exact", head: true }).eq("status", "RECEIVED").then((r) => r.count ?? 0),
  ]);

  let content: React.ReactNode;
  if (tab === "returns") {
    const parsed = rental.listReturnsQuery.safeParse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), status: str(sp, "status"), late: str(sp, "late") });
    const q = parsed.success ? parsed.data : rental.listReturnsQuery.parse(parsePage(sp));
    const result = await listReturns(db, q);
    content = <ReturnsTable rows={(canMoney ? result.data : result.data.map(withoutReturnFinancials)) as unknown as ReturnBoardRow[]} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />;
  } else {
    const parsed = rental.listIncidentsQuery.safeParse({ ...parsePage(sp, { sort: "occurred_at", order: "desc" }), type: str(sp, "type"), severity: str(sp, "severity"), resolved: str(sp, "resolved") });
    const q = parsed.success ? parsed.data : rental.listIncidentsQuery.parse(parsePage(sp));
    const result = await listIncidents(db, q);
    content = <IncidentsTable rows={(canMoney ? result.data : result.data.map(withoutIncidentFinancials)) as unknown as IncidentBoardRow[]} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} canWrite={hasPermission(actor, "rental.incidents.write")} />;
  }

  const tabClass = (active: boolean) => cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold", active ? "bg-card text-strong shadow-[var(--shadow-xs)]" : "text-muted hover:text-strong");
  return (
    <>
      <PageHeader
        eyebrow="Rental"
        title="Returns and incidents"
        description="Returned equipment awaiting inspection, late returns and the charges they generated; damage, loss and other incidents to resolve."
        meta={<>{pendingReturns ? <Badge tone="warning">{pendingReturns} return(s) awaiting finalization</Badge> : null}{openIncidents ? <Badge tone="danger">{openIncidents} open incident(s)</Badge> : <Badge tone="success">No open incident</Badge>}</>}
      />
      <nav className="mb-4 inline-flex rounded-full bg-sunken p-1" aria-label="Tabs">
        <Link href="/rental/returns" className={tabClass(tab === "returns")}>Returns</Link>
        <Link href="/rental/returns?tab=incidents" className={tabClass(tab === "incidents")}>Incidents</Link>
      </nav>
      {content}
    </>
  );
}
