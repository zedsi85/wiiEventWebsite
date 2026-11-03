"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart } from "recharts";
import { compactMoney, money } from "@/lib/format";

const axisTick = { fontSize: 11, fill: "var(--neutral-500)", fontFamily: "var(--font-mono)" };
const tooltipStyle = { borderRadius: 12, border: "1px solid var(--neutral-200)", fontSize: 12 };
const monthLabel = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });

export function CashFlowChart({ data }: { data: { period: string; inflows: number | string; outflows: number | string; net: number | string }[] }) {
  if (!data?.length) return <p className="py-6 text-center text-sm text-muted">No ledger movements in this range.</p>;
  const rows = data.map((d) => ({ month: monthLabel(d.period), Inflows: Number(d.inflows), Outflows: -Number(d.outflows), Net: Number(d.net) }));
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} stackOffset="sign">
          <CartesianGrid vertical={false} stroke="var(--neutral-200)" />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tick={axisTick} />
          <YAxis tickLine={false} axisLine={false} width={64} tick={axisTick} tickFormatter={(v) => compactMoney(Number(v)).replace(" TND", "")} />
          <Tooltip cursor={{ fill: "var(--neutral-100)" }} formatter={(v) => money(Math.abs(Number(v)))} contentStyle={tooltipStyle} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Inflows" stackId="a" fill="var(--voltage-500)" radius={[6, 6, 0, 0]} />
          <Bar dataKey="Outflows" stackId="a" fill="var(--neutral-400)" radius={[0, 0, 6, 6]} />
          <Line dataKey="Net" type="monotone" stroke="var(--ink-900)" strokeWidth={2} dot={{ r: 3 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RevenueByDivisionChart({ data }: { data: { month: string; rental: number | string; events: number | string }[] }) {
  if (!data?.length) return <p className="py-6 text-center text-sm text-muted">No issued invoices in this range.</p>;
  const rows = data.map((d) => ({ month: monthLabel(d.month), Rental: Number(d.rental), Events: Number(d.events) }));
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--neutral-200)" />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tick={axisTick} />
          <YAxis tickLine={false} axisLine={false} width={64} tick={axisTick} tickFormatter={(v) => compactMoney(Number(v)).replace(" TND", "")} />
          <Tooltip cursor={{ fill: "var(--neutral-100)" }} formatter={(v) => money(Number(v))} contentStyle={tooltipStyle} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Rental" stackId="a" fill="var(--voltage-500)" />
          <Bar dataKey="Events" stackId="a" fill="var(--ink-900)" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal proportion bars (aging buckets, cost breakdown). Plain HTML, accessible. */
export function ProportionBars({ rows, emptyText = "Nothing to show." }: { rows: { label: string; value: number | string; hint?: string; tone?: "danger" | "default" }[]; emptyText?: string }) {
  const max = Math.max(0, ...rows.map((r) => Math.abs(Number(r.value))));
  if (!rows.length || max === 0) return <p className="text-sm text-muted">{emptyText}</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-body">{r.label}{r.hint ? <span className="ml-2 text-xs text-muted">{r.hint}</span> : null}</span>
            <span className="num font-semibold text-strong">{money(r.value)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-neutral-150" aria-hidden>
            <div className={`h-1.5 rounded-full ${r.tone === "danger" ? "bg-danger-500" : "bg-voltage-500"}`} style={{ width: `${(Math.abs(Number(r.value)) / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
