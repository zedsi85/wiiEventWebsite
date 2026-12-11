import { Badge, PageHeader } from "@wiievent/ui";
import { requirePermission } from "@/server/auth/session";
import { listDocuments } from "@/server/modules/documents/service";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { dateTime } from "@/lib/format";
import { DocumentsTable } from "./documents-table";

export const metadata = { title: "Documents" };
export const dynamic = "force-dynamic";

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("system.documents.read");
  const page = parsePage(sp, { sort: "updated_at", order: "desc" });
  const result = await listDocuments(db, { ...page, kind: str(sp, "kind") });
  const rows = result.data.map((d) => ({
    id: d.id, kind: d.kind, title: d.title, number: d.number, customer: d.customer?.display_name ?? null, version: d.current_version,
    sizeKb: d.size_bytes != null ? Math.max(1, Math.round(d.size_bytes / 1024)) : null, updated: dateTime(d.updated_at),
  }));
  return (
    <>
      <PageHeader eyebrow="System" title="Documents" description="Every PDF the platform has produced: quotations, proposals, invoices, credit notes, purchase orders, pick lists and delivery notes. Files are private; a link opened from here works for 10 minutes." meta={<Badge tone="neutral">{result.total} documents</Badge>} />
      <DocumentsTable rows={rows} total={result.total} page={result.page} pageSize={result.pageSize} sort={page.sort} order={page.order} />
    </>
  );
}
