import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge, PageHeader, Panel, cn, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { requirePermission } from "@/server/auth/session";
import { calendar } from "@/server/modules/events/service";
import { monthGrid, phaseOnDay, shiftMonth, tunisDay, type DayPhase } from "@/components/events/lib";
import { dateTime } from "@/lib/format";

export const metadata = { title: "Event calendar" };
export const dynamic = "force-dynamic";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PHASE_CLASS: Record<Exclude<DayPhase, null>, string> = {
  setup: "bg-voltage-050 text-voltage-700 border border-dashed border-voltage-200",
  event: "bg-ink-900 text-neutral-100",
  dismantle: "bg-warning-050 text-[#9A6412] border border-dashed border-[#9A6412]/30",
};

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const sp = await searchParams;
  const { db } = await requirePermission("events.projects.read");
  const today = tunisDay(new Date().toISOString());
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : today.slice(0, 7);
  const days = monthGrid(month);
  const projects = await calendar(db, days[0]!, days[days.length - 1]!);
  const label = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));
  return (
    <>
      <PageHeader eyebrow="Event production" title="Event calendar" description="Projects by day: dashed blue = setup, solid = event, dashed amber = dismantling. Cancelled and lost projects are hidden."
        actions={
          <div className="flex items-center gap-1">
            <Link href={`?month=${shiftMonth(month, -1)}`} aria-label="Previous month" className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card hover:bg-neutral-050"><ChevronLeft className="h-4 w-4" /></Link>
            <span className="min-w-40 text-center font-display text-sm font-bold uppercase text-strong">{label}</span>
            <Link href={`?month=${shiftMonth(month, 1)}`} aria-label="Next month" className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card hover:bg-neutral-050"><ChevronRight className="h-4 w-4" /></Link>
            <Link href="?" className="ml-2 rounded-full border border-line bg-card px-3.5 py-2 text-[13px] font-semibold text-strong hover:bg-neutral-050">Today</Link>
          </div>
        } />
      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <div className="grid min-w-[840px] grid-cols-7">
            {WEEKDAYS.map((d) => <div key={d} className="border-b border-line bg-neutral-050 px-2 py-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted">{d}</div>)}
            {days.map((day) => {
              const inMonth = day.startsWith(month);
              const items = projects.map((p) => ({ p, phase: phaseOnDay(day, p) })).filter((x) => x.phase);
              return (
                <div key={day} className={cn("min-h-28 border-b border-r border-line p-1.5", !inMonth && "bg-sunken/50")}>
                  <div className={cn("mb-1 text-right text-xs num", day === today ? "font-bold text-voltage-600" : inMonth ? "text-strong" : "text-neutral-400")}>{Number(day.slice(8))}</div>
                  <div className="space-y-1">
                    {items.map(({ p, phase }) => (
                      <Link key={p.id} href={`/events/projects/${p.id}`} title={`${p.title} — ${humanize(phase!)} · ${dateTime(p.starts_at)}`}
                        className={cn("block truncate rounded-[8px] px-1.5 py-0.5 text-[11px] font-semibold hover:opacity-80", PHASE_CLASS[phase!])}>
                        {phase === "event" ? "" : phase === "setup" ? "↗ " : "↘ "}{p.title}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Panel>
      <section className="mt-5">
        <h2 className="eyebrow mb-2">This view ({projects.length})</h2>
        {projects.length === 0 ? <p className="text-sm text-muted">No projects scheduled in this period.</p> : (
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/events/projects/${p.id}`} className="flex items-start justify-between gap-2 rounded-[14px] border border-line bg-card px-3 py-2.5 hover:bg-neutral-050">
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold text-strong">{p.title}</span><span className="block text-xs text-muted num">{dateTime(p.starts_at)} · {[p.venue_name, p.city].filter(Boolean).join(", ")}</span><span className="block text-xs text-muted">{(p.customer as { display_name: string } | null)?.display_name}</span></span>
                  <Badge tone={statusTone(p.status)}>{humanize(p.status)}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
