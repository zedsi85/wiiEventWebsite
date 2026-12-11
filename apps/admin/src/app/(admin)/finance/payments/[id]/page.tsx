import Link from "next/link";
import { Ban } from "lucide-react";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, Stat, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { getPayment } from "@/server/modules/finance/service";
import { dateTime, money } from "@/lib/format";
import { PaymentActions, RefundCreditDialog } from "./payment-actions";

export const dynamic = "force-dynamic";

export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("finance.payments.read");
  const p = await getPayment(db, id);
  const canWrite = hasPermission(actor, "finance.payments.write");
  const customer = p.customer as { id: string; display_name: string; customer_number: string } | null;
  const supplier = p.supplier as { id: string; name: string; supplier_number: string } | null;
  const account = p.account as { code: string; name: string; type: string } | null;
  const order = p.rental_order as { id: string; order_number: string } | null;
  const project = p.event_project as { id: string; project_number: string; title: string } | null;
  const deposit = p.rental_deposit as { id: string; status: string; amount: number; order_id: string } | null;
  const allocations = (p.payment_allocations ?? []) as unknown as {
    id: string; amount: number; created_at: string;
    invoice: { id: string; invoice_number: string | null; status: string; total: number; balance_due: number | null } | null;
    bill: { id: string; bill_number: string; status: string; total: number; paid_total: number } | null;
  }[];
  const meta = (p.metadata ?? {}) as { cancellationReason?: string; cancelledAt?: string };
  // Customer credit: what this receipt still holds once allocations and refunds are deducted.
  const free = p.direction === "INBOUND" && !deposit ? Number(p.available_credit) : Number(p.amount) - Number(p.allocated_total);
  const refunds = p.refunds as { id: string; payment_number: string; status: string; method: string; amount: number; received_at: string }[];
  const refundOf = p.refund_of as { id: string; payment_number: string } | null;
  const cancellable = canWrite && (p.status === "CONFIRMED" || p.status === "PENDING") && !p.rental_deposit_id;
  const refundable = canWrite && Number(p.available_credit) > 0.0005;
  return (
    <>
      <PageHeader crumbs={[{ label: "Payments", href: "/finance/payments" }, { label: p.payment_number }]}
        eyebrow={`${p.direction === "INBOUND" ? "Inbound" : "Outbound"} payment · ${humanize(p.method)}`} title={p.payment_number}
        meta={<><Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge>{deposit ? <Badge tone="gold">Rental deposit</Badge> : null}</>}
        actions={<>{refundable ? <RefundCreditDialog id={p.id} available={Number(p.available_credit)} currency={p.currency} /> : null}{cancellable ? <PaymentActions id={p.id} /> : null}</>} />

      {refundOf ? (
        <p className="mb-4 rounded-[14px] border border-line bg-sunken px-4 py-3 text-sm">Refund of customer credit held on payment <Link href={`/finance/payments/${refundOf.id}`} className="font-semibold text-voltage-600 hover:underline">{refundOf.payment_number}</Link>. Cancelling this refund makes the credit available again.</p>
      ) : null}
      {refunds.length ? (
        <p className="mb-4 rounded-[14px] border border-line bg-sunken px-4 py-3 text-sm">
          Refunded to the customer: {refunds.map((r, i) => <span key={r.id}>{i ? ", " : ""}<Link href={`/finance/payments/${r.id}`} className="font-semibold text-voltage-600 hover:underline">{r.payment_number}</Link> ({money(r.amount, p.currency)}{r.status !== "CONFIRMED" ? `, ${humanize(r.status).toLowerCase()}` : ""})</span>)}.
        </p>
      ) : null}

      {p.status === "CANCELLED" ? (
        <p className="mb-4 flex items-center gap-2 rounded-[14px] border border-danger-500/30 bg-danger-050 px-4 py-3 text-sm text-danger-500"><Ban className="h-4 w-4" />Cancelled {meta.cancelledAt ? dateTime(meta.cancelledAt) : ""} — {meta.cancellationReason ?? "no reason recorded"}. Allocations and the ledger entry were reversed.</p>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Amount" value={`${p.direction === "OUTBOUND" ? "−" : ""}${money(p.amount, p.currency)}`} />
        <Stat label="Allocated" value={money(p.allocated_total, p.currency)} />
        <Stat label="Unallocated" value={<span className={free > 0.0005 && p.status === "CONFIRMED" && !deposit ? "text-warning-500" : undefined}>{money(free, p.currency)}</span>} hint={free > 0.0005 && customer && p.status === "CONFIRMED" ? "Customer credit: allocate it from an open invoice of this customer, or refund it" : undefined} />
      </section>

      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Allocations" />
            <PanelBody flush>
              {allocations.length ? (
                <ul className="divide-y divide-line">
                  {allocations.map((a) => (
                    <li key={a.id}>
                      <Link href={a.invoice ? `/finance/invoices/${a.invoice.id}` : `/finance/bills/${a.bill?.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-neutral-050">
                        <span className="text-sm">
                          <span className="font-semibold text-strong">{a.invoice ? `Invoice ${a.invoice.invoice_number}` : `Bill ${a.bill?.bill_number}`}</span>
                          <span className="block text-xs text-muted">Allocated {dateTime(a.created_at)}</span>
                        </span>
                        <span className="flex items-center gap-2"><span className="num text-sm font-semibold">{money(a.amount, p.currency)}</span><Badge tone={statusTone(a.invoice?.status ?? a.bill?.status)}>{humanize(a.invoice?.status ?? a.bill?.status ?? "")}</Badge></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 pb-5 text-sm text-muted">{p.status === "CANCELLED" ? "Allocations were removed when the payment was cancelled." : "Not allocated."}</p>}
            </PanelBody>
          </Panel>
          <Panel>
            <PanelHeader title="Ledger entry" description="financial_transactions row created for confirmed payments" />
            <PanelBody flush>
              {p.ledger.length ? (
                <ul className="divide-y divide-line">
                  {p.ledger.map((l) => (
                    <li key={l.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                      <span><span className="font-semibold text-strong">{humanize(l.type)}</span><span className="block text-xs text-muted">{dateTime(l.occurred_at)} · {l.description}</span></span>
                      <span className={`num font-semibold ${Number(l.amount) < 0 ? "text-muted" : "text-strong"}`}>{money(l.amount, l.currency)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 pb-5 text-sm text-muted">No ledger entry (pending or cancelled payment).</p>}
            </PanelBody>
          </Panel>
        </div>
        <Panel>
          <PanelHeader title="Details" />
          <PanelBody>
            <DescriptionList columns={1} items={[
              { label: "Received / paid", value: dateTime(p.received_at) },
              { label: customer ? "Customer" : "Supplier", value: customer ? <Link href={`/customers/${customer.id}`} className="text-voltage-600 hover:underline">{customer.display_name}</Link> : supplier ? `${supplier.name} · ${supplier.supplier_number}` : null },
              { label: "Account", value: account ? `${account.code} · ${account.name}` : null },
              { label: "Reference", value: p.reference },
              { label: "Provider", value: p.provider },
              { label: "Rental order", value: order ? <Link href={`/rental/orders/${order.id}`} className="text-voltage-600 hover:underline">{order.order_number}</Link> : null },
              { label: "Event project", value: project ? <Link href={`/events/projects/${project.id}`} className="text-voltage-600 hover:underline">{project.project_number}</Link> : null },
              { label: "Deposit", value: deposit ? <Link href="/finance/deposits" className="text-voltage-600 hover:underline">{humanize(deposit.status)} · {money(deposit.amount)}</Link> : null },
              { label: "Recorded", value: dateTime(p.created_at) },
            ]} />
            {p.notes ? <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-sunken p-3 text-sm">{p.notes}</p> : null}
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
