"use client";

import { usePathname, useRouter } from "next/navigation";
import { Input, Select } from "@wiievent/ui";

export function DashboardFilters({ from, to, division }: { from: string; to: string; division: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const push = (patch: Partial<{ from: string; to: string; division: string }>) => {
    const next = new URLSearchParams({ from, to, ...(division ? { division } : {}), ...patch });
    if (!next.get("division")) next.delete("division");
    router.push(`${pathname}?${next.toString()}`);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="date" value={from} onChange={(e) => push({ from: e.target.value })} className="h-10 w-40 text-[13px]" aria-label="From date" />
      <span className="text-muted text-xs">→</span>
      <Input type="date" value={to} onChange={(e) => push({ to: e.target.value })} className="h-10 w-40 text-[13px]" aria-label="To date" />
      <Select value={division ?? ""} onChange={(e) => push({ division: e.target.value })} className="h-10 w-44 text-[13px]" aria-label="Division">
        <option value="">Both divisions</option>
        <option value="RENTAL">Rental</option>
        <option value="EVENT_PRODUCTION">Event production</option>
      </Select>
    </div>
  );
}
