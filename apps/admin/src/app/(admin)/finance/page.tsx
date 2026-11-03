import Link from "next/link";
import { Badge, PageHeader, Panel, PanelBody, PanelHeader, Stat, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission } from "@/server/auth/session";
import { overview } from "@/server/modules/finance/service";
import { agingLabel } from "@/server/modules/finance/reports";
import { compactMoney, date, money, percent } from "@/lib/format";
import { str, type SearchParams } from "@/lib/search-params";
import { RangeFilters } from "@/components/finance/controls";
import { CashFlowChart, ProportionBars, RevenueByDivisionChart } from "@/components/finance/charts";

export const metadata = { title: "Financial overview" };
export const dynamic = "force-dynamic";

const COST_LABELS: Record<string, string> = { EXPENSE: "Expenses", SUPPLIER_BILL: "Supplier bills", TIMESHEET: "Staff timesheets" };

export default async function FinanceOverviewPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("finance.overview.read");
  const divisionParam = str(sp, "division");
  const division = divisionParam === "RENTAL" || divisionParam === "EVENT_PRODUCTION" ? divisionParam : undefined;
  const o = await overview(db, { from: str(sp, "from"), to: str(sp, "to"), division });
  const k = o.kpis;
  const flowTotals = o.cashFlow.reduce((s, r) => ({ in: s.in + Number(r.inflows), out: s.out + Number(r.outflows) }), { in: 0, out: 0 });
  const qs = `from=${o.range.from}&to=${o.range.to}`;

  return (
    <>
      <PageHeader eyebrow="Finance" title="Financial overview"
        description="Invoiced revenue (issued invoices, net of tax), cash actually collected, and costs booked in the period. Receivables and payables are current balances."
        actions={<RangeFilters from={o.range.from} to={o.range.to} division={division ?? null} />} />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Invoiced revenue (HT)" value={compactMoney(k.invoicedRevenue)} hint={`Rental ${compactMoney(k.rentalRevenue)} · Events ${compactMoney(k.eventRevenue)}`} />
        <Stat label="Cash collected" value={compactMoney(k.cashCollected)} hint="Confirmed inbound payments, deposits excluded" />
        <Stat label="Costs booked" value={compactMoney(k.expenses)} hint="Approved expenses, bills and timesheets" />
        <Stat label="Gross profit" value={compactMoney(k.grossProfit)} hint={`Margin ${percent(k.grossMarginPercent)}`} />
      </section>
      <section className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Receivables" value={compactMoney(k.outstandingReceivables)} hint={Number(k.overdueReceivables) > 0 ? <Link href="/finance/invoices?status=OVERDUE" className="text-danger-500 hover:underline">{compactMoney(k.overdueReceivables)} overdue</Link> : "Nothing overdue"} />
        <Stat label="Payables" value={compactMoney(k.outstandingPayables)} hint={<Link href="/finance/bills?status=OPEN" className="hover:underline">Unpaid supplier bills</Link>} />
        <Stat label="Net cash flow" value={compactMoney(flowTotals.in - flowTotals.out)} hint={`In ${compactMoney(flowTotals.in)} · out ${compactMoney(flowTotals.out)}`} />
        <Stat label="Equipment utilization" value={percent(k.equipmentUtilizationPercent)} hint={<Link href={`/finance/reports?${qs}#utilization`} className="hover:underline">Utilization report</Link>} />
      </section>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="Cash flow" description="Ledger movements by month (payments, refunds, paid expenses)" eyebrow={`${o.range.from} → ${o.range.to}`} actions={<Link href={`/finance/reports?${qs}#cash-flow`} className="text-xs font-semibold text-voltage-600 hover:underline">Report</Link>} />
          <PanelBody><CashFlowChart data={o.cashFlow} /></PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Invoiced revenue by division" description="Net of tax, by issue month" actions={<Link href={`/finance/reports?${qs}#revenue`} className="text-xs font-semibold text-voltage-600 hover:underline">Report</Link>} />
          <PanelBody><RevenueByDivisionChart data={k.revenueByMonth.map((m) => ({ month: m.month, rental: m.rental ?? 0, events: m.events ?? 0 }))} /></PanelBody>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Panel>
          <PanelHeader title="Receivables aging" description="Open invoice balances by days past due" />
          <PanelBody>
            <ProportionBars emptyText="No open receivables." rows={o.receivablesAging.map((a) => ({ label: agingLabel(a.bucket), value: a.amount, hint: `${a.invoice_count} inv.`, tone: a.bucket === "not_due" ? "default" : "danger" }))} />
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Payables aging" description="Unpaid supplier bills by days past due" />
          <PanelBody>
            <ProportionBars emptyText="No unpaid supplier bills." rows={o.payablesAging.map((a) => ({ label: agingLabel(a.bucket), value: a.amount, hint: `${a.bill_count} bills`, tone: a.bucket === "not_due" ? "default" : "danger" }))} />
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Cost breakdown" description="Costs booked in the period by source" />
          <PanelBody>
            <ProportionBars emptyText="No costs booked in this range." rows={Object.entries(k.costBreakdown ?? {}).map(([kind, v]) => ({ label: COST_LABELS[kind] ?? humanize(kind), value: v }))} />
          </PanelBody>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="Top outstanding invoices" actions={<Link href="/finance/invoices?status=OPEN&sort=balance_due" className="text-xs font-semibold text-voltage-600 hover:underline">All open</Link>} />
          <PanelBody flush>
            {o.topOutstanding.length ? (
              <ul className="divide-y divide-line">
                {o.topOutstanding.map((i) => {
                  const overdue = i.due_date && i.due_date < new Date().toISOString().slice(0, 10);
                  return (
                    <li key={i.id}>
                      <Link href={`/finance/invoices/${i.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-neutral-050">
                        <span className="min-w-0 text-sm">
                          <span className="block truncate font-semibold text-strong">{i.invoice_number} · {(i.customer as { display_name: string } | null)?.display_name}</span>
                          <span className={`block text-xs ${overdue ? "text-danger-500" : "text-muted"}`}>Due {date(i.due_date)}{overdue ? " · overdue" : ""}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2"><span className="num text-sm font-semibold">{money(i.balance_due, i.currency)}</span><Badge tone={statusTone(i.status)}>{humanize(i.status)}</Badge></span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="px-5 pb-5 text-sm text-muted">No outstanding invoices.</p>}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Recent payments" actions={<Link href="/finance/payments" className="text-xs font-semibold text-voltage-600 hover:underline">All payments</Link>} />
          <PanelBody flush>
            {o.recentPayments.length ? (
              <ul className="divide-y divide-line">
                {o.recentPayments.map((p) => (
                  <li key={p.id}>
                    <Link href={`/finance/payments/${p.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-neutral-050">
                      <span className="min-w-0 text-sm">
                        <span className="block truncate font-semibold text-strong">{p.payment_number} · {(p.customer as { display_name: string } | null)?.display_name ?? (p.supplier as { name: string } | null)?.name ?? "—"}</span>
                        <span className="block text-xs text-muted">{humanize(p.method)} · {date(p.received_at)}{p.reference ? ` · ${p.reference}` : ""}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className={`num text-sm font-semibold ${p.direction === "OUTBOUND" ? "text-muted" : "text-strong"}`}>{p.direction === "OUTBOUND" ? "−" : "+"}{money(p.amount, p.currency)}</span>
                        {p.status !== "CONFIRMED" ? <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="px-5 pb-5 text-sm text-muted">No payments recorded yet.</p>}
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
