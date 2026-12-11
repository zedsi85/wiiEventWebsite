import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge, PageHeader, Stat } from "@wiievent/ui";
import { finance } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { invoiceListTotals, listInvoices } from "@/server/modules/finance/service";
import { customerOptions } from "@/server/modules/finance/lookups";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { money } from "@/lib/format";
import { InvoicesTable } from "./invoices-table";
import { CustomerCreditPanel } from "@/components/finance/customer-credit";

export const metadata = { title: "Invoices" };
export const dynamic = "force-dynamic";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("finance.invoices.read");
  const parsed = finance.listInvoicesQuery.safeParse({
    ...parsePage(sp, { sort: "created_at", order: "desc" }), status: str(sp, "status"), kind: str(sp, "kind"), division: str(sp, "division"), customerId: str(sp, "customerId"),
    rentalOrderId: str(sp, "rentalOrderId"), eventProjectId: str(sp, "eventProjectId"), from: str(sp, "from"), to: str(sp, "to"),
  });
  const q = parsed.success ? parsed.data : finance.listInvoicesQuery.parse(parsePage(sp));
  const [result, totals, customers] = await Promise.all([listInvoices(db, q), invoiceListTotals(db, q), customerOptions(db)]);
  const canWrite = hasPermission(actor, "finance.invoices.write");
  return (
    <>
      <PageHeader eyebrow="Finance" title="Invoices" description="Drafts are editable; issued invoices are numbered (FAC-YYYY-NNNNN) and immutable — corrections go through credit notes."
        meta={<Badge tone="neutral">{result.total} invoices</Badge>}
        actions={canWrite ? <Link href="/finance/invoices/new" className="inline-flex h-11 items-center gap-2 rounded-full bg-voltage-500 px-5 text-sm font-semibold text-white hover:bg-voltage-600"><Plus className="h-4 w-4" />New invoice</Link> : null} />
      <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Issued (filtered)" value={totals.count} hint={`Net ${money(totals.net)}`} />
        <Stat label="Total TTC" value={money(totals.total)} />
        <Stat label="Outstanding" value={money(totals.outstanding)} />
        <Stat label="Overdue" value={<span className={Number(totals.overdue) > 0 ? "text-danger-500" : undefined}>{money(totals.overdue)}</span>} />
      </section>
      {q.customerId ? <div className="mb-4"><CustomerCreditPanel customerId={q.customerId} /></div> : null}
      <InvoicesTable rows={result.data as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} customers={customers} />
    </>
  );
}
