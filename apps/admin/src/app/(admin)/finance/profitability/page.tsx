import Link from "next/link";
import { Badge, PageHeader, Panel, PanelBody, Stat, TBody, TD, TH, THead, TR, Table, statusTone } from "@wiievent/ui";
import { EVENT_PROJECT_STATUSES, RENTAL_ORDER_STATUSES, humanize } from "@wiievent/shared/enums";
import { finance } from "@wiievent/validation";
import { requirePermission } from "@/server/auth/session";
import { profitability, type OrderProfitability, type ProjectProfitability } from "@/server/modules/finance/service";
import { customerOptions } from "@/server/modules/finance/lookups";
import { money, percent } from "@/lib/format";
import { str, type SearchParams } from "@/lib/search-params";
import { FilterSelect } from "@/components/data/data-table";
import { CsvLink, DateParam } from "@/components/finance/controls";
import { ProfitabilityTabs } from "./profitability-tabs";

export const metadata = { title: "Profitability" };
export const dynamic = "force-dynamic";

const sum = (rows: Record<string, unknown>[], k: string) => rows.reduce((s, r) => s + Math.round(Number(r[k] ?? 0) * 1000), 0) / 1000;
const marginTone = (m: number) => (m < 0 ? "text-danger-500" : m < 15 ? "text-warning-500" : "text-strong");

export default async function ProfitabilityPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("finance.overview.read");
  const parsed = finance.profitabilityQuery.safeParse({ type: str(sp, "type"), from: str(sp, "from"), to: str(sp, "to"), projectStatus: str(sp, "projectStatus"), orderStatus: str(sp, "orderStatus"), customerId: str(sp, "customerId") });
  const q = parsed.success ? parsed.data : finance.profitabilityQuery.parse({});
  const [result, customers] = await Promise.all([profitability(db, q), customerOptions(db)]);
  const csv = new URLSearchParams(Object.entries({ ...q, format: "csv" }).filter(([, v]) => v != null && v !== "") as [string, string][]);
  const rows = result.rows as unknown as Record<string, unknown>[];
  return (
    <>
      <PageHeader eyebrow="Finance" title="Profitability" description="Contract or order value against what was invoiced, collected and actually spent. Actual cost includes expenses, supplier bills, timesheets, transport and internal equipment use."
        actions={<CsvLink href={`/api/v1/finance/profitability?${csv.toString()}`} />} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ProfitabilityTabs type={q.type} />
        {q.type === "projects"
          ? <FilterSelect param="projectStatus" label="Status" options={EVENT_PROJECT_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
          : <FilterSelect param="orderStatus" label="Status" options={RENTAL_ORDER_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />}
        <FilterSelect param="customerId" label="Customer" options={customers.map((c) => ({ value: c.id, label: c.label }))} />
        <DateParam param="from" label="Starting from" />
        <DateParam param="to" label="Starting until" />
      </div>

      {result.type === "projects" ? (
        <>
          <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Contract value" value={money(sum(rows, "contractValue"))} hint={`${rows.length} projects`} />
            <Stat label="Invoiced (HT)" value={money(sum(rows, "invoicedNet"))} hint={`Collected ${money(sum(rows, "collected"))}`} />
            <Stat label="Actual cost" value={money(sum(rows, "actualCost"))} hint={`Estimated ${money(sum(rows, "estimatedCost"))}`} />
            <Stat label="Actual profit" value={money(sum(rows, "actualProfit"))} hint={`Margin ${percent(sum(rows, "contractValue") ? (sum(rows, "actualProfit") / sum(rows, "contractValue")) * 100 : 0)}`} />
          </section>
          <Panel>
            <PanelBody flush>
              {result.rows.length === 0 ? <p className="p-5 text-sm text-muted">No event projects match these filters.</p> : (
                <Table>
                  <THead><tr><TH>Project</TH><TH align="right">Contract</TH><TH align="right">Invoiced HT</TH><TH align="right">Collected</TH><TH align="right">Outstanding</TH><TH align="right">Est. cost</TH><TH align="right">Actual cost</TH><TH align="right">Profit</TH><TH align="right">Margin</TH></tr></THead>
                  <TBody>
                    {(result.rows as ProjectProfitability[]).map((p) => (
                      <TR key={p.projectId}>
                        <TD><Link href={`/events/projects/${p.projectId}`} className="block font-semibold text-strong hover:underline">{p.title}</Link><span className="block text-[11px] text-muted">{p.projectNumber} · {p.customerName ?? ""} <Badge tone={statusTone(p.status)} className="ml-1">{humanize(p.status)}</Badge></span></TD>
                        <TD align="right" className="num">{money(p.contractValue, p.currency)}</TD>
                        <TD align="right" className="num">{money(p.invoicedNet, p.currency)}<span className="block text-[11px] text-muted">{percent(p.invoicedVsContractPercent, 0)}</span></TD>
                        <TD align="right" className="num">{money(p.collected, p.currency)}</TD>
                        <TD align="right" className={`num ${Number(p.outstanding) > 0 ? "font-semibold" : "text-muted"}`}>{money(p.outstanding, p.currency)}</TD>
                        <TD align="right" className="num text-muted">{money(p.estimatedCost, p.currency)}</TD>
                        <TD align="right" className={`num ${Number(p.actualCost) > Number(p.estimatedCost) && Number(p.estimatedCost) > 0 ? "text-danger-500" : ""}`}>{money(p.actualCost, p.currency)}</TD>
                        <TD align="right" className={`num font-semibold ${marginTone(Number(p.actualMarginPercent))}`}>{money(p.actualProfit, p.currency)}</TD>
                        <TD align="right" className={`num ${marginTone(Number(p.actualMarginPercent))}`}>{percent(p.actualMarginPercent)}<span className="block text-[11px] text-muted">exp. {percent(p.expectedMarginPercent)}</span></TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </PanelBody>
          </Panel>
        </>
      ) : (
        <>
          <section className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Order value (HT)" value={money(sum(rows, "orderNet"))} hint={`${rows.length} orders`} />
            <Stat label="Invoiced (HT)" value={money(sum(rows, "invoicedNet"))} hint={`Collected ${money(sum(rows, "collected"))}`} />
            <Stat label="Direct cost" value={money(sum(rows, "directCost"))} hint={`Incident charges ${money(sum(rows, "incidentCharges"))}`} />
            <Stat label="Gross profit" value={money(sum(rows, "grossProfit"))} hint={`Margin ${percent(sum(rows, "orderNet") ? (sum(rows, "grossProfit") / sum(rows, "orderNet")) * 100 : 0)}`} />
          </section>
          <Panel>
            <PanelBody flush>
              {result.rows.length === 0 ? <p className="p-5 text-sm text-muted">No rental orders match these filters.</p> : (
                <Table>
                  <THead><tr><TH>Order</TH><TH align="right">Order HT</TH><TH align="right">Invoiced HT</TH><TH align="right">Collected</TH><TH align="right">Outstanding</TH><TH align="right">Direct cost</TH><TH align="right">Profit</TH><TH align="right">Margin</TH></tr></THead>
                  <TBody>
                    {(result.rows as OrderProfitability[]).map((o) => (
                      <TR key={o.orderId}>
                        <TD><Link href={`/rental/orders/${o.orderId}`} className="block font-semibold text-strong hover:underline">{o.orderNumber}</Link><span className="block text-[11px] text-muted">{o.customerName ?? ""} <Badge tone={statusTone(o.status)} className="ml-1">{humanize(o.status)}</Badge></span></TD>
                        <TD align="right" className="num">{money(o.orderNet, o.currency)}</TD>
                        <TD align="right" className="num">{money(o.invoicedNet, o.currency)}</TD>
                        <TD align="right" className="num">{money(o.collected, o.currency)}</TD>
                        <TD align="right" className={`num ${Number(o.outstanding) > 0 ? "font-semibold" : "text-muted"}`}>{money(o.outstanding, o.currency)}</TD>
                        <TD align="right" className="num">{money(o.directCost, o.currency)}</TD>
                        <TD align="right" className={`num font-semibold ${marginTone(Number(o.marginPercent))}`}>{money(o.grossProfit, o.currency)}</TD>
                        <TD align="right" className={`num ${marginTone(Number(o.marginPercent))}`}>{percent(o.marginPercent)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              )}
            </PanelBody>
          </Panel>
        </>
      )}
    </>
  );
}
