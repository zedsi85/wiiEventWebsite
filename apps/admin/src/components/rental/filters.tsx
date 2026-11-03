"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Input } from "@wiievent/ui";

/** From/to date inputs bound to `from` / `to` search params (period overlap filter). */
export function DateRangeFilter({ label = "Period" }: { label?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const set = (key: "from" | "to", value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value); else next.delete(key);
    next.delete("page");
    router.push(`${pathname}?${next.toString()}`);
  };
  return (
    <span className="flex items-center gap-1.5" aria-label={label}>
      <Input type="date" aria-label={`${label} from`} className="h-10 w-[150px] text-[13px]" value={params.get("from") ?? ""} onChange={(e) => set("from", e.target.value)} />
      <span className="text-xs text-muted">→</span>
      <Input type="date" aria-label={`${label} to`} className="h-10 w-[150px] text-[13px]" value={params.get("to") ?? ""} onChange={(e) => set("to", e.target.value)} />
    </span>
  );
}

/** Toggle bound to a boolean search param. */
export function ToggleFilter({ param, label }: { param: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const on = params.get(param) === "true";
  return (
    <button
      type="button"
      onClick={() => {
        const next = new URLSearchParams(params.toString());
        if (on) next.delete(param); else next.set(param, "true");
        next.delete("page");
        router.push(`${pathname}?${next.toString()}`);
      }}
      className={`h-10 rounded-full border px-4 text-[13px] font-semibold transition-colors ${on ? "border-danger-500 bg-danger-050 text-danger-500" : "border-line bg-card text-muted hover:text-strong"}`}
      aria-pressed={on}
    >
      {label}
    </button>
  );
}
