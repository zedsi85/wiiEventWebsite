"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@wiievent/ui";
import { api } from "@/lib/api-client";
import type { Actor } from "@/lib/permissions";

interface Hit { type: string; id: string; title: string; subtitle?: string; href: string }

export function GlobalSearch({ actor }: { actor: Actor }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const { data } = useQuery({
    queryKey: ["global-search", q],
    queryFn: () => api.get<{ data: Hit[] }>(`/api/v1/search?q=${encodeURIComponent(q)}`).then((r) => r.data),
    enabled: q.trim().length >= 2,
    staleTime: 10_000,
  });
  const hits = data ?? [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ref.current?.querySelector("input")?.focus(); setOpen(true); }
    };
    const onClick = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey); window.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onClick); };
  }, []);

  return (
    <div ref={ref} className="relative">
      <div className="flex h-10 items-center gap-2 rounded-full border border-line bg-card px-3.5 focus-within:border-voltage-500 focus-within:shadow-[0_0_0_3px_var(--voltage-050)]">
        <Search className="h-4 w-4 text-neutral-500" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && hits[active]) { router.push(hits[active]!.href); setOpen(false); setQ(""); }
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder={`Search customers, orders, projects, equipment…`}
          className="w-full bg-transparent text-sm outline-none placeholder:text-neutral-400"
          aria-label="Global search"
        />
        <kbd className="hidden sm:inline-flex rounded-md border border-line bg-sunken px-1.5 font-mono text-[10px] text-muted">⌘K</kbd>
      </div>
      {open && q.trim().length >= 2 ? (
        <div className="absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-[16px] border border-line bg-card shadow-[var(--shadow-lg)]">
          {hits.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">No results for “{q}”</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto py-1.5">
              {hits.map((h, i) => (
                <li key={`${h.type}-${h.id}`}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => { router.push(h.href); setOpen(false); setQ(""); }}
                    className={cn("flex w-full items-center gap-3 px-4 py-2 text-left", i === active ? "bg-neutral-100" : "")}
                  >
                    <span className="eyebrow w-20 shrink-0">{h.type}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-strong">{h.title}</span>
                      {h.subtitle ? <span className="block truncate text-xs text-muted">{h.subtitle}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      <span className="sr-only">{actor.fullName}</span>
    </div>
  );
}
