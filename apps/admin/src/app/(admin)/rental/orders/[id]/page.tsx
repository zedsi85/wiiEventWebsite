import Link from "next/link";
import { Check } from "lucide-react";
import { Badge, DescriptionList, PageHeader, Panel, PanelBody, PanelHeader, TBody, TD, TH, THead, TR, Table, cn, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { canSeeRentalFinancials, getOrder, orderFor, orderProfitability, pickList } from "@/server/modules/rental/service";
import { formatAddress } from "@/components/rental/utils";
import { date, dateTime, money, percent } from "@/lib/format";
import { ORDER_FLOW, isOverdue, orderStepIndex } from "@/components/rental/utils";
import {
  DepositPanel, IncidentsPanel, OrderActions, OrderNotes, PickListPanel, ReturnsPanel,
  type AllocationRow, type DepositRow, type IncidentRow, type InspectionRow, type PickLine, type ReturnRow,
} from "./order-panels";

export const dynamic = "force-dynamic";

function Stepper({ status }: { status: string }) {
  const idx = orderStepIndex(status);
  if (status === "CANCELLED") return <div className="rounded-[14px] border border-danger-500/30 bg-danger-050 px-4 py-3 text-sm font-semibold text-danger-500">Order cancelled</div>;
  return (
    <ol className="flex flex-wrap gap-1.5" aria-label="Order progress">
      {ORDER_FLOW.map((s, i) => (
        <li key={s} className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.04em]",
          i < idx ? "border-line bg-card text-muted" : i === idx ? "border-ink-900 bg-ink-900 text-neutral-100" : "border-dashed border-line text-neutral-400")}>
          {i < idx ? <Check className="h-3 w-3" /> : <span className="num">{i + 1}</span>}{humanize(s === "PENDING_PAYMENT" && status === "PENDING_APPROVAL" ? "PENDING_APPROVAL" : s)}
        </li>
      ))}
    </ol>
  );
}

export default async function RentalOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, actor } = await requirePermission("rental.orders.read");
  // Prices, totals, deposit amounts and invoices are blanked for roles that read orders for the operations only.
  const canMoney = canSeeRentalFinancials(actor);
  const o = orderFor(actor, await getOrder(db, id));
  const can = (c: string) => hasPermission(actor, c);
  const perms = {
    write: can("rental.orders.write"), confirm: can("rental.orders.confirm"), dispatch: can("rental.orders.dispatch"), ret: can("rental.orders.return"), cancel: can("rental.orders.cancel"),
    incidents: can("rental.incidents.write"), deposits: can("rental.deposits.write") || can("finance.payments.write"), invoices: can("finance.invoices.write"),
  };
  const showFinance = can("finance.invoices.read") || can("finance.overview.read");
  const hasPickList = !["DRAFT", "PENDING_APPROVAL", "PENDING_PAYMENT", "CANCELLED"].includes(o.status);
  const [pl, profit] = await Promise.all([
    hasPickList ? pickList(db, id).catch(() => null) : Promise.resolve(null),
    showFinance ? orderProfitability(db, id).catch(() => null) : Promise.resolve(null),
  ]);
  const customer = o.customer as { id: string; display_name: string; customer_number: string; email: string | null; phone: string | null } | null;
  const warehouse = o.warehouse as { name: string; code: string } | null;
  const quotation = o.quotation as { id: string; quotation_number: string; version: number } | null;
  const overdue = isOverdue(o);
  const lines = o.rental_order_items;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Rental orders", href: "/rental/orders" }, { label: o.order_number }]}
        eyebrow={customer ? `${customer.display_name} · ${customer.customer_number}` : "Rental order"}
        title={o.order_number}
        meta={<><Badge tone={statusTone(o.status)}>{humanize(o.status)}</Badge>{overdue ? <Badge tone="danger">Return overdue</Badge> : null}{o.deposits.length > 0 || Number(o.deposit_required) > 0 ? <Badge tone={statusTone(o.deposit_status)}>Deposit {humanize(o.deposit_status)}</Badge> : null}</>}
        actions={<OrderActions order={{ id: o.id, status: o.status, number: o.order_number, hasPickList }} perms={perms} />}
      />
      <Stepper status={o.status} />

      <div className="mt-5 grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Order" />
            <PanelBody>
              <DescriptionList columns={3} items={[
                { label: "Customer", value: customer ? <Link className="text-voltage-600 hover:underline" href={`/customers/${customer.id}`}>{customer.display_name}</Link> : null },
                { label: "Period", value: `${dateTime(o.starts_at)} → ${dateTime(o.ends_at)}` },
                { label: "Return due", value: <span className={overdue ? "font-semibold text-danger-500" : undefined}>{dateTime(o.return_due_at ?? o.ends_at)}</span> },
                { label: "Warehouse", value: warehouse ? `${warehouse.name} (${warehouse.code})` : null },
                { label: "Delivery", value: o.delivery_required ? formatAddress(o.delivery_address) ?? "Requested" : "Customer pickup" },
                { label: "Quotation", value: quotation ? <Link className="text-voltage-600 hover:underline" href={`/rental/quotations/${quotation.id}`}>{quotation.quotation_number} v{quotation.version}</Link> : null },
                { label: "Confirmed", value: o.confirmed_at ? dateTime(o.confirmed_at) : null },
                { label: "Dispatched", value: o.dispatched_at ? dateTime(o.dispatched_at) : null },
                ...(canMoney ? [{ label: "Payment terms", value: o.payment_terms }] : []),
                ...(o.status === "CANCELLED" ? [{ label: "Cancelled", value: `${dateTime(o.cancelled_at)} — ${o.cancellation_reason ?? ""}` }] : []),
              ]} />
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Lines" description="Reserved / dispatched / returned counters are maintained by the workflow functions." />
            <PanelBody flush>
              <Table>
                <THead><tr><TH>Description</TH><TH align="right">Qty</TH><TH align="right">Days</TH>{canMoney ? <><TH align="right">Unit</TH><TH align="right">Net</TH></> : null}<TH align="right">Reserved</TH><TH align="right">Out</TH><TH align="right">Back</TH></tr></THead>
                <TBody>
                  {lines.map((l) => {
                    const eq = l.equipment as { sku: string } | null;
                    const q = Number(l.quantity);
                    return (
                      <TR key={l.id}>
                        <TD><span className="block font-semibold text-strong">{l.description}</span>{eq ? <span className="font-mono text-[11px] text-muted">{eq.sku}</span> : <span className="text-[11px] text-muted">Service</span>}</TD>
                        <TD align="right" className="num">{q}</TD>
                        <TD align="right" className="num">{l.days}</TD>
                        {canMoney ? <><TD align="right" className="num">{money(l.unit_price, o.currency)}</TD><TD align="right" className="num">{money(l.net, o.currency)}</TD></> : null}
                        <TD align="right" className="num">{l.equipment_id ? <span className={l.reserved_quantity >= q ? "text-[#1E8A5B]" : ""}>{l.reserved_quantity}</span> : "—"}</TD>
                        <TD align="right" className="num">{l.equipment_id ? l.dispatched_quantity : "—"}</TD>
                        <TD align="right" className="num">{l.equipment_id ? <span className={l.dispatched_quantity > 0 && l.returned_quantity < l.dispatched_quantity ? "text-warning-500" : ""}>{l.returned_quantity}</span> : "—"}</TD>
                      </TR>
                    );
                  })}
                </TBody>
              </Table>
              {canMoney ? <div className="flex justify-end border-t border-line px-5 py-4">
                <dl className="w-72 space-y-1.5 text-sm">
                  <div className="flex justify-between"><dt className="text-muted">Net (HT)</dt><dd className="num">{money(o.net_total, o.currency)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">VAT</dt><dd className="num">{money(o.tax_total, o.currency)}</dd></div>
                  <div className="flex justify-between border-t border-ink-900 pt-2 text-base font-bold text-strong"><dt>Total TTC</dt><dd className="num">{money(o.total, o.currency)}</dd></div>
                </dl>
              </div> : null}
            </PanelBody>
          </Panel>

          {pl ? <PickListPanel orderId={o.id} status={o.status} lines={pl.lines as PickLine[]} checkout={pl.checkout ? { checkout_number: pl.checkout.checkout_number, status: pl.checkout.status } : null} canCheckout={perms.dispatch} /> : null}

          {["DISPATCHED", "ACTIVE", "RETURN_PENDING", "COMPLETED"].includes(o.status) || o.returns.length ? (
            <ReturnsPanel orderId={o.id} currency={o.currency} returns={o.returns as ReturnRow[]} allocations={o.allocations as AllocationRow[]} inspections={o.inspections as InspectionRow[]} canReturn={perms.ret} />
          ) : null}

          <IncidentsPanel orderId={o.id} currency={o.currency} incidents={o.incidents as IncidentRow[]} lines={lines.map((l) => ({ id: l.id, description: l.description }))} canWrite={perms.incidents} />
        </div>

        <div className="space-y-4">
          <DepositPanel orderId={o.id} currency={o.currency} required={Number(o.deposit_required)} deposits={o.deposits as DepositRow[]} canWrite={perms.deposits} showAmounts={canMoney} />

          {showFinance ? (
            <Panel>
              <PanelHeader title="Invoices" />
              <PanelBody flush>
                {o.invoices.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No invoice yet.</p> : (
                  <ul className="divide-y divide-line">
                    {o.invoices.map((i) => (
                      <li key={i.id}><Link href={`/finance/invoices/${i.id}`} className="flex items-center justify-between px-5 py-2.5 hover:bg-neutral-050">
                        <span className="text-sm"><span className="font-semibold text-strong">{i.invoice_number ?? "Draft"}</span><span className="block text-xs text-muted">{humanize(i.kind)} · {date(i.issue_date ?? i.created_at)}</span></span>
                        <span className="flex items-center gap-2"><span className="num text-sm">{money(i.total, i.currency)}</span><Badge tone={statusTone(i.status)}>{humanize(i.status)}</Badge></span>
                      </Link></li>
                    ))}
                  </ul>
                )}
              </PanelBody>
            </Panel>
          ) : null}

          {profit ? (
            <Panel>
              <PanelHeader title="Profitability" description="rental_order_profitability" />
              <PanelBody>
                <dl className="space-y-1.5 text-sm">
                  {([
                    ["Order net", money(profit.orderNet, o.currency)], ["Invoiced (net)", money(profit.invoicedNet, o.currency)], ["Collected", money(profit.collected, o.currency)],
                    ["Outstanding", money(profit.outstanding, o.currency)], ["Direct costs", money(profit.directCost, o.currency)], ["Incident charges", money(profit.incidentCharges, o.currency)],
                  ] as const).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="num">{v}</dd></div>)}
                  <div className="flex justify-between border-t border-line pt-2 font-bold text-strong"><dt>Gross profit</dt><dd className="num">{money(profit.grossProfit, o.currency)} <span className="text-xs font-semibold text-muted">{percent(profit.marginPercent)}</span></dd></div>
                </dl>
              </PanelBody>
            </Panel>
          ) : null}

          <Panel>
            <PanelHeader title="Deliveries" actions={<Link href={`/operations/logistics?orderId=${o.id}`} className="text-xs font-semibold text-voltage-600 hover:underline">Plan delivery</Link>} />
            <PanelBody flush>
              {o.deliveries.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">{o.delivery_required ? "Delivery requested but not planned yet." : "No delivery planned (customer pickup)."}</p> : (
                <ul className="divide-y divide-line">
                  {o.deliveries.map((d) => (
                    <li key={d.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                      <span><span className="font-semibold text-strong">{d.delivery_number}</span><span className="block text-xs text-muted">{humanize(d.kind)} · {d.window?.start ? dateTime(d.window.start) : "—"}{d.contact_name ? ` · ${d.contact_name}` : ""}</span></span>
                      <Badge tone={statusTone(d.status)}>{humanize(d.status)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </PanelBody>
          </Panel>

          <OrderNotes orderId={o.id} notes={o.notes} internalNotes={o.internal_notes} canWrite={perms.write} />
        </div>
      </div>
    </>
  );
}
