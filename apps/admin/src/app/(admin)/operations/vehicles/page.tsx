import Link from "next/link";
import { Badge, PageHeader, cn } from "@wiievent/ui";
import { logistics, workforce } from "@wiievent/validation";
import { hasPermission, requirePermission } from "@/server/auth/session";
import * as lg from "@/server/modules/operations/service-logistics";
import { staffDirectory } from "@/server/modules/operations/service-workforce";
import { expiryState } from "@/server/modules/operations/helpers";
import { parsePage, str, type SearchParams } from "@/lib/search-params";
import { DriversTable, NewDriverDialog, VehicleDialog, VehiclesTable, type DriverRow, type VehicleRow } from "./fleet";

export const metadata = { title: "Vehicles" };
export const dynamic = "force-dynamic";

export default async function VehiclesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { db, actor } = await requirePermission("logistics.vehicles.read");
  const canWrite = hasPermission(actor, "logistics.vehicles.write");
  const tab = str(sp, "tab") === "drivers" ? "drivers" : "vehicles";

  let body: React.ReactNode;
  let action: React.ReactNode = null;
  let meta: React.ReactNode;
  if (tab === "vehicles") {
    const parsed = logistics.listVehiclesQuery.safeParse({ ...parsePage(sp, { sort: "code", order: "asc" }), status: str(sp, "status"), type: str(sp, "type"), active: str(sp, "active") });
    const q = parsed.success ? parsed.data : logistics.listVehiclesQuery.parse(parsePage(sp, { sort: "code", order: "asc" }));
    const result = await lg.listVehicles(db, q);
    const rows = result.data as unknown as VehicleRow[];
    const alerts = rows.filter((v) => v.is_active && [v.insurance_until, v.inspection_until].some((d) => ["expired", "soon"].includes(expiryState(d)))).length;
    meta = <><Badge tone="neutral">{result.total} vehicles</Badge>{alerts ? <Badge tone="warning" dot>{alerts} with papers expiring</Badge> : null}</>;
    action = canWrite ? <VehicleDialog /> : null;
    body = <VehiclesTable rows={rows} canWrite={canWrite} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />;
  } else {
    const parsed = logistics.listDriversQuery.safeParse({ ...parsePage(sp, { sort: "license_until", order: "asc" }), active: str(sp, "active") });
    const q = parsed.success ? parsed.data : logistics.listDriversQuery.parse(parsePage(sp));
    const result = await lg.listDrivers(db, q);
    meta = <Badge tone="neutral">{result.total} drivers</Badge>;
    if (canWrite && hasPermission(actor, "workforce.staff.read")) {
      const [directory, existing] = await Promise.all([staffDirectory(db, workforce.directoryQuery.parse({ limit: 500 })), db.from("drivers").select("staff_id")]);
      action = <NewDriverDialog directory={directory} existing={(existing.data ?? []).map((d) => d.staff_id)} />;
    }
    body = <DriversTable rows={result.data as unknown as DriverRow[]} canWrite={canWrite} total={result.total} page={result.page} pageSize={result.pageSize} sort={q.sort} order={q.order} />;
  }

  return (
    <>
      <PageHeader eyebrow="Operations" title="Vehicles and drivers" description="Fleet, papers and driver licences. Expired or soon-expiring documents are flagged (30 days)." actions={action} meta={meta} />
      <nav className="mb-4 inline-flex items-center gap-1 rounded-full bg-sunken p-1" aria-label="Fleet sections">
        {(["vehicles", "drivers"] as const).map((t) => (
          <Link key={t} href={`/operations/vehicles?tab=${t}`} aria-current={tab === t ? "page" : undefined} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-muted", tab === t && "bg-card text-strong shadow-[var(--shadow-xs)]")}>
            {t === "vehicles" ? "Vehicles" : "Drivers"}
          </Link>
        ))}
      </nav>
      {body}
    </>
  );
}
