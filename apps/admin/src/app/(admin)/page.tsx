import Link from "next/link";
import { PageHeader, Panel, PanelBody, PanelHeader, Stat, Badge, statusTone } from "@wiievent/ui";
import { requireSession, hasPermission } from "@/server/auth/session";
import { canSeeRentalFinancials } from "@/server/modules/rental/service";
import { canSeeProjectFinancials } from "@/server/modules/events/service";
import { throwIfError } from "@/server/http/errors";
import { money, compactMoney, percent, dateTime } from "@/lib/format";
import { DashboardFilters } from "@/components/dashboard/filters";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import type { SearchParams } from "@/lib/search-params";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

interface Kpis {
  invoicedRevenue: string; rentalRevenue: string; eventRevenue: string; cashCollected: string; expenses: string; grossProfit: string; grossMarginPercent: string;
  outstandingReceivables: string; overdueReceivables: string; outstandingPayables: string; activeRentalOrders: number; upcomingEvents: number; pendingQuotations: number;
  openRentalRequests: number; openEventBriefs: number; equipmentUtilizationPercent: string; upcomingDeliveries: number;
  revenueByMonth: { month: string; rental: string | null; events: string | null }[]; costBreakdown: Record<string, string>;
}

function defaultRange() {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(now.getUTCFullYear(), 11, 31)).toISOString().slice(0, 10);
  return { from, to };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requireSession();
  // Field roles (technician, warehouse, logistics) see what is happening, not what it is worth.
  const rentalMoney = canSeeRentalFinancials(actor);
  const projectMoney = canSeeProjectFinancials(actor);
  const def = defaultRange();
  const from = typeof sp.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : def.from;
  const to = typeof sp.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : def.to;
  const division = sp.division === "RENTAL" || sp.division === "EVENT_PRODUCTION" ? sp.division : null;
  const canFinance = hasPermission(actor, "analytics.dashboard.read") || hasPermission(actor, "finance.overview.read");

  const kpis = canFinance
    ? (throwIfError(await db.rpc("dashboard_kpis", { p_from: from, p_to: to, p_division: division ?? undefined })) as unknown as Kpis)
    : null;

  const [orders, events, deliveries, requests] = await Promise.all([
    hasPermission(actor, "rental.orders.read")
      ? db.from("rental_orders").select("id,order_number,status,starts_at,ends_at,total,customers(display_name)").in("status", ["CONFIRMED", "PREPARING", "DISPATCHED", "ACTIVE", "RETURN_PENDING"]).order("starts_at").limit(6)
      : Promise.resolve({ data: [] }),
    hasPermission(actor, "events.projects.read")
      ? db.from("event_projects").select("id,project_number,title,status,starts_at,venue_name,contract_value").in("status", ["APPROVED", "PRE_PRODUCTION", "PRODUCTION", "EVENT_LIVE"]).gte("starts_at", new Date().toISOString()).order("starts_at").limit(6)
      : Promise.resolve({ data: [] }),
    hasPermission(actor, "logistics.deliveries.read")
      ? db.from("deliveries").select("id,delivery_number,kind,status,scheduled_window,rental_orders(order_number),event_projects(project_number)").in("status", ["PLANNED", "LOADING", "IN_TRANSIT"]).order("scheduled_window").limit(6)
      : Promise.resolve({ data: [] }),
    hasPermission(actor, "rental.requests.read")
      ? db.from("rental_requests").select("id,request_number,kind,status,contact_name,starts_at,estimated_total").in("status", ["NEW", "REVIEWING"]).order("created_at", { ascending: false }).limit(6)
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <>
      <PageHeader eyebrow="Overview" title="Dashboard" description="Live figures from invoices, payments, costs and operations. Invoiced revenue and cash collected are reported separately." actions={<DashboardFilters from={from} to={to} division={division} />} />

      {kpis ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Invoiced revenue (net)" value={compactMoney(kpis.invoicedRevenue)} hint={`Rental ${compactMoney(kpis.rentalRevenue)} · Events ${compactMoney(kpis.eventRevenue)}`} />
            <Stat label="Cash collected" value={compactMoney(kpis.cashCollected)} hint="Confirmed inbound payments, deposits excluded" />
            <Stat label="Expenses & costs" value={compactMoney(kpis.expenses)} hint={Object.entries(kpis.costBreakdown ?? {}).map(([k, v]) => `${k.toLowerCase().replace("_", " ")} ${compactMoney(v)}`).join(" · ") || "No costs in range"} />
            <Stat label="Gross profit" value={compactMoney(kpis.grossProfit)} hint={`Margin ${percent(kpis.grossMarginPercent)}`} />
          </section>
          <section className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Outstanding receivables" value={compactMoney(kpis.outstandingReceivables)} hint={Number(kpis.overdueReceivables) > 0 ? <span className="text-danger-500">{compactMoney(kpis.overdueReceivables)} overdue</span> : "Nothing overdue"} />
            <Stat label="Outstanding payables" value={compactMoney(kpis.outstandingPayables)} hint="Supplier bills not yet paid" />
            <Stat label="Pending quotations" value={kpis.pendingQuotations} hint={`${kpis.openRentalRequests} open requests · ${kpis.openEventBriefs} open briefs`} />
            <Stat label="Equipment utilization" value={percent(kpis.equipmentUtilizationPercent)} hint={`${kpis.activeRentalOrders} active orders · ${kpis.upcomingEvents} events in 30 days · ${kpis.upcomingDeliveries} deliveries in 7 days`} />
          </section>
          <Panel className="mt-5">
            <PanelHeader title="Invoiced revenue by month" description="Net of tax, by business division" eyebrow={`${from} → ${to}`} />
            <PanelBody>
              <RevenueChart data={kpis.revenueByMonth} />
            </PanelBody>
          </Panel>
        </>
      ) : null}

      <section className="mt-5 grid gap-4 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="Active rental orders" actions={<Link href="/rental/orders" className="text-xs font-semibold text-voltage-600 hover:underline">All orders</Link>} />
          <PanelBody>
            {orders.data?.length ? (
              <ul className="divide-y divide-line">
                {orders.data.map((o) => (
                  <li key={o.id}>
                    <Link href={`/rental/orders/${o.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-neutral-050 -mx-2 px-2 rounded-[10px]">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-strong truncate">{o.order_number} · {(o.customers as { display_name: string } | null)?.display_name}</span>
                        <span className="block text-xs text-muted">{dateTime(o.starts_at)} → {dateTime(o.ends_at)}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">{rentalMoney ? <span className="num text-sm">{money(o.total)}</span> : null}<Badge tone={statusTone(o.status)}>{o.status}</Badge></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No active rental orders.</p>}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Upcoming events" actions={<Link href="/events/projects" className="text-xs font-semibold text-voltage-600 hover:underline">All projects</Link>} />
          <PanelBody>
            {events.data?.length ? (
              <ul className="divide-y divide-line">
                {events.data.map((p) => (
                  <li key={p.id}>
                    <Link href={`/events/projects/${p.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-neutral-050 -mx-2 px-2 rounded-[10px]">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-strong truncate">{p.title}</span>
                        <span className="block text-xs text-muted">{dateTime(p.starts_at)}{p.venue_name ? ` · ${p.venue_name}` : ""}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">{projectMoney ? <span className="num text-sm">{money(p.contract_value)}</span> : null}<Badge tone={statusTone(p.status)}>{p.status}</Badge></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No upcoming events.</p>}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Upcoming deliveries" actions={<Link href="/operations/logistics" className="text-xs font-semibold text-voltage-600 hover:underline">Logistics</Link>} />
          <PanelBody>
            {deliveries.data?.length ? (
              <ul className="divide-y divide-line">
                {deliveries.data.map((d) => (
                  <li key={d.id}>
                    <Link href={`/operations/logistics/${d.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-neutral-050 -mx-2 px-2 rounded-[10px]">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-strong truncate">{d.delivery_number} · {d.kind} · {(d.rental_orders as { order_number: string } | null)?.order_number ?? (d.event_projects as { project_number: string } | null)?.project_number}</span>
                        <span className="block text-xs text-muted">{dateTime(String(d.scheduled_window).replace(/^[\[(]"?/, "").split(",")[0])}</span>
                      </span>
                      <Badge tone={statusTone(d.status)}>{d.status}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No deliveries planned.</p>}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="New rental requests" actions={<Link href="/rental/requests" className="text-xs font-semibold text-voltage-600 hover:underline">All requests</Link>} />
          <PanelBody>
            {requests.data?.length ? (
              <ul className="divide-y divide-line">
                {requests.data.map((r) => (
                  <li key={r.id}>
                    <Link href={`/rental/requests/${r.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-neutral-050 -mx-2 px-2 rounded-[10px]">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-strong truncate">{r.request_number} · {r.contact_name}</span>
                        <span className="block text-xs text-muted">{r.kind} · from {dateTime(r.starts_at)}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0"><span className="num text-sm">{money(r.estimated_total)}</span><Badge tone={statusTone(r.status)}>{r.status}</Badge></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Inbox is clear.</p>}
          </PanelBody>
        </Panel>
      </section>
    </>
  );
}
