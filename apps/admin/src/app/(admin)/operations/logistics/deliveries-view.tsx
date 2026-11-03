"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Badge, EmptyState, cn, statusTone } from "@wiievent/ui";
import { DELIVERY_KINDS, DELIVERY_STATUSES, humanize } from "@wiievent/shared/enums";
import { formatTunis } from "@wiievent/shared/dates";
import { DataTable, FilterSelect } from "@/components/data/data-table";
import { money } from "@/lib/format";
import { WeekNav } from "@/components/operations/ui";
import { formatAddress, rangeTouchesDay, todayTunis, weekDays, type Range } from "@/server/modules/operations/helpers";

export interface DeliveryRow {
  id: string; delivery_number: string; kind: string; status: string; window: Range | null; address: unknown; contact_name: string | null; cost: number;
  vehicle: { id: string; code: string; name: string; plate_number: string } | null; driverName: string | null;
  project: { id: string; project_number: string; title: string; customer: { display_name: string } | null } | null;
  order: { id: string; order_number: string; customer: { display_name: string } | null } | null;
}

const ref = (r: DeliveryRow) => r.order ? `${r.order.order_number}${r.order.customer ? " · " + r.order.customer.display_name : ""}` : r.project ? `${r.project.project_number} · ${r.project.title}` : "—";
const windowText = (w: Range | null) => (w ? `${formatTunis(w.start, "dd/MM HH:mm")} → ${formatTunis(w.end, formatTunis(w.start, "yyyy-MM-dd") === formatTunis(w.end, "yyyy-MM-dd") ? "HH:mm" : "dd/MM HH:mm")}` : "—");

export function ViewSwitch({ view }: { view: "list" | "calendar" }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const go = (v: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("view", v); next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  };
  return (
    <div className="mb-4 inline-flex items-center gap-1 rounded-full bg-sunken p-1" role="tablist">
      {(["list", "calendar"] as const).map((v) => (
        <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => go(v)} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-muted", view === v && "bg-card text-strong shadow-[var(--shadow-xs)]")}>
          {v === "list" ? "List" : "Week calendar"}
        </button>
      ))}
    </div>
  );
}

function Filters({ vehicles, drivers }: { vehicles: { id: string; code: string; name: string }[]; drivers: { id: string; name: string }[] }) {
  return <>
    <FilterSelect param="status" label="Status" options={DELIVERY_STATUSES.map((s) => ({ value: s, label: humanize(s) }))} />
    <FilterSelect param="kind" label="Kind" options={DELIVERY_KINDS.map((s) => ({ value: s, label: humanize(s) }))} />
    <FilterSelect param="vehicleId" label="Vehicle" options={vehicles.map((v) => ({ value: v.id, label: `${v.code} · ${v.name}` }))} />
    <FilterSelect param="driverId" label="Driver" options={drivers.map((d) => ({ value: d.id, label: d.name }))} />
  </>;
}

export function DeliveriesTable({ rows, vehicles, drivers, ...paging }: { rows: DeliveryRow[]; vehicles: { id: string; code: string; name: string }[]; drivers: { id: string; name: string }[]; total: number; page: number; pageSize: number; sort?: string; order?: "asc" | "desc" }) {
  return (
    <DataTable<DeliveryRow>
      {...paging}
      rows={rows}
      rowKey={(r) => r.id}
      rowHref={(r) => `/operations/logistics/${r.id}`}
      searchPlaceholder="Search number, contact or notes…"
      filters={<Filters vehicles={vehicles} drivers={drivers} />}
      emptyTitle="No deliveries"
      emptyDescription="Plan deliveries and pickups for rental orders and event projects."
      columns={[
        { key: "delivery_number", header: "Number", sortable: true, cell: (r) => <span className="block"><span className="block font-mono text-[13px] font-semibold text-strong">{r.delivery_number}</span><span className="text-[11px] text-muted">{humanize(r.kind)}</span></span> },
        { key: "scheduled_window", header: "Window", sortable: true, cell: (r) => <span className="num text-xs">{windowText(r.window)}</span> },
        { key: "for", header: "For", cell: (r) => <span className="text-xs">{ref(r)}</span> },
        { key: "address", header: "Address", cell: (r) => <span className="text-xs text-muted">{formatAddress(r.address) || "—"}</span> },
        { key: "vehicle", header: "Vehicle / driver", cell: (r) => <span className="text-xs"><span className="block">{r.vehicle ? `${r.vehicle.code} · ${r.vehicle.plate_number}` : <span className="text-[#9A6412]">No vehicle</span>}</span><span className="block text-muted">{r.driverName ?? "No driver"}</span></span> },
        { key: "cost", header: "Cost", sortable: true, align: "right", cell: (r) => <span className="num text-xs">{Number(r.cost) > 0 ? money(r.cost) : "—"}</span> },
        { key: "status", header: "Status", sortable: true, cell: (r) => <Badge tone={statusTone(r.status)}>{humanize(r.status)}</Badge> },
      ]}
    />
  );
}

export function DeliveryCalendar({ week, rows, vehicles, drivers }: { week: string; rows: DeliveryRow[]; vehicles: { id: string; code: string; name: string }[]; drivers: { id: string; name: string }[] }) {
  const days = weekDays(week);
  const today = todayTunis();
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <WeekNav week={week} />
        <div className="flex flex-wrap gap-2"><Filters vehicles={vehicles} drivers={drivers} /></div>
      </div>
      {rows.length === 0 ? <EmptyState title="Nothing scheduled this week" description="Use “Plan delivery” to schedule a delivery or a pickup." /> : null}
      <div className="grid gap-2 md:grid-cols-7">
        {days.map((d) => {
          const items = rows.filter((r) => r.window && rangeTouchesDay(r.window, d)).sort((a, b) => (a.window!.start < b.window!.start ? -1 : 1));
          return (
            <section key={d} className={cn("panel min-h-[180px] p-2", d === today && "ring-2 ring-voltage-200")}>
              <h3 className={cn("mb-2 px-1 eyebrow", d === today && "text-voltage-600")}>{formatTunis(`${d}T12:00:00Z`, "EEE dd/MM")}</h3>
              <div className="space-y-1.5">
                {items.map((r) => (
                  <Link key={r.id} href={`/operations/logistics/${r.id}`} className="block rounded-[10px] border border-line bg-card px-2 py-1.5 text-[11px] leading-tight hover:border-voltage-500">
                    <span className="flex items-center justify-between gap-1"><span className="num font-semibold text-strong">{r.window ? formatTunis(r.window.start, "HH:mm") : ""}</span><Badge tone={statusTone(r.status)} className="px-1.5 text-[9px]">{humanize(r.status)}</Badge></span>
                    <span className="block font-mono text-muted">{r.delivery_number} · {humanize(r.kind)}</span>
                    <span className="block truncate text-strong">{ref(r)}</span>
                    <span className="block truncate text-muted">{r.vehicle ? r.vehicle.code : "No vehicle"} · {r.driverName ?? "no driver"}</span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
