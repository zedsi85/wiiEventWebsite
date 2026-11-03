import Link from "next/link";
import { Badge, PageHeader } from "@wiievent/ui";
import { finance } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { listPayments } from "@/server/modules/finance/service";
import { accountOptions, customerOptions, pendingDepositOptions, supplierOptions } from "@/server/modules/finance/lookups";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { RecordPaymentDialog } from "@/components/finance/record-payment-dialog";
import { PaymentsTable } from "./payments-table";

export const metadata = { title: "Payments" };
export const dynamic = "force-dynamic";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("finance.payments.read");
  const parsed = finance.listPaymentsQuery.safeParse({
    ...parsePage(sp, { sort: "received_at", order: "desc" }), direction: str(sp, "direction"), method: str(sp, "method"), status: str(sp, "status"), accountId: str(sp, "accountId"),
    customerId: str(sp, "customerId"), supplierId: str(sp, "supplierId"), unallocated: str(sp, "unallocated"), from: str(sp, "from"), to: str(sp, "to"),
  });
  const q = parsed.success ? parsed.data : finance.listPaymentsQuery.parse(parsePage(sp));
  const canWrite = hasPermission(actor, "finance.payments.write");
  const [result, accounts, customers, suppliers, deposits] = await Promise.all([
    listPayments(db, q), accountOptions(db), customerOptions(db), supplierOptions(db), canWrite ? pendingDepositOptions(db) : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader eyebrow="Finance" title="Payments" description="Inbound customer payments, outbound supplier payments and refunds. Manual provider only (cash, transfer, cheque, card terminal)."
        meta={<Badge tone="neutral">{result.total} payments</Badge>}
        actions={<>
          <Link href="/finance/deposits" className="inline-flex h-11 items-center rounded-full border border-line bg-card px-5 text-sm font-semibold text-strong hover:bg-neutral-050">Rental deposits</Link>
          {canWrite ? <RecordPaymentDialog accounts={accounts} customers={customers} suppliers={suppliers} deposits={deposits} /> : null}
        </>} />
      <PaymentsTable rows={result.data as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order}
        accounts={accounts.map((a) => ({ id: a.id, label: `${a.code} · ${a.name}` }))} customers={customers} suppliers={suppliers} />
    </>
  );
}
