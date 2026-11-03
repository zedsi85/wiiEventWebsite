import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, Button, PageHeader } from "@wiievent/ui";
import { events } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listBriefs, peopleMap } from "@/server/modules/events/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { BriefsTable } from "./briefs-table";

export const metadata = { title: "Event briefs" };
export const dynamic = "force-dynamic";

export default async function BriefsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("events.briefs.read");
  const q = events.listBriefsQuery.parse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), status: str(sp, "status"), eventType: str(sp, "eventType") });
  const [result, people] = await Promise.all([listBriefs(db, q), peopleMap(db)]);
  const rows = result.data.map((b) => ({ ...b, assigned_name: b.assigned_to ? people[b.assigned_to]?.full_name ?? null : null }));
  return (
    <>
      <PageHeader
        eyebrow="Event production" title="Event briefs"
        description="Inquiries from the website brief form and briefs recorded by the team. Review, assign, convert into a project or decline."
        meta={<Badge tone="neutral">{result.total} briefs</Badge>}
        actions={hasPermission(actor, "events.briefs.write") ? <Link href="/events/briefs/new"><Button variant="accent" leftIcon={<Plus className="h-4 w-4" />}>New brief</Button></Link> : null}
      />
      <BriefsTable rows={rows as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />
    </>
  );
}
