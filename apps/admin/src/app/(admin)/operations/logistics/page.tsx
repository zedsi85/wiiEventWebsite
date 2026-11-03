import { Badge, PageHeader } from "@wiievent/ui";
import { logistics } from "@wiievent/validation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import * as lg from "@/server/modules/operations/service-logistics";
import { referenceTargets } from "@/server/modules/operations/service-workforce";
import { addDays, startOfWeek, todayTunis } from "@/server/modules/operations/helpers";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { PlanDeliveryDialog } from "@/components/operations/dialogs";
import { DeliveriesTable, DeliveryCalendar, ViewSwitch, type DeliveryRow } from "./deliveries-view";

export const metadata = { title: "Logistics" };
export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LogisticsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("logistics.deliveries.read");
  const view = str(sp, "view") === "calendar" ? "calendar" : "list";
  const canWrite = hasPermission(actor, "logistics.deliveries.write");
  const [vehicles, drivers] = await Promise.all([lg.vehicleOptions(db), lg.driverOptions(db)]);
  const orderId = str(sp, "orderId");
  const projectId = str(sp, "projectId");

  let body: React.ReactNode;
  let count = 0;
  if (view === "calendar") {
    const wk = str(sp, "week");
    const week = startOfWeek(wk && ISO_DATE.test(wk) ? wk : todayTunis());
    const parsed = logistics.calendarQuery.safeParse({ from: week, to: addDays(week, 6), vehicleId: str(sp, "vehicleId"), driverId: str(sp, "driverId") });
    let rows = parsed.success ? await lg.deliveryCalendar(db, parsed.data) : [];
    const status = str(sp, "status"); const kind = str(sp, "kind");
    if (status) rows = rows.filter((r) => r.status === status);
    if (kind) rows = rows.filter((r) => r.kind === kind);
    count = rows.length;
    body = <DeliveryCalendar week={week} rows={rows as unknown as DeliveryRow[]} vehicles={vehicles} drivers={drivers} />;
  } else {
    const parsed = logistics.listDeliveriesQuery.safeParse({
      ...parsePage(sp, { sort: "scheduled_window", order: "desc" }), status: str(sp, "status"), kind: str(sp, "kind"), vehicleId: str(sp, "vehicleId"), driverId: str(sp, "driverId"),
      orderId: orderId && UUID.test(orderId) ? orderId : undefined, projectId: projectId && UUID.test(projectId) ? projectId : undefined,
    });
    const q = parsed.success ? parsed.data : logistics.listDeliveriesQuery.parse(parsePage(sp));
    const result = await lg.listDeliveries(db, q);
    count = result.total;
    body = <DeliveriesTable rows={result.data as unknown as DeliveryRow[]} vehicles={vehicles} drivers={drivers} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />;
  }

  const validOrder = orderId && UUID.test(orderId) ? orderId : undefined;
  const validProject = projectId && UUID.test(projectId) ? projectId : undefined;
  const targets = canWrite ? await referenceTargets(db) : null;
  // Deep links (?orderId= / ?projectId=) may point at records outside the recent picker list.
  if (targets && validOrder && !targets.orders.some((o) => o.id === validOrder)) {
    const { data: o } = await db.from("rental_orders").select("id,order_number,status,starts_at,delivery_address").eq("id", validOrder).maybeSingle();
    if (o) targets.orders.unshift({ id: o.id, label: o.order_number, status: o.status, startsAt: o.starts_at, address: o.delivery_address });
  }
  if (targets && validProject && !targets.projects.some((p) => p.id === validProject)) {
    const { data: p } = await db.from("event_projects").select("id,project_number,title,status,starts_at,venue_address").eq("id", validProject).maybeSingle();
    if (p) targets.projects.unshift({ id: p.id, label: `${p.project_number} · ${p.title}`, status: p.status, startsAt: p.starts_at, address: p.venue_address });
  }
  const planDialog = targets ? (
    <PlanDeliveryDialog
      targets={targets}
      vehicles={vehicles}
      drivers={drivers}
      defaultOrderId={validOrder}
      defaultProjectId={validProject}
      defaultOpen={Boolean(validOrder || validProject)}
    />
  ) : null;

  return (
    <>
      <PageHeader eyebrow="Operations" title="Logistics" description="Deliveries, pickups and transfers with vehicles, drivers, checklists and proof of delivery." actions={planDialog} meta={<Badge tone="neutral">{count} {view === "calendar" ? "this week" : "deliveries"}</Badge>} />
      <ViewSwitch view={view} />
      {body}
    </>
  );
}
