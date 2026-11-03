import Link from "next/link";
import { Settings } from "lucide-react";
import { PageHeader, Panel, PanelBody, PanelHeader, TBody, TD, TH, THead, TR, Table } from "@wiievent/ui";
import { requirePermission, hasPermission } from "@/server/auth/session";
import { report, resolveRange } from "@/server/modules/finance/service";
import { date, money, percent } from "@/lib/format";
import { str, type SearchParams } from "@/lib/search-params";
import { CsvLink, RangeFilters } from "@/components/finance/controls";
import { CashFlowChart, RevenueByDivisionChart } from "@/components/finance/charts";

export const metadata = { title: "Financial reports" };
export const dynamic = "force-dynamic";

const monthLabel = (d: string) => new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const total = (rows: Record<string, unknown>[], k: string) => rows.reduce((s, r) => s + Math.round(Number(r[k] ?? 0) * 1000), 0) / 1000;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("finance.overview.read");
  const range = resolveRange(str(sp, "from"), str(sp, "to"));
  const divisionParam = str(sp, "division");
  const division: "RENTAL" | "EVENT_PRODUCTION" | undefined = divisionParam === "RENTAL" || divisionParam === "EVENT_PRODUCTION" ? divisionParam : undefined;
  const base = { ...range, division, granularity: "month" as const, format: "json" as const };
  const [revenue, flow, receivables, payables, utilization, vat] = await Promise.all([
    report(db, "revenue", base), report(db, "cash-flow", base), report(db, "receivables-aging", base), report(db, "payables-aging", base).catch(() => ({ name: "payables-aging" as const, range, rows: [] })),
    report(db, "utilization", base).catch(() => ({ name: "utilization" as const, range, rows: [] })), report(db, "vat", base).catch(() => ({ name: "vat" as const, range, rows: [] })),
  ]);
  const csv = (name: string) => `/api/v1/finance/reports/${name}?from=${range.from}&to=${range.to}${division ? `&division=${division}` : ""}&format=csv`;
  const rev = revenue.rows as { month: string; invoices: number; rental: string; events: string; net: string; tax: string; total: string }[];
  const cf = flow.rows as { period: string; inflows: number; outflows: number; net: number }[];
  const ar = receivables.rows as { bucket: string; label: string; invoice_count: number; amount: number }[];
  const ap = payables.rows as { bucket: string; label: string; bill_count: number; amount: number }[];
  const ut = utilization.rows as { equipment_id: string; sku: string; name: string; quantity_total: number; owned_unit_days: number; committed_unit_days: number; utilization_percent: number }[];
  const vt = vat.rows as { period: string; collected: number; credited: number; deductible_bills: number; deductible_expenses: number; net_payable: number }[];
  const utOwned = ut.filter((u) => u.quantity_total > 0);

  return (
    <>
      <PageHeader eyebrow="Finance" title="Reports" description="Every report is computed live from invoices, payments, the ledger, bills, expenses and reservations, and can be exported as CSV."
        actions={<>
          <RangeFilters from={range.from} to={range.to} division={division ?? null} />
          {hasPermission(actor, "finance.accounts.write") ? <Link href="/finance/reports/settings" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-card px-4 text-[13px] font-semibold text-strong hover:bg-neutral-050"><Settings className="h-4 w-4" />Accounts & tax rates</Link> : null}
        </>} />

      <nav className="mb-4 flex flex-wrap gap-2 text-xs">
        {[["revenue", "Revenue"], ["cash-flow", "Cash flow"], ["receivables-aging", "Receivables aging"], ["payables-aging", "Payables aging"], ["utilization", "Equipment utilization"], ["vat", "VAT summary"]].map(([id, l]) => (
          <a key={id} href={`#${id}`} className="rounded-full border border-line bg-card px-3 py-1.5 font-semibold text-muted hover:text-strong">{l}</a>
        ))}
      </nav>

      <div className="space-y-4">
        <Panel>
          <div id="revenue" className="scroll-mt-24" />
          <PanelHeader title="Revenue by month and division" description="Issued invoices (incl. paid), by issue date. Net = HT." actions={<CsvLink href={csv("revenue")} />} />
          <PanelBody>
            <RevenueByDivisionChart data={rev} />
            {rev.length ? (
              <Table>
                <THead><tr><TH>Month</TH><TH align="right">Invoices</TH><TH align="right">Rental HT</TH><TH align="right">Events HT</TH><TH align="right">Net HT</TH><TH align="right">VAT</TH><TH align="right">TTC</TH></tr></THead>
                <TBody>
                  {rev.map((r) => <TR key={r.month}><TD>{monthLabel(r.month)}</TD><TD align="right" className="num">{r.invoices}</TD><TD align="right" className="num">{money(r.rental)}</TD><TD align="right" className="num">{money(r.events)}</TD><TD align="right" className="num font-semibold">{money(r.net)}</TD><TD align="right" className="num">{money(r.tax)}</TD><TD align="right" className="num">{money(r.total)}</TD></TR>)}
                  <TR className="font-semibold"><TD>Total</TD><TD align="right" className="num">{rev.reduce((s, r) => s + r.invoices, 0)}</TD><TD align="right" className="num">{money(total(rev, "rental"))}</TD><TD align="right" className="num">{money(total(rev, "events"))}</TD><TD align="right" className="num">{money(total(rev, "net"))}</TD><TD align="right" className="num">{money(total(rev, "tax"))}</TD><TD align="right" className="num">{money(total(rev, "total"))}</TD></TR>
                </TBody>
              </Table>
            ) : null}
          </PanelBody>
        </Panel>

        <Panel>
          <div id="cash-flow" className="scroll-mt-24" />
          <PanelHeader title="Cash flow" description="Ledger (financial_transactions): payments in/out, refunds, deposits, paid expenses." actions={<CsvLink href={csv("cash-flow")} />} />
          <PanelBody>
            <CashFlowChart data={cf} />
            {cf.length ? (
              <Table>
                <THead><tr><TH>Month</TH><TH align="right">Inflows</TH><TH align="right">Outflows</TH><TH align="right">Net</TH></tr></THead>
                <TBody>
                  {cf.map((r) => <TR key={r.period}><TD>{monthLabel(r.period)}</TD><TD align="right" className="num">{money(r.inflows)}</TD><TD align="right" className="num">{money(r.outflows)}</TD><TD align="right" className={`num font-semibold ${Number(r.net) < 0 ? "text-danger-500" : ""}`}>{money(r.net)}</TD></TR>)}
                  <TR className="font-semibold"><TD>Total</TD><TD align="right" className="num">{money(total(cf, "inflows"))}</TD><TD align="right" className="num">{money(total(cf, "outflows"))}</TD><TD align="right" className="num">{money(total(cf, "net"))}</TD></TR>
                </TBody>
              </Table>
            ) : null}
          </PanelBody>
        </Panel>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <div id="receivables-aging" className="scroll-mt-24" />
            <PanelHeader title="Receivables aging" description="Open customer invoices today, by days past due" actions={<CsvLink href={csv("receivables-aging")} />} />
            <PanelBody flush>
              <Table>
                <THead><tr><TH>Bucket</TH><TH align="right">Invoices</TH><TH align="right">Balance due</TH></tr></THead>
                <TBody>
                  {ar.map((r) => <TR key={r.bucket}><TD><Link href={r.bucket === "not_due" ? "/finance/invoices?status=OPEN" : "/finance/invoices?status=OVERDUE"} className="hover:underline">{r.label}</Link></TD><TD align="right" className="num">{r.invoice_count}</TD><TD align="right" className={`num font-semibold ${r.bucket !== "not_due" && Number(r.amount) > 0 ? "text-danger-500" : ""}`}>{money(r.amount)}</TD></TR>)}
                  <TR className="font-semibold"><TD>Total</TD><TD align="right" className="num">{ar.reduce((s, r) => s + Number(r.invoice_count), 0)}</TD><TD align="right" className="num">{money(total(ar, "amount"))}</TD></TR>
                </TBody>
              </Table>
            </PanelBody>
          </Panel>
          <Panel>
            <div id="payables-aging" className="scroll-mt-24" />
            <PanelHeader title="Payables aging" description="Unpaid supplier bills today, by days past due" actions={<CsvLink href={csv("payables-aging")} />} />
            <PanelBody flush>
              <Table>
                <THead><tr><TH>Bucket</TH><TH align="right">Bills</TH><TH align="right">Amount due</TH></tr></THead>
                <TBody>
                  {ap.map((r) => <TR key={r.bucket}><TD><Link href={r.bucket === "not_due" ? "/finance/bills?status=OPEN" : "/finance/bills?status=OVERDUE"} className="hover:underline">{r.label}</Link></TD><TD align="right" className="num">{r.bill_count}</TD><TD align="right" className={`num font-semibold ${r.bucket !== "not_due" && Number(r.amount) > 0 ? "text-danger-500" : ""}`}>{money(r.amount)}</TD></TR>)}
                  <TR className="font-semibold"><TD>Total</TD><TD align="right" className="num">{ap.reduce((s, r) => s + Number(r.bill_count), 0)}</TD><TD align="right" className="num">{money(total(ap, "amount"))}</TD></TR>
                </TBody>
              </Table>
            </PanelBody>
          </Panel>
        </div>

        <Panel>
          <div id="vat" className="scroll-mt-24" />
          <PanelHeader title="VAT summary" description="VAT collected on issued invoices (minus credit notes) vs deductible VAT on approved supplier bills and expenses, by month." actions={<CsvLink href={csv("vat")} />} />
          <PanelBody flush>
            <Table>
              <THead><tr><TH>Month</TH><TH align="right">Collected</TH><TH align="right">Credit notes</TH><TH align="right">Deductible (bills)</TH><TH align="right">Deductible (expenses)</TH><TH align="right">Net payable</TH></tr></THead>
              <TBody>
                {vt.map((r) => <TR key={r.period}><TD>{monthLabel(r.period)}</TD><TD align="right" className="num">{money(r.collected)}</TD><TD align="right" className="num">−{money(r.credited)}</TD><TD align="right" className="num">−{money(r.deductible_bills)}</TD><TD align="right" className="num">−{money(r.deductible_expenses)}</TD><TD align="right" className={`num font-semibold ${Number(r.net_payable) < 0 ? "text-success-500" : ""}`}>{money(r.net_payable)}</TD></TR>)}
                <TR className="font-semibold"><TD>Total</TD><TD align="right" className="num">{money(total(vt, "collected"))}</TD><TD align="right" className="num">−{money(total(vt, "credited"))}</TD><TD align="right" className="num">−{money(total(vt, "deductible_bills"))}</TD><TD align="right" className="num">−{money(total(vt, "deductible_expenses"))}</TD><TD align="right" className="num">{money(total(vt, "net_payable"))}</TD></TR>
              </TBody>
            </Table>
            <p className="px-5 py-3 text-xs text-muted">Indicative: based on documents recorded in the platform for {date(range.from)} → {date(range.to)}. Withholding tax and the stamp duty are not included.</p>
          </PanelBody>
        </Panel>

        <Panel>
          <div id="utilization" className="scroll-mt-24" />
          <PanelHeader title="Equipment utilization" description="Committed unit-days (confirmed/fulfilled reservations for rentals and events) over owned unit-days in the range." actions={<CsvLink href={csv("utilization")} />} />
          <PanelBody flush>
            {utOwned.length ? (
              <Table>
                <THead><tr><TH>Equipment</TH><TH align="right">Owned qty</TH><TH align="right">Owned unit-days</TH><TH align="right">Committed unit-days</TH><TH align="right">Utilization</TH></tr></THead>
                <TBody>
                  {utOwned.slice(0, 50).map((u) => (
                    <TR key={u.equipment_id}>
                      <TD><span className="block font-medium text-strong">{u.name}</span><span className="block font-mono text-[11px] text-muted">{u.sku}</span></TD>
                      <TD align="right" className="num">{u.quantity_total}</TD><TD align="right" className="num">{Number(u.owned_unit_days).toLocaleString("fr-TN")}</TD><TD align="right" className="num">{Number(u.committed_unit_days).toLocaleString("fr-TN")}</TD>
                      <TD align="right"><span className="inline-flex items-center gap-2"><span className="h-1.5 w-16 rounded-full bg-neutral-150"><span className="block h-1.5 rounded-full bg-voltage-500" style={{ width: `${Math.min(100, Number(u.utilization_percent))}%` }} /></span><span className="num w-14 text-right">{percent(u.utilization_percent)}</span></span></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            ) : <p className="px-5 pb-5 text-sm text-muted">No equipment with stock (or no access to inventory data).</p>}
            {utOwned.length > 50 ? <p className="px-5 py-3 text-xs text-muted">Top 50 of {utOwned.length} shown — export the CSV for the full list.</p> : null}
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
