"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, PackageSearch, X } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, DialogTrigger, Panel, PanelBody, PanelHeader, Select, cn } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { EquipmentPicker } from "@/components/rental/shared";
import { STATUS_COLOURS, coversDay, tunisDay } from "@/components/rental/utils";

export interface CalendarOrder { id: string; order_number: string; status: string; starts_at: string; ends_at: string; customer: { id: string; display_name: string } | null }
interface AvailabilityDay { day: string; quantity_total: number; committed: number; available: number }

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_FMT = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export function CalendarView({ view, anchor, days, prev, next, orders, warehouses, warehouseId, equipment, availability }: {
  view: "month" | "week"; anchor: string; days: string[]; prev: string; next: string; orders: CalendarOrder[];
  warehouses: { id: string; name: string }[]; warehouseId: string | null; equipment: { id: string; name: string; sku: string } | null; availability: AvailabilityDay[] | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pick, setPick] = useState(false);
  const go = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k); }
    router.push(`${pathname}?${n.toString()}`);
  };
  const today = tunisDay(new Date().toISOString());
  const month = anchor.slice(0, 7);
  const availByDay = new Map((availability ?? []).map((a) => [String(a.day).slice(0, 10), a]));
  const maxPerCell = view === "week" ? 12 : 3;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" aria-label="Previous" onClick={() => go({ date: prev })}><ChevronLeft className="h-4 w-4" /></Button>
          <Button size="sm" variant="secondary" onClick={() => go({ date: null })}>Today</Button>
          <Button size="sm" variant="secondary" aria-label="Next" onClick={() => go({ date: next })}><ChevronRight className="h-4 w-4" /></Button>
          <h2 className="ml-2 font-display text-lg font-extrabold uppercase tracking-[-0.01em] text-strong">
            {view === "month" ? MONTH_FMT.format(new Date(`${month}-01T00:00:00Z`)) : `Week of ${days[0]}`}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-sunken p-1">
            {(["month", "week"] as const).map((v) => (
              <button key={v} type="button" onClick={() => go({ view: v === "month" ? null : v })} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold", view === v ? "bg-card text-strong shadow-[var(--shadow-xs)]" : "text-muted")}>{humanize(v)}</button>
            ))}
          </div>
          {warehouses.length > 1 ? (
            <Select aria-label="Warehouse" className="h-10 w-48 text-[13px]" value={warehouseId ?? ""} onChange={(e) => go({ warehouseId: e.target.value || null })}>
              <option value="">All warehouses</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </Select>
          ) : null}
          {equipment ? (
            <Badge tone="voltage" className="h-10 px-4 normal-case tracking-normal text-[13px]">{equipment.name}<button type="button" aria-label="Clear equipment" onClick={() => go({ equipmentId: null })}><X className="h-3.5 w-3.5" /></button></Badge>
          ) : (
            <Dialog open={pick} onOpenChange={setPick}>
              <DialogTrigger asChild><Button variant="secondary" leftIcon={<PackageSearch className="h-4 w-4" />}>Equipment availability</Button></DialogTrigger>
              <DialogContent title="Show availability for…" size="sm"><EquipmentPicker autoFocus onSelect={(e) => { setPick(false); go({ equipmentId: e.id }); }} /></DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <div className="panel overflow-hidden rounded-[20px] border border-line bg-card">
        <div className="grid grid-cols-7 border-b border-line bg-neutral-050">
          {WEEKDAYS.map((d) => <div key={d} className="px-2 py-2 eyebrow">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const dayOrders = orders.filter((o) => coversDay(o.starts_at, o.ends_at, d));
            const av = availByDay.get(d);
            const outside = view === "month" && d.slice(0, 7) !== month;
            return (
              <div key={d} className={cn("min-h-[112px] border-b border-r border-line p-1.5", view === "week" && "min-h-[360px]", outside && "bg-neutral-050/60")}>
                <div className="mb-1 flex items-center justify-between">
                  <span className={cn("num grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs font-semibold", d === today ? "bg-ink-900 text-neutral-100" : outside ? "text-neutral-400" : "text-strong")}>{Number(d.slice(8))}</span>
                  {av ? <span title={`${av.committed} committed of ${av.quantity_total}`} className={cn("num rounded-full px-1.5 text-[10px] font-bold", av.available === 0 ? "bg-danger-050 text-danger-500" : av.available < av.quantity_total * 0.25 ? "bg-warning-050 text-[#9A6412]" : "bg-success-050 text-[#1E8A5B]")}>{av.available} free</span> : null}
                </div>
                <ul className="space-y-1">
                  {dayOrders.slice(0, maxPerCell).map((o) => {
                    const first = tunisDay(o.starts_at) === d;
                    return (
                      <li key={o.id}>
                        <Link href={`/rental/orders/${o.id}`} title={`${o.order_number} · ${o.customer?.display_name ?? ""} · ${humanize(o.status)}`} className={cn("block truncate rounded-[6px] border px-1.5 py-0.5 text-[11px] font-semibold", STATUS_COLOURS[o.status] ?? STATUS_COLOURS.DRAFT)}>
                          {first || view === "week" ? `${o.order_number} · ${o.customer?.display_name ?? ""}` : `↳ ${o.order_number}`}
                        </Link>
                      </li>
                    );
                  })}
                  {dayOrders.length > maxPerCell ? <li className="px-1 text-[11px] text-muted">+{dayOrders.length - maxPerCell} more</li> : null}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-[11px]">
        {Object.keys(STATUS_COLOURS).filter((s) => s !== "CANCELLED").map((s) => <span key={s} className={cn("rounded-[6px] border px-2 py-0.5 font-semibold", STATUS_COLOURS[s])}>{humanize(s)}</span>)}
      </div>

      {equipment && availability ? (
        <Panel>
          <PanelHeader title={`Availability — ${equipment.name}`} description={`${equipment.sku} · owned units vs peak commitments per Tunis day (availability_calendar)`} />
          <PanelBody>
            <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-[repeat(14,minmax(0,1fr))]">
              {availability.map((a) => {
                const day = String(a.day).slice(0, 10);
                return (
                  <div key={day} className={cn("rounded-[10px] border px-1.5 py-1 text-center", a.available === 0 ? "border-danger-500/40 bg-danger-050" : a.available < a.quantity_total * 0.25 ? "border-warning-500/40 bg-warning-050" : "border-line bg-card")}>
                    <p className="num text-[10px] text-muted">{day.slice(5)}</p>
                    <p className="num text-sm font-bold text-strong">{a.available}</p>
                    <p className="num text-[10px] text-muted">/{a.quantity_total}</p>
                  </div>
                );
              })}
            </div>
          </PanelBody>
        </Panel>
      ) : equipment ? <p className="text-sm text-muted">Availability could not be loaded for this equipment (missing inventory permission or warehouse).</p> : null}
    </div>
  );
}
