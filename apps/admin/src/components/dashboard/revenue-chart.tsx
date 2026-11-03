"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compactMoney } from "@/lib/format";

export function RevenueChart({ data }: { data: { month: string; rental: string | null; events: string | null }[] }) {
  if (!data?.length) return <p className="text-sm text-muted py-6 text-center">No issued invoices in this range.</p>;
  const rows = data.map((d) => ({ month: new Date(d.month).toLocaleDateString("en-GB", { month: "short", year: "2-digit" }), Rental: Number(d.rental ?? 0), Events: Number(d.events ?? 0) }));
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid vertical={false} stroke="var(--neutral-200)" />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--neutral-500)", fontFamily: "var(--font-mono)" }} />
          <YAxis tickLine={false} axisLine={false} width={64} tick={{ fontSize: 11, fill: "var(--neutral-500)", fontFamily: "var(--font-mono)" }} tickFormatter={(v) => compactMoney(Number(v)).replace(" TND", "")} />
          <Tooltip cursor={{ fill: "var(--neutral-100)" }} formatter={(v) => compactMoney(Number(v))} contentStyle={{ borderRadius: 12, border: "1px solid var(--neutral-200)", fontSize: 12 }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Rental" stackId="a" fill="var(--voltage-500)" />
          <Bar dataKey="Events" stackId="a" fill="var(--ink-900)" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
