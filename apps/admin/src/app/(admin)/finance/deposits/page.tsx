import { Badge, PageHeader } from "@wiievent/ui";
import { finance } from "@wiievent/validation";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { depositTransactions, listDeposits } from "@/server/modules/finance/service";
import { accountOptions, customerOptions, pendingDepositOptions } from "@/server/modules/finance/lookups";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { RecordPaymentDialog } from "@/components/finance/record-payment-dialog";
import { DepositsTable } from "./deposits-table";

export const metadata = { title: "Rental deposits" };
export const dynamic = "force-dynamic";

export default async function DepositsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("finance.payments.read", "rental.deposits.write");
  const parsed = finance.listDepositsQuery.safeParse({ ...parsePage(sp, { sort: "created_at", order: "desc" }), status: str(sp, "status"), customerId: str(sp, "customerId") });
  const q = parsed.success ? parsed.data : finance.listDepositsQuery.parse(parsePage(sp));
  const canSettle = hasPermission(actor, "rental.deposits.write") || hasPermission(actor, "finance.payments.write");
  const canReceive = hasPermission(actor, "finance.payments.write") || hasPermission(actor, "rental.deposits.write");
  const [result, accounts, customers, pending] = await Promise.all([
    listDeposits(db, q), canSettle ? accountOptions(db) : Promise.resolve([]), customerOptions(db), canReceive ? pendingDepositOptions(db) : Promise.resolve([]),
  ]);
  const tx = await depositTransactions(db, result.data.map((d) => d.id));
  return (
    <>
      <PageHeader eyebrow="Finance" title="Rental deposits" description="Security deposits held against rental orders. Settling retains part of the deposit (damages, losses) and refunds the rest through an outbound payment."
        meta={<Badge tone="neutral">{result.total} deposits</Badge>}
        actions={canReceive && pending.length ? <RecordPaymentDialog accounts={accounts} customers={customers} deposits={pending} allowDirection={false} defaults={{ direction: "INBOUND" }} /> : null} />
      <DepositsTable rows={result.data as never} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order}
        transactions={tx} canSettle={canSettle} accounts={accounts} customers={customers} />
    </>
  );
}
