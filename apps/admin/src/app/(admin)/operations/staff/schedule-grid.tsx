"use client";

import Link from "next/link";
import { Badge, EmptyState, cn } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { formatTunis } from "@wiievent/shared/dates";
import { WeekNav } from "@/components/operations/ui";
import { rangeTouchesDay, staffHref, todayTunis, weekDays, type Range } from "@/server/modules/operations/helpers";

interface Person { id: string | null; staff_type: string | null; number: string | null; display_name: string | null; title: string | null }
interface Assignment { id: string; staff_id: string; staff_type: string; role_title: string; status: string; range: Range | null; project: { project_number: string; title: string } | null; order: { order_number: string } | null }
interface Unavailability { id: string; staff_id: string; kind: string; range: Range | null; notes: string | null }

const statusClass: Record<string, string> = {
  PLANNED: "border-neutral-300 bg-card",
  CONFIRMED: "border-voltage-200 bg-voltage-050",
  COMPLETED: "border-success-050 bg-success-050",
};

function timeLabel(r: Range, day: string) {
  const startDay = formatTunis(r.start, "yyyy-MM-dd");
  const endDay = formatTunis(new Date(new Date(r.end).getTime() - 1), "yyyy-MM-dd");
  const from = startDay === day ? formatTunis(r.start, "HH:mm") : "…";
  const to = endDay === day ? formatTunis(r.end, "HH:mm") : "…";
  return `${from}–${to}`;
}

export function ScheduleGrid({ week, people, assignments, unavailability }: { week: string; people: Person[]; assignments: Assignment[]; unavailability: Unavailability[] }) {
  const days = weekDays(week);
  const today = todayTunis();
  const busyIds = new Set([...assignments.map((a) => a.staff_id), ...unavailability.map((u) => u.staff_id)]);
  const rows = [...people].sort((a, b) => Number(busyIds.has(b.id ?? "")) - Number(busyIds.has(a.id ?? "")) || (a.display_name ?? "").localeCompare(b.display_name ?? ""));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <WeekNav week={week} />
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full border border-neutral-300 bg-card" />Planned</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-voltage-050 border border-voltage-200" />Confirmed</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-danger-050" />Unavailable</span>
        </div>
      </div>
      {rows.length === 0 ? <EmptyState title="No staff" description="Create employees or freelancers first." /> : (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="sticky left-0 z-10 w-52 bg-card px-4 py-2.5 text-left eyebrow">Person</th>
                {days.map((d) => (
                  <th key={d} className={cn("px-2 py-2.5 text-left eyebrow", d === today && "text-voltage-600")}>{formatTunis(`${d}T12:00:00Z`, "EEE dd/MM")}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const mine = assignments.filter((a) => a.staff_id === p.id);
                const off = unavailability.filter((u) => u.staff_id === p.id);
                return (
                  <tr key={p.id} className="border-b border-line align-top last:border-0">
                    <td className="sticky left-0 z-10 bg-card px-4 py-2.5">
                      <Link href={staffHref(p.staff_type ?? "EMPLOYEE", p.id ?? "")} className="block font-semibold text-strong hover:underline">{p.display_name}</Link>
                      <span className="block text-[11px] text-muted">{p.staff_type === "FREELANCER" ? "Freelancer" : "Employee"}{p.title ? ` · ${p.title}` : ""}</span>
                    </td>
                    {days.map((d) => {
                      const a = mine.filter((x) => x.range && rangeTouchesDay(x.range, d));
                      const u = off.filter((x) => x.range && rangeTouchesDay(x.range, d));
                      return (
                        <td key={d} className={cn("px-1.5 py-1.5", d === today && "bg-voltage-050/40")}>
                          <div className="space-y-1">
                            {u.map((x) => (
                              <div key={x.id} className="rounded-[8px] bg-danger-050 px-2 py-1 text-[11px] text-danger-500" title={x.notes ?? undefined}>{humanize(x.kind)}</div>
                            ))}
                            {a.map((x) => (
                              <Link key={x.id} href={staffHref(x.staff_type, x.staff_id)} className={cn("block rounded-[8px] border px-2 py-1 text-[11px] leading-tight hover:border-voltage-500", statusClass[x.status] ?? "border-line")}>
                                <span className="block font-semibold text-strong truncate">{x.role_title}</span>
                                <span className="block truncate text-muted">{x.project?.project_number ?? x.order?.order_number ?? ""}</span>
                                {x.range ? <span className="block num text-muted">{timeLabel(x.range, d)}</span> : null}
                              </Link>
                            ))}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted">{assignments.length} assignment{assignments.length === 1 ? "" : "s"} and {unavailability.length} unavailability period{unavailability.length === 1 ? "" : "s"} this week. <Badge tone="neutral">Africa/Tunis</Badge></p>
    </div>
  );
}
