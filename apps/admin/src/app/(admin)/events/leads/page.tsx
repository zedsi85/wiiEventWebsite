import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, Button, PageHeader } from "@wiievent/ui";
import { events } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listEventLeads, peopleMap } from "@/server/modules/events/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { LeadsTable } from "./leads-table";

export const metadata = { title: "Event leads" };
export const dynamic = "force-dynamic";

export default async function EventLeadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("crm.leads.read");
  const q = events.listBriefsQuery.parse(parsePage(sp, { sort: "created_at", order: "desc" }));
  const [result, people] = await Promise.all([listEventLeads(db, { ...q, leadStatus: str(sp, "status") }), peopleMap(db)]);
  const rows = result.data.map((l) => ({ ...l, owner_name: l.owner_id ? people[l.owner_id]?.full_name ?? null : null }));
  return (
    <>
      <PageHeader
        eyebrow="Event production" title="Event leads"
        description="Every event-production lead — website briefs, phone and e-mail inquiries, referrals. Open a lead in the CRM pipeline or record a new brief."
        meta={<Badge tone="neutral">{result.total} leads</Badge>}
        actions={hasPermission(actor, "events.briefs.write") ? <Link href="/events/briefs/new"><Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New brief</Button></Link> : null}
      />
      <LeadsTable rows={rows as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
