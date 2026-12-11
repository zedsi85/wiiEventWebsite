import Link from "next/link";
import { Panel, PanelBody, PanelHeader } from "@wiievent/ui";
import { hasPermission } from "@/lib/permissions";
import { getSession } from "@/server/auth/session";
import { customerCreditSummary } from "@/server/modules/finance/service";
import { date, money } from "@/lib/format";

/**
 * Customer credit: payments of the customer that are neither allocated to an invoice nor refunded (advances,
 * and what a credit note released from an invoice that was already paid). Server component; renders nothing
 * for users who may not read payments or when the customer holds no credit.
 */
export async function CustomerCreditPanel({ customerId }: { customerId: string }) {
  const session = await getSession();
  if (!session || !hasPermission(session.actor, "finance.payments.read")) return null;
  const { balance, currency, credits } = await customerCreditSummary(session.db, customerId);
  if (!credits.length) return null;
  return (
    <Panel>
      <PanelHeader title="Customer credit" description={`${money(balance, currency)} held for this customer: apply it to an invoice or refund it.`}
        actions={<Link href={`/finance/payments?customerId=${customerId}&unallocated=true`} className="text-xs font-semibold text-voltage-600 hover:underline">All</Link>} />
      <PanelBody flush>
        <ul className="divide-y divide-line">
          {credits.map((c) => (
            <li key={c.payment_id}>
              <Link href={`/finance/payments/${c.payment_id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-neutral-050">
                <span className="text-sm"><span className="font-semibold text-strong">{c.payment_number}</span><span className="block text-xs text-muted">Received {date(c.received_at)}{c.reference ? ` · ${c.reference}` : ""}</span></span>
                <span className="num text-sm font-semibold text-warning-500">{money(c.available, c.currency)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </PanelBody>
    </Panel>
  );
}
