import { Badge, PageHeader } from "@wiievent/ui";
import { requirePermission } from "@/server/auth/session";
import { listAudit } from "@/server/modules/identity/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { dateTime } from "@/lib/format";
import { AuditTable } from "./audit-table";

export const metadata = { title: "Audit logs" };
export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("system.audit.read");
  const page = parsePage(sp, { sort: "occurred_at", order: "desc" });
  const result = await listAudit(db, { ...page, table: str(sp, "table"), rowId: str(sp, "rowId"), actorId: str(sp, "actorId") });
  const rows = result.data.map((r) => ({
    id: String(r.id), when: dateTime(r.occurred_at), actor: r.actor_name ?? r.actor_role ?? "system",
    table: r.table_name, rowId: r.row_id, operation: r.operation, changed: r.changed_columns ?? [], oldData: r.old_data, newData: r.new_data, requestId: r.request_id,
  }));
  return (
    <>
      <PageHeader eyebrow="System" title="Audit logs" description="Every insert, update and delete on sensitive tables, captured by database triggers. Immutable." meta={<Badge tone="neutral">{result.total} entries</Badge>} />
      <AuditTable rows={rows} total={result.total} page={result.page} pageSize={result.pageSize} sort={page.sort} order={page.order} />
    </>
  );
}
