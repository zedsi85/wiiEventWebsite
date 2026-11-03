"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Badge, Button, Field, Input, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, cn, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { dateTime } from "@/lib/format";
import type { WarehouseOption } from "@/components/inventory/feedback";

export interface DayRow { day: string; quantity_total: number; committed: number; available: number }
export interface ReservationRow { id: string; quantity: number; status: string; source_type: string; starts_at: string | null; ends_at: string | null; expires_at: string | null; asset: { asset_tag: string } | null; source_label: { label: string; href: string | null } | null }

export function AvailabilityPanel({ from, to, warehouseId, warehouses, days, reservations, reservationsVisible }: { from: string; to: string; warehouseId: string; warehouses: WarehouseOption[]; days: DayRow[]; reservations: ReservationRow[]; reservationsVisible: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const apply = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const next = new URLSearchParams(params.toString());
    next.set("tab", "availability");
    next.set("from", String(fd.get("from")));
    next.set("to", String(fd.get("to")));
    next.set("warehouseId", String(fd.get("warehouseId")));
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  };
  const weekdayOffset = days.length ? (new Date(`${days[0]!.day}T12:00:00Z`).getUTCDay() + 6) % 7 : 0; // Monday first
  return (
    <>
      <Panel>
        <PanelHeader title="Availability" description="Units free per Tunis calendar day: owned minus the peak of active reservations and maintenance blocks." />
        <PanelBody>
          <form onSubmit={apply} className="mb-5 flex flex-wrap items-end gap-3">
            <Field label="From" htmlFor="av-from"><Input id="av-from" name="from" type="date" defaultValue={from} required /></Field>
            <Field label="To" htmlFor="av-to"><Input id="av-to" name="to" type="date" defaultValue={to} required /></Field>
            <Field label="Warehouse" htmlFor="av-wh"><Select id="av-wh" name="warehouseId" defaultValue={warehouseId}>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}</Select></Field>
            <Button type="submit" variant="secondary">Show</Button>
          </form>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d} className="eyebrow">{d}</span>)}
            {Array.from({ length: weekdayOffset }).map((_, i) => <span key={`pad-${i}`} />)}
            {days.map((d) => {
              const tone = d.quantity_total === 0 ? "bg-sunken text-muted" : d.available === 0 ? "bg-danger-050 text-danger-500" : d.committed > 0 ? "bg-warning-050 text-[#9A6412]" : "bg-success-050 text-[#1E8A5B]";
              return (
                <div key={d.day} className={cn("rounded-[10px] px-1 py-2", tone)} title={`${d.day}: ${d.available} free of ${d.quantity_total} (${d.committed} committed)`}>
                  <span className="block text-[10px] opacity-70 num">{d.day.slice(8, 10)}/{d.day.slice(5, 7)}</span>
                  <span className="block text-sm font-bold num">{d.available}</span>
                  <span className="block text-[10px] opacity-70 num">of {d.quantity_total}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-muted">
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-success-050 border border-line" /> All free</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-warning-050 border border-line" /> Partly committed</span>
            <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-danger-050 border border-line" /> Fully committed</span>
          </div>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Reservations in range" description="Active holds, confirmations, fulfilled checkouts and maintenance blocks." />
        <PanelBody flush>
          {!reservationsVisible ? <p className="px-5 pb-5 text-sm text-muted">You do not have permission to see reservation details.</p>
            : reservations.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No reservations in this range.</p> : (
              <Table>
                <THead><tr><TH>Source</TH><TH>Period</TH><TH align="right">Qty</TH><TH>Asset</TH><TH>Status</TH></tr></THead>
                <TBody>
                  {reservations.map((r) => (
                    <TR key={r.id}>
                      <TD className="text-sm">{r.source_label?.href ? <Link href={r.source_label.href} className="font-semibold text-voltage-600 hover:underline">{r.source_label.label}</Link> : <span className="font-semibold">{r.source_label?.label ?? humanize(r.source_type)}</span>}<span className="block text-xs text-muted">{humanize(r.source_type)}</span></TD>
                      <TD className="text-xs num">{dateTime(r.starts_at)} → {dateTime(r.ends_at)}</TD>
                      <TD align="right" className="num font-semibold">{r.quantity}</TD>
                      <TD className="font-mono text-xs">{r.asset?.asset_tag ?? "—"}</TD>
                      <TD><Badge tone={statusTone(r.status)}>{r.status}</Badge>{r.status === "HELD" && r.expires_at ? <span className="block text-[11px] text-muted">until {dateTime(r.expires_at)}</span> : null}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
        </PanelBody>
      </Panel>
    </>
  );
}
